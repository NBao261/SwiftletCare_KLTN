"""One frame through the pipeline, shared by the live loop and track_clip.py: mask, then either motion tracking with
YOLO confirmation (`tracking.mode: motion`) or 2 tiles → YOLO → ByteTrack (`yolo`); and drawing."""
import os
from functools import lru_cache
from typing import Dict, List, Optional, Sequence, Tuple

import cv2
import matplotlib
import numpy as np
import supervision as sv
from PIL import Image, ImageDraw, ImageFont

from counting import MultiRingCounter
from frame_prep import apply_mask, tile_rects
from inference import Detection, InferenceEngine
from motion import MotionTracker

GREEN = (0, 255, 0)
YELLOW = (0, 255, 255)
# DejaVu Sans has every Vietnamese accent and ships with matplotlib (a supervision dependency), so every node has it
FONT_PATH = os.path.join(matplotlib.get_data_path(), "fonts", "ttf", "DejaVuSans-Bold.ttf")


def scale_boxes(xyxy: np.ndarray, k: float) -> np.ndarray:
    """Grow/shrink boxes around their centre: a fast bird's boxes in two frames do not overlap and ByteTrack matches by IoU."""
    center = (xyxy[:, :2] + xyxy[:, 2:]) / 2
    half = (xyxy[:, 2:] - xyxy[:, :2]) / 2 * k
    return np.hstack([center - half, center + half]).astype(np.float32)


def to_sv(dets: List[Detection]) -> sv.Detections:
    if not dets:
        return sv.Detections.empty()
    return sv.Detections(
        xyxy=np.array([d.bbox for d in dets], dtype=np.float32),
        confidence=np.array([d.confidence for d in dets], dtype=np.float32),
        class_id=np.array([d.class_id for d in dets], dtype=int),
    )


class FramePipeline:
    def __init__(self, cfg: dict, engine: InferenceEngine, width: int, height: int):
        cam, m, t = cfg["camera"], cfg["model"], cfg["tracking"]
        self.engine = engine
        self.mask = cam["mask"]
        self.tiles = tile_rects(cam["tiles"], width, height)
        self.tile_overlap = m["tile_merge_overlap"]
        self.box_pad = t["box_pad"]
        self.motion: Optional[MotionTracker] = None
        self.shown: Optional[np.ndarray] = None     # the frame the last tracks belong to (motion lags one frame)
        mode = t.get("mode", "yolo")
        if mode not in ("motion", "yolo"):
            raise ValueError(f"tracking.mode must be motion or yolo, not {mode!r}")
        if mode == "motion":
            self.motion = MotionTracker(cfg["motion"])
            self.confirm_pad = cfg["motion"]["confirm_pad_px"]
            # confirmed track id → frame last seen; kept until the counters (lost_track_buffer) have finished it
            self.confirmed: Dict[int, int] = {}
            self.forget_after = 2 * t["lost_track_buffer"]
            self.frame_no = 0
            self._prev: Optional[Tuple[np.ndarray, np.ndarray]] = None
            return
        # Lives for the whole run so track ids never repeat. sv.ByteTrack is gone in supervision 0.31 (pinned <0.31)
        self.tracker = sv.ByteTrack(
            track_activation_threshold=m["confidence_threshold"],
            lost_track_buffer=t["lost_track_buffer"],
            minimum_matching_threshold=t["minimum_matching_threshold"],
            frame_rate=cam["fps"],
        )

    def is_confirmed(self, track_id: int) -> bool:
        """Count this track? In motion mode only if YOLO saw a swiftlet on it at least once (not insects or noise)."""
        return self.motion is None or int(track_id) in self.confirmed

    def counted(self, tracks: sv.Detections) -> sv.Detections:
        """The tracks to draw: the ones that will count. A bright bird crossing the hole leaves 1–3-frame MOG2 fragments
        at the hole edge that YOLO almost never confirms (24/10/2026: 15 of 278 fragments under 24 px); the counter
        still gets every track, so a bird born small in the hole keeps its start."""
        if self.motion is None or not len(tracks):
            return tracks
        return tracks[np.array([self.is_confirmed(t) for t in tracks.tracker_id], bool)]

    def track(self, frame: np.ndarray) -> Tuple[sv.Detections, float, int]:
        """Returns (tracks in full-frame pixels at real size, sum of detection confidences, detections).

        The tracks belong to `self.shown`: the previous frame in motion mode, this frame otherwise."""
        if self.motion is not None:
            return self._track_motion(frame)
        self.shown = frame
        dets, _ = self.engine.infer_tiles(apply_mask(frame, self.mask), self.tiles, self.tile_overlap)
        det = to_sv(dets)
        if len(det):
            det.xyxy = scale_boxes(det.xyxy, self.box_pad)
        tracks = self.tracker.update_with_detections(det)
        if len(tracks):
            tracks.xyxy = scale_boxes(tracks.xyxy, 1 / self.box_pad)    # real size for counting and drawing
        return tracks, float(sum(d.confidence for d in dets)), len(dets)

    def _track_motion(self, frame: np.ndarray) -> Tuple[sv.Detections, float, int]:
        masked = apply_mask(frame, self.mask)
        prev, self._prev = self._prev, (frame, masked)
        found: List[List[Detection]] = []

        def detect() -> List[Detection]:
            """YOLO on the frame the boxes belong to, at most once per frame."""
            if not found:
                found.append(self.engine.infer_tiles(prev[1], self.tiles, self.tile_overlap)[0])
            return found[0]
        flying = self.motion(masked, (lambda: [d.bbox for d in detect()]) if prev is not None else None)
        self.frame_no += 1
        self.shown = prev[0] if prev else frame
        conf, n_dets = 0.0, 0
        if prev is not None and (found or any(tid not in self.confirmed for tid, _ in flying)):
            # YOLO while some track is unconfirmed (or already run to split merged birds)
            dets = detect()
            conf, n_dets = float(sum(d.confidence for d in dets)), len(dets)
            p = self.confirm_pad
            for tid, b in flying:
                if any(b[0] - p < d.bbox[2] and d.bbox[0] - p < b[2] and b[1] - p < d.bbox[3] and d.bbox[1] - p < b[3]
                       for d in dets):
                    self.confirmed[tid] = self.frame_no
        for tid, _ in flying:
            if tid in self.confirmed:
                self.confirmed[tid] = self.frame_no
        self.confirmed = {k: v for k, v in self.confirmed.items() if self.frame_no - v <= self.forget_after}
        if not flying:
            return sv.Detections.empty(), conf, n_dets
        tracks = sv.Detections(xyxy=np.array([b for _, b in flying], np.float32),
                               tracker_id=np.array([tid for tid, _ in flying], int))
        return tracks, conf, n_dets


def track_ids(tracks: sv.Detections):
    return tracks.tracker_id if tracks.tracker_id is not None else []


# "#id" at font scale 0.5 rises about 10 px above its baseline
LABEL_HEIGHT = 12


def label_origin(box: Sequence[int], frame_shape: Tuple[int, ...], text_width: int = 0) -> Tuple[int, int]:
    """Where the "#id" text starts: above the box, below it at the top edge, shifted left at the right edge."""
    height, width = frame_shape[0], frame_shape[1]
    x = min(max(int(box[0]), 0), max(width - 1 - text_width, 0))
    y = int(box[1]) - 4 if int(box[1]) - 4 >= LABEL_HEIGHT else int(box[3]) + LABEL_HEIGHT + 2
    return x, min(y, height - 1)


def counts_text(entry: int, exit_: int) -> str:
    """One short line: today's exits, entries and their total."""
    return f"Ra {exit_}   Vào {entry}   Tổng {entry + exit_}"


def font_px(frame_height: int) -> int:
    """28 px at 1080 p, as big as the camera's clock, in proportion to the frame so it hides the same share of any frame."""
    return max(14, round(28 * frame_height / 1080))


@lru_cache(maxsize=4)
def _font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_PATH, size)


@lru_cache(maxsize=16)
def text_patch(text: str, size: int) -> np.ndarray:
    """White text with a black outline as grey + alpha (H x W x 2); cached, the counts change only now and then."""
    font, stroke = _font(size), max(1, size // 12)
    left, top, right, bottom = font.getbbox(text, stroke_width=stroke)
    img = Image.new("LA", (right - left, bottom - top), (0, 0))
    ImageDraw.Draw(img).text((-left, -top), text, font=font, fill=(255, 255), stroke_width=stroke, stroke_fill=(0, 255))
    return np.asarray(img)


def put_text_bottom_left(frame: np.ndarray, text: str) -> None:
    """Blend the text into the bottom-left corner; only the pixels of the letters change."""
    size = font_px(frame.shape[0])
    patch, margin = text_patch(text, size), max(4, size // 3)
    h = min(patch.shape[0], frame.shape[0] - margin)
    w = min(patch.shape[1], frame.shape[1] - margin)
    y = frame.shape[0] - margin - h
    roi = frame[y:y + h, margin:margin + w]
    grey = patch[:h, :w, :1].astype(np.float32)
    alpha = patch[:h, :w, 1:].astype(np.float32) / 255
    roi[:] = (grey * alpha + roi * (1 - alpha)).astype(np.uint8)


def draw(frame: np.ndarray, tracks: sv.Detections, counter: MultiRingCounter, counts: Tuple[int, int],
         show_rings: bool = False) -> np.ndarray:
    """Green box + #id per bird and today's counts (entry, exit) in one line at the bottom left.

    The counting rings only count: viewers do not see them, unless `show_rings` (calibration, tools)."""
    if show_rings:
        cv2.polylines(frame, [p.astype(np.int32) for p in counter.polygons], True, YELLOW, 2)
    for box, tid in zip(tracks.xyxy.astype(int), track_ids(tracks)):
        cv2.rectangle(frame, (box[0], box[1]), (box[2], box[3]), GREEN, 2)
        label = f"#{tid}"
        (text_width, _), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        cv2.putText(frame, label, label_origin(box, frame.shape, text_width), cv2.FONT_HERSHEY_SIMPLEX, 0.5, GREEN, 1)
    # The camera's clock is top-left, so the line sits at the bottom; outlined text, no box, hides little
    put_text_bottom_left(frame, counts_text(*counts))
    return frame

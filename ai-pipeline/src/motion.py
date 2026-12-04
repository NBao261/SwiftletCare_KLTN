"""Tracks every flying object by motion; pipeline.py lets YOLO confirm a track before it is counted.

A swiftlet crossing the hole moves 150–200 px/frame and is a faint blur for 1–2 frames, which YOLO mostly misses.
Detection = 3-frame difference (keeps the blur at the middle frame, so results lag one frame) + MOG2 (slow birds),
fragments merged by box size; tracks are linked on their predicted position with a wide gate, because a fast bird's
boxes in two frames never overlap; still or crawling tracks (a lizard on the wall, a fixed bright spot) are neither
drawn nor counted. Every constant comes from the `motion` section of config.yaml.
"""
import math
from collections import deque
from dataclasses import dataclass, field
from typing import Deque, List, Optional, Sequence, Tuple

import cv2
import numpy as np

Box = Tuple[float, float, float, float]
Point = Tuple[float, float]


def _gray(frame: np.ndarray, scale: float) -> np.ndarray:
    return cv2.cvtColor(cv2.resize(frame, None, fx=scale, fy=scale), cv2.COLOR_BGR2GRAY)


def _odd(px: float, scale: float) -> int:
    """A kernel side given in full-frame px, on the scaled frame: odd, at least 3."""
    return max(3, int(round(px * scale)) | 1)


def _ellipse(px: float, scale: float) -> np.ndarray:
    side = _odd(px, scale)
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (side, side))


class BigChange:
    """Is a change of more than `max_fraction` of the frame noise (drop the frame) or one big object (keep it)?

    The camera re-exposing or switching its infrared changes almost the whole frame, or speckles it all over; a
    bird flying past the lens changes up to about half of it as one solid patch."""

    def __init__(self, c: dict, scale: float):
        self.c = c
        self.kernel = _ellipse(c["solid_kernel_px"], scale)

    def is_noise(self, changed: np.ndarray, max_fraction: float) -> bool:
        frac = float(changed.mean())
        if frac <= max_fraction:
            return False
        if frac > self.c["max_object_fraction"]:
            return True
        mask = changed.astype(np.uint8)
        return cv2.morphologyEx(mask, cv2.MORPH_OPEN, self.kernel).sum() < self.c["min_solid"] * mask.sum()


class StreakDetector:
    """Call once per frame; returns the blur boxes of the PREVIOUS frame (changed in both t-1→t and t→t+1)."""

    def __init__(self, c: dict, scale: float, big: BigChange):
        self.c, self.scale, self.big = c, scale, big
        self.kernel = _ellipse(c["dilate_px"], scale)
        self.blur = _odd(c["blur_px"], scale)
        self.g0: Optional[np.ndarray] = None
        self.g1: Optional[np.ndarray] = None

    def __call__(self, frame: np.ndarray) -> List[Box]:
        g2 = cv2.GaussianBlur(_gray(frame, self.scale), (self.blur, self.blur), 0)
        g0, g1 = self.g0, self.g1
        self.g0, self.g1 = g1, g2
        if g0 is None or g1 is None:
            return []
        a = cv2.absdiff(g1, g0) >= self.c["diff_threshold"]
        b = cv2.absdiff(g2, g1) >= self.c["diff_threshold"]
        if self.big.is_noise(a, self.c["max_fraction"]) or self.big.is_noise(b, self.c["max_fraction"]):
            return []
        # dilate each mask before the intersection: a faint blur does not line up pixel for pixel
        a = cv2.dilate(a.astype(np.uint8) * 255, self.kernel)
        b = cv2.dilate(b.astype(np.uint8) * 255, self.kernel)
        mask = cv2.dilate(cv2.bitwise_and(a, b), self.kernel)
        out = []
        for contour in cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
            x, y, w, h = (v / self.scale for v in cv2.boundingRect(contour))
            if max(w, h) >= self.c["min_side_px"] and w * h >= self.c["min_area_px"]:
                out.append((x, y, x + w, y + h))
        return out


class BlobDetector:
    """MOG2 background subtraction: birds that move slowly enough to leave no blur."""

    def __init__(self, c: dict, scale: float, max_side_px: float, big: BigChange):
        self.c, self.scale, self.max_side, self.big = c, scale, max_side_px, big
        self.bg = cv2.createBackgroundSubtractorMOG2(history=c["history"], varThreshold=c["var_threshold"],
                                                     detectShadows=False)
        self.kernel = _ellipse(c["open_px"], scale)

    def __call__(self, frame: np.ndarray) -> List[Box]:
        small = _gray(frame, self.scale)
        mask = cv2.morphologyEx(self.bg.apply(small), cv2.MORPH_OPEN, self.kernel)
        if self.big.is_noise(mask > 0, self.c["max_fraction"]):   # whole frame re-exposed: learn the background again
            self.bg.apply(small, learningRate=1)   # 1 = this frame becomes the whole background
            return []
        out = []
        for contour in cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
            x, y, w, h = (v / self.scale for v in cv2.boundingRect(contour))
            if self.c["min_side_px"] <= max(w, h) <= self.max_side:
                out.append((x, y, x + w, y + h))
        return out


def _side(b: Sequence[float]) -> float:
    return max(b[2] - b[0], b[3] - b[1])


def merge(boxes: Sequence[Sequence[float]], pad_px: float, share: float, cap_px: float) -> List[Box]:
    """Union boxes closer than max(pad_px, share × the larger box's side), at most cap_px: a bird close to the lens
    is one box, not its wing fragments, while two small birds a few body lengths apart stay two."""
    out: List[List[float]] = []
    for b in boxes:
        b = list(b)
        k = 0
        while k < len(out):
            o = out[k]
            pad = min(cap_px, max(pad_px, share * max(_side(b), _side(o))))
            if b[0] - pad < o[2] and o[0] - pad < b[2] and b[1] - pad < o[3] and o[1] - pad < b[3]:
                b = [min(b[0], o[0]), min(b[1], o[1]), max(b[2], o[2]), max(b[3], o[3])]
                out.pop(k)
                k = 0
            else:
                k += 1
        out.append(b)
    return [tuple(b) for b in out]


@dataclass
class Track:
    id: int
    points: Deque[Point]
    velocity: Point = (0.0, 0.0)
    missed: int = 0
    near_still: bool = False          # born where a still object just was (the lizard moving on)
    side: float = 0.0                 # longer side of the last box


class Linker:
    """Greedy nearest-first matching of boxes to tracks on their predicted position."""

    def __init__(self, c: dict):
        self.c = c
        self.tracks: List[Track] = []
        self.next_id = 1
        self.frame = 0
        self.spots: List[Tuple[float, float, int]] = []   # (x, y, frame) where a still object was seen

    def still(self, t: Track) -> bool:
        """Median step below min_step_px over enough points: standing or crawling, not flying."""
        s = self.c["still"]
        if len(t.points) < s["after_points"]:
            return t.near_still
        p = list(t.points)
        return float(np.median([math.dist(a, b) for a, b in zip(p[:-1], p[1:])])) < s["min_step_px"]

    def _gate(self, t: Track, box_side: float) -> float:
        g = self.c["gate"]
        if self.still(t):
            return g["still_px"]            # takes only boxes right next to it, never a bird flying past
        # a bird close to the lens is big and moves a big step each frame; only a box about as big may join it that
        # far, or a big track swallows the small birds around it
        by_size = g["size_factor"] * t.side if box_side >= g["size_match"] * t.side else 0.0
        if len(t.points) > 1:
            return max(g["min_px"], g["speed_factor"] * math.hypot(*t.velocity), by_size)
        return max(g["new_px"], by_size)

    def update(self, boxes: Sequence[Box]) -> List[Track]:
        """One frame of boxes → the track of each box (new tracks for unmatched boxes)."""
        self.frame += 1
        cents = [((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) for b in boxes]
        pairs = []
        for ti, t in enumerate(self.tracks):
            (x, y), (vx, vy), n = t.points[-1], t.velocity, t.missed + 1
            for di, c in enumerate(cents):
                d = math.dist((x + vx * n, y + vy * n), c)
                if d <= self._gate(t, _side(boxes[di])):
                    pairs.append((d, ti, di))
        used_t, out = set(), [None] * len(boxes)
        for _, ti, di in sorted(pairs):
            if ti in used_t or out[di] is not None:
                continue
            used_t.add(ti)
            t = self.tracks[ti]
            (x, y), n = t.points[-1], t.missed + 1
            t.velocity = ((cents[di][0] - x) / n, (cents[di][1] - y) / n)
            t.points.append(cents[di])
            t.missed = 0
            t.side = _side(boxes[di])
            out[di] = t
        for ti, t in enumerate(self.tracks):
            if ti not in used_t:
                t.missed += 1
        s = self.c["still"]
        self.tracks = [t for t in self.tracks if t.missed <= self.c["lost_frames"]]
        self.spots = [p for p in self.spots if self.frame - p[2] <= s["memory_frames"]]
        self.spots += [(*t.points[-1], self.frame) for t in self.tracks
                       if len(t.points) >= s["after_points"] and self.still(t)]
        for di, c in enumerate(cents):
            if out[di] is None:
                near = any(math.dist(c, p[:2]) <= self.c["gate"]["still_px"] for p in self.spots)
                t = Track(self.next_id, deque([c], maxlen=s["window_points"]), near_still=near, side=_side(boxes[di]))
                self.next_id += 1
                self.tracks.append(t)
                out[di] = t
        return out


class MotionTracker:
    """Masked frame in → flying tracks [(id, box)] of the PREVIOUS frame (the 3-frame difference lags one)."""

    def __init__(self, c: dict):
        self.c = c
        big = BigChange(c["big_change"], c["scale"])
        self.streaks = StreakDetector(c["streak"], c["scale"], big)
        self.blobs = BlobDetector(c["blob"], c["scale"], c["max_side_px"], big)
        self.linker = Linker(c)
        self._prev_blobs: Optional[List[Box]] = None

    def __call__(self, masked: np.ndarray) -> List[Tuple[int, Box]]:
        streaks, blobs = self.streaks(masked), self.blobs(masked)
        prev, self._prev_blobs = self._prev_blobs, blobs
        if prev is None:
            return []
        m = self.c["merge"]
        boxes = merge(streaks + prev, m["pad_px"], m["share"], m["cap_px"])
        tracks = self.linker.update(boxes)
        return [(t.id, b) for b, t in zip(boxes, tracks) if not self.linker.still(t)]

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
from typing import Callable, Deque, List, Optional, Sequence, Tuple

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


def merge_groups(boxes: Sequence[Sequence[float]], pad_px: float, share: float, cap_px: float) -> List[List[Box]]:
    """Group boxes closer than max(pad_px, share × the larger box's side), at most cap_px: a bird close to the lens
    is one group, not its wing fragments, while two small birds a few body lengths apart stay two."""
    out: List[Tuple[List[float], List[Box]]] = []
    for b in boxes:
        u, parts = list(b), [tuple(b)]
        k = 0
        while k < len(out):
            o, o_parts = out[k]
            pad = min(cap_px, max(pad_px, share * max(_side(u), _side(o))))
            if u[0] - pad < o[2] and o[0] - pad < u[2] and u[1] - pad < o[3] and o[1] - pad < u[3]:
                u = [min(u[0], o[0]), min(u[1], o[1]), max(u[2], o[2]), max(u[3], o[3])]
                parts += o_parts
                out.pop(k)
                k = 0
            else:
                k += 1
        out.append((u, parts))
    return [parts for _, parts in out]


def union(parts: Sequence[Sequence[float]]) -> Box:
    return (min(p[0] for p in parts), min(p[1] for p in parts), max(p[2] for p in parts), max(p[3] for p in parts))


def merge(boxes: Sequence[Sequence[float]], pad_px: float, share: float, cap_px: float) -> List[Box]:
    return [union(g) for g in merge_groups(boxes, pad_px, share, cap_px)]


def _overlap(a: Sequence[float], b: Sequence[float]) -> float:
    return max(0.0, min(a[2], b[2]) - max(a[0], b[0])) * max(0.0, min(a[3], b[3]) - max(a[1], b[1]))


def _center_in(a: Sequence[float], b: Sequence[float]) -> bool:
    cx, cy = (a[0] + a[2]) / 2, (a[1] + a[3]) / 2
    return b[0] <= cx <= b[2] and b[1] <= cy <= b[3]


def split_by_birds(parts: List[Box], birds: Sequence[Sequence[float]]) -> List[List[Box]]:
    """A group whose parts YOLO sees as two or more birds is split, one group per bird: swiftlets flying side by side
    are close enough to merge. Two YOLO boxes are one bird when the centre of one lies in the other (tile copies)."""
    if len(parts) < 2:
        return [parts]
    g = union(parts)
    distinct: List[Sequence[float]] = []
    for b in birds:
        if _overlap(b, g) > 0 and not any(_center_in(b, o) or _center_in(o, b) for o in distinct):
            distinct.append(b)
    if len(distinct) < 2:
        return [parts]
    groups: List[List[Box]] = [[] for _ in distinct]
    for p in parts:
        overlaps = [_overlap(p, b) for b in distinct]
        if max(overlaps) > 0:
            k = int(np.argmax(overlaps))
        else:       # a fragment on no bird joins the nearest one
            pc = ((p[0] + p[2]) / 2, (p[1] + p[3]) / 2)
            k = min(range(len(distinct)), key=lambda i: math.dist(pc, ((distinct[i][0] + distinct[i][2]) / 2,
                                                                      (distinct[i][1] + distinct[i][3]) / 2)))
        groups[k].append(p)
    return [grp for grp in groups if grp]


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
                gate = self._gate(t, _side(boxes[di]))
                if d <= gate:
                    # MOG2 leaves a small ghost where the bird just was; a box under size_match of the track's side
                    # goes last, so the ghost does not take the id and the bird become a new track
                    if _side(boxes[di]) < self.c["gate"]["size_match"] * t.side:
                        d += gate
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

    def __call__(self, masked: np.ndarray,
                 birds: Optional[Callable[[], Sequence[Sequence[float]]]] = None) -> List[Tuple[int, Box]]:
        """birds: YOLO boxes of the previous frame, asked only when separate fragments were merged (split side-by-side
        birds)."""
        streaks, blobs = self.streaks(masked), self.blobs(masked)
        prev, self._prev_blobs = self._prev_blobs, blobs
        if prev is None:
            return []
        m = self.c["merge"]
        groups = merge_groups(streaks + prev, m["pad_px"], m["share"], m["cap_px"])
        # parts that only lie close (not overlapping) may be birds side by side: ask YOLO
        if birds is not None and any(len(merge_groups(g, 0, 0, 0)) > 1 for g in groups if len(g) > 1):
            seen = birds()
            groups = [h for g in groups for h in split_by_birds(g, seen)]
        boxes = [union(g) for g in groups]
        tracks = self.linker.update(boxes)
        return [(t.id, b) for b, t in zip(boxes, tracks) if not self.linker.still(t)]

"""Counts swiftlets crossing a closed ring around the entrance hole; fast tracks lost at the hole are extrapolated."""
from dataclasses import dataclass
from datetime import datetime
from typing import Callable, Dict, Iterable, List, Optional, Sequence, Tuple

import cv2
import numpy as np

Point = Tuple[float, float]
SESSION_TYPES = ("MORNING_EXIT", "EVENING_ENTRY")


@dataclass
class _Track:
    inside: bool
    first: Point
    last: Point
    prev: Optional[Point] = None
    last_frame: int = 0
    seen: int = 1
    ever_outside: bool = False
    from_hole: bool = False                 # born in the ring, or came out of it in frames nobody detected
    first_side: float = 0.0                 # longer side of the first and the last box
    last_side: float = 0.0
    max_side: float = 0.0                   # largest box of the whole track
    first_frame: int = 0
    born_inside: bool = False
    claimed: bool = False                   # continues an earlier track lost across the ring (stitch)
    joined_confirmed: bool = False          # that earlier track was confirmed


class RingCounter:
    """ring: frame-ratio points; into_ring_is_exit: going into the ring = EXIT; lost_frames = the tracker's lost_track_buffer.

    once_per_track: count a track at most once, when it is lost, from where it appeared and where it was lost
    (out of the hole and away = one way, from the room into the hole = the other), so a bird circling at the
    hole and crossing the ring many times counts once or not at all. Otherwise every crossing counts.

    counts: asked once per track when it is lost; False = the track is neither counted nor ambiguous (motion
    tracks YOLO never confirmed). Needs once_per_track, since confirmation may come after a crossing.

    max_side_px: with once_per_track, a track born or lost with a box larger than this does not count from that end:
    a bird close to the lens covers the ring in the image without being at the hole.

    stitch_px, stitch_frames: with once_per_track, when a track ends it is handed to a track born on the other side
    of the ring 0..stitch_frames frames after its last box and at most stitch_px away, which then counts the bird:
    a fragment born and lost in the hole, then a bird flying into the room, or a bird from the room lost before
    the hole, then a fragment in the hole. The blur at the hole breaks a track there."""

    def __init__(self, ring: Sequence[Sequence[float]], width: int, height: int,
                 into_ring_is_exit: bool = True, base_entry: int = 0, base_exit: int = 0, *,
                 lost_frames: int = 15, extrapolate_frames: int = 0, min_speed_px: float = 0.0,
                 once_per_track: bool = False, counts: Optional[Callable[[int], bool]] = None,
                 max_side_px: Optional[float] = None, stitch_px: float = 0.0, stitch_frames: int = 0):
        if counts is not None and not once_per_track:
            raise ValueError("counts needs once_per_track")
        self._counts = counts
        self._max_side = max_side_px
        self._stitch_px, self._stitch_frames = stitch_px, stitch_frames
        self.entry_count = base_entry
        self.exit_count = base_exit
        self.ambiguous = 0
        self._lost_frames = lost_frames
        self._extrapolate = extrapolate_frames
        self._min_speed = min_speed_px
        self._once = once_per_track
        self._frame = 0
        self.counted: List[Tuple[int, int, int]] = []   # (track id, entries, exits) counted by the last update
        # Kept until lost_frames have passed, so a track lost for a few frames still counts
        self._tracks: Dict[int, _Track] = {}
        self.set_ring(ring, width, height, into_ring_is_exit)

    def set_ring(self, ring: Sequence[Sequence[float]], width: int, height: int, into_ring_is_exit: bool) -> None:
        """Swap in a redrawn ring without losing the session's counts; track positions are forgotten."""
        if len(ring) < 3:
            raise ValueError("ring needs at least 3 points")
        self.polygon = np.array([(x * width, y * height) for x, y in ring], np.float32)
        self._into_ring_is_exit = into_ring_is_exit
        self._tracks.clear()

    def contains(self, point: Point) -> bool:
        return cv2.pointPolygonTest(self.polygon, (float(point[0]), float(point[1])), False) > 0

    def _count(self, into_ring: bool) -> Tuple[int, int]:
        """into_ring=True: the bird went into the ring. Returns (new_entries, new_exits)."""
        if into_ring == self._into_ring_is_exit:
            self.exit_count += 1
            return 0, 1
        self.entry_count += 1
        return 1, 0

    def _reaches_ring(self, start: Point, step: Point) -> bool:
        """Does start + step*k fall inside the ring for some k in 1..extrapolate_frames (fast tracks only)?"""
        if self._extrapolate <= 0 or np.hypot(*step) < self._min_speed:
            return False
        return any(self.contains((start[0] + step[0] * k, start[1] + step[1] * k))
                   for k in range(1, self._extrapolate + 1))

    def update(self, track_ids: Iterable[int], boxes: Iterable[Sequence[float]]) -> Tuple[int, int]:
        """One frame of tracks (ids, full-frame pixel boxes); call it every frame so lost tracks get finalised."""
        self._frame += 1
        self.counted = []
        entries = exits = 0
        for tid, (x1, y1, x2, y2) in zip(track_ids, boxes):
            c = ((x1 + x2) / 2, (y1 + y2) / 2)
            side = max(x2 - x1, y2 - y1)
            inside = self.contains(c)
            t = self._tracks.get(int(tid))
            if t is None:
                self._tracks[int(tid)] = _Track(inside, c, c, last_frame=self._frame, ever_outside=not inside,
                                                from_hole=inside, first_side=side, last_side=side,
                                                first_frame=self._frame, born_inside=inside, max_side=side)
                continue
            t.prev, t.last, t.last_frame, t.seen, t.last_side = t.last, c, self._frame, t.seen + 1, side
            t.max_side = max(t.max_side, side)
            e = x = 0
            if inside != t.inside:                  # crossed the ring, either way
                if not self._once:
                    e, x = self._count(into_ring=inside)
            elif t.seen == 2 and not inside and not t.from_hole:   # came out of the hole in frames nobody detected
                back = (t.first[0] - c[0], t.first[1] - c[1])
                if self._reaches_ring(t.first, back):
                    t.from_hole = True
                    if not self._once:
                        e, x = self._count(into_ring=False)
            entries, exits = entries + e, exits + x
            t.inside = inside
            t.ever_outside = t.ever_outside or not inside

        lost = [k for k, t in self._tracks.items() if self._frame - t.last_frame > self._lost_frames]
        for tid in sorted(lost, key=lambda k: (self._tracks[k].last_frame, k)):
            t = self._tracks.pop(tid)
            if self._once and self._stitch_frames > 0 and self._hand_over(tid, t):
                continue
            if self._counts is not None and not (self._counts(tid) or t.joined_confirmed):
                continue
            if self._once:
                e, x = self._finish_once(t)
                entries, exits = entries + e, exits + x
                if e or x:
                    self.counted.append((tid, e, x))
                continue
            if t.inside:
                if not t.ever_outside:              # born and lost inside: in or out cannot be told
                    self.ambiguous += 1
            elif t.prev is not None:                # went into the hole in frames nobody detected
                step = (t.last[0] - t.prev[0], t.last[1] - t.prev[1])
                if self._reaches_ring(t.last, step):
                    e, x = self._count(into_ring=True)
                    entries, exits = entries + e, exits + x
        return entries, exits


    def _hand_over(self, tid: int, old: _Track) -> bool:
        """Hand a finished track to the track that continues it across the ring; True = handed, do not count it."""
        fragment = old.inside and old.from_hole and not old.ever_outside     # born and lost in the hole
        from_room = not old.inside and not old.from_hole                    # came from the room, lost outside
        big = self._max_side if self._max_side is not None else float("inf")
        if not (fragment or from_room) or old.max_side > big:
            return False        # a bird close to the lens ends in small fragments next to the ring
        if from_room and self._counts is not None and not (self._counts(tid) or old.joined_confirmed):
            return False        # the bird from the room was seen by YOLO; small fragments near the ring are not
        best: Optional[Tuple[float, _Track]] = None
        for new in self._tracks.values():
            gap_frames = new.first_frame - old.last_frame
            if new.claimed or new.born_inside == old.inside or not 0 <= gap_frames <= self._stitch_frames:
                continue
            if (from_room and new.ever_outside) or new.max_side > big:   # out again: a bird coming in, not this one
                continue
            gap = float(np.hypot(new.first[0] - old.last[0], new.first[1] - old.last[1]))
            if gap <= self._stitch_px and (best is None or gap < best[0]):
                best = (gap, new)
        if best is None:
            return False
        new = best[1]
        new.claimed = True
        new.from_hole, new.first_side = old.from_hole, old.first_side
        new.ever_outside = new.ever_outside or old.ever_outside
        new.joined_confirmed = old.joined_confirmed or (self._counts is not None and self._counts(tid))
        return True

    def _finish_once(self, t: _Track) -> Tuple[int, int]:
        step = (t.last[0] - t.prev[0], t.last[1] - t.prev[1]) if t.prev is not None else (0.0, 0.0)
        to_hole = t.inside or (t.prev is not None and self._reaches_ring(t.last, step))
        from_hole = t.from_hole
        if self._max_side is not None:          # an end decided by a huge box is a bird close to the lens
            from_hole = from_hole and t.first_side <= self._max_side
            to_hole = to_hole and t.last_side <= self._max_side
        if from_hole and not to_hole:
            return self._count(into_ring=False)
        if to_hole and not from_hole:
            return self._count(into_ring=True)
        if t.inside and not t.ever_outside:      # born and lost inside: in or out cannot be told
            self.ambiguous += 1
        return 0, 0


Ring = Tuple[Sequence[Sequence[float]], bool]   # points as frame ratios, into_ring_is_exit


class MultiRingCounter:
    """One RingCounter per entrance hole on the same camera; their entries and exits add up.

    A track counted by two rings (a bird flying from one hole's ring to the other's: entry at one, exit at the other)
    counts once, in the direction of `session` (BR-12: MORNING_EXIT keeps the exit, EVENING_ENTRY the entry); outside
    a session the first ring decides. Needs once_per_track."""

    def __init__(self, rings: Sequence[Ring], width: int, height: int, base_entry: int = 0, base_exit: int = 0,
                 **options: float):
        self._size, self._options = (width, height), options
        self._base = (base_entry, base_exit, 0)
        self.rings = self._make(rings)
        self.session: Optional[str] = None

    def _make(self, rings: Sequence[Ring]) -> List[RingCounter]:
        if not rings:
            raise ValueError("at least one ring is needed")
        return [RingCounter(points, *self._size, into_ring_is_exit, **self._options) for points, into_ring_is_exit in rings]

    def set_rings(self, rings: Sequence[Ring]) -> None:
        """Swap in redrawn rings without losing the counts made so far."""
        new = self._make(rings)
        self._base = (self.entry_count, self.exit_count, self.ambiguous)
        self.rings = new

    @property
    def entry_count(self) -> int:
        return self._base[0] + sum(r.entry_count for r in self.rings)

    @property
    def exit_count(self) -> int:
        return self._base[1] + sum(r.exit_count for r in self.rings)

    @property
    def ambiguous(self) -> int:
        return self._base[2] + sum(r.ambiguous for r in self.rings)

    @property
    def polygons(self) -> List[np.ndarray]:
        return [r.polygon for r in self.rings]

    def contains(self, point: Point) -> bool:
        return any(r.contains(point) for r in self.rings)

    def update(self, track_ids: Iterable[int], boxes: Iterable[Sequence[float]]) -> Tuple[int, int]:
        ids, boxes = list(track_ids), list(boxes)
        entries = exits = 0
        by_track: Dict[int, List[Tuple[RingCounter, int, int]]] = {}
        for ring in self.rings:
            e, x = ring.update(ids, boxes)
            entries, exits = entries + e, exits + x
            for tid, te, tx in ring.counted:
                by_track.setdefault(tid, []).append((ring, te, tx))
        prefer = {"EVENING_ENTRY": 1, "MORNING_EXIT": 2}.get(self.session or "")
        for events in by_track.values():
            if len(events) < 2:
                continue
            keep = next((ev for ev in events if prefer and ev[prefer]), events[0])
            for ev in events:
                if ev is not keep:
                    ring, te, tx = ev
                    ring.entry_count, ring.exit_count = ring.entry_count - te, ring.exit_count - tx
                    entries, exits = entries - te, exits - tx
        return entries, exits


def current_session(windows: Dict[str, Sequence[str]], now: datetime) -> Optional[str]:
    """Phiên đang diễn ra theo giờ của `now` ("HH:MM", đầu tính, cuối không tính)."""
    hhmm = now.strftime("%H:%M")
    for name, (start, end) in windows.items():
        if start <= hhmm < end:
            return name
    return None


class BucketClock:
    """Cắt số đếm cả ngày thành khoảng căn theo đồng hồ; mất hình thì khoảng dài hơn nhưng giữ mốc đầu."""

    def __init__(self, minutes: int, now: float, total: Tuple[int, int] = (0, 0)):
        self.length = minutes * 60
        self.start = now // self.length * self.length
        self._base = total

    def roll(self, now: float, total: Tuple[int, int]) -> Optional[Tuple[float, int, int]]:
        if now < self.start + self.length:
            return None
        done = (self.start, total[0] - self._base[0], total[1] - self._base[1])
        self.start, self._base = now // self.length * self.length, total
        return done

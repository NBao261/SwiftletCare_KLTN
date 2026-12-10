"""Motion tracking (tracking.mode: motion): fast objects keep one id, still objects are dropped, close-up fragments
merge, and only tracks YOLO confirmed are counted."""
import copy
from pathlib import Path

import numpy as np
import pytest
import yaml

from counting import RingCounter
from inference import Detection
from motion import BigChange, Linker, merge, merge_groups, split_by_birds
from pipeline import FramePipeline
from stream import make_counter

CONFIG = yaml.safe_load((Path(__file__).resolve().parents[1] / "config" / "config.yaml").read_text(encoding="utf-8-sig"))
M = CONFIG["motion"]
MERGE = (M["merge"]["pad_px"], M["merge"]["share"], M["merge"]["cap_px"])


def test_fast_object_whose_boxes_never_overlap_keeps_one_id():
    link = Linker(M)
    ids = {link.update([(100 + 150 * k, 200, 130 + 150 * k, 230)])[0].id for k in range(8)}
    assert ids == {1}


def test_fragments_of_a_bird_close_to_the_lens_merge_but_two_small_birds_stay_apart():
    assert len(merge([(500, 300, 900, 600), (930, 350, 940, 360), (480, 620, 490, 630)], *MERGE)) == 1
    assert len(merge([(100, 100, 120, 120), (160, 100, 180, 120)], *MERGE)) == 2


def test_two_birds_side_by_side_are_split_by_yolo_but_a_close_up_bird_stays_one():
    two = merge_groups([(100, 100, 150, 140), (155, 100, 205, 140), (148, 110, 160, 125)], *MERGE)
    assert len(two) == 1, "close enough to merge"
    split = split_by_birds(two[0], [(98, 98, 152, 142), (154, 99, 206, 141)])
    assert sorted(len(g) for g in split) == [1, 2], "each bird keeps its own parts, the stray fragment joins one"
    close_up = merge_groups([(500, 300, 900, 600), (930, 350, 940, 360)], *MERGE)[0]
    tile_copies = [(495, 295, 905, 605), (520, 310, 890, 590)]
    assert split_by_birds(close_up, tile_copies) == [close_up], "one bird seen twice in the tile overlap"
    assert split_by_birds(close_up, []) == [close_up]


def test_still_object_does_not_steal_a_bird_flying_past():
    link = Linker(M)
    for _ in range(4):
        lizard = link.update([(500, 500, 510, 510)])[0]
    assert link.still(lizard)
    tracks = link.update([(500, 500, 510, 510), (600, 500, 630, 530)])
    assert tracks[0] is lizard and tracks[1] is not lizard


def test_still_object_seen_again_after_losing_it_is_still_but_a_bird_passing_there_is_not():
    link = Linker(M)
    for _ in range(4):
        lizard = link.update([(500, 500, 510, 510)])[0]
    for _ in range(M["lost_frames"] + 1):
        link.update([])
    again = link.update([(505, 505, 515, 515)])[0]
    assert again is not lizard and link.still(again)
    for x in (540, 600, 660):
        bird = link.update([(x, 500, x + 20, 520)])[0]
    assert not link.still(bird)


def test_a_bird_close_to_the_lens_is_kept_but_a_re_exposed_frame_is_dropped():
    big = BigChange(M["big_change"], M["scale"])
    bird = np.zeros((540, 960), bool)
    bird[100:400, 300:700] = True                                 # one solid patch, 23 % of the frame
    assert not big.is_noise(bird, 0.10)
    assert big.is_noise(np.ones((540, 960), bool), 0.10)          # the whole frame changed
    speckle = np.random.default_rng(0).random((540, 960)) < 0.3   # 30 % of the pixels, scattered
    assert big.is_noise(speckle, 0.10)


def test_a_big_object_moving_more_than_the_new_track_gate_keeps_its_id():
    link = Linker(M)
    ids = {link.update([(x, 100, x + 600, 700)])[0].id for x in (0, 300, 600, 900)}   # 300 px steps > new_px
    assert ids == {1}
    # predicted at (1500, 400): a small bird 500 px away is outside the speed gate (1.5 × 300) but inside the size one
    small = link.update([(1485, 885, 1515, 915)])[0]
    assert small.id != 1, "a big track must not swallow a small bird"


SQUARE = [(0.25, 0.25), (0.75, 0.25), (0.75, 0.75), (0.25, 0.75)]


def test_counter_skips_tracks_that_are_not_confirmed():
    c = RingCounter(SQUARE, 100, 100, lost_frames=1, once_per_track=True, counts=lambda tid: tid == 1)
    for x in (5, 20, 40):                         # both fly into the hole; only track 1 was confirmed
        c.update([1, 2], [(x - 3, 47, x + 3, 53), (x - 3, 57, x + 3, 63)])
    for _ in range(3):
        c.update([], [])
    assert (c.entry_count, c.exit_count, c.ambiguous) == (0, 1, 0)


def test_confirmation_needs_counting_once_per_track():
    with pytest.raises(ValueError):
        RingCounter(SQUARE, 100, 100, counts=lambda tid: True)


def test_yolo_mode_counts_as_before_and_a_typo_in_the_mode_is_refused():
    cfg = copy.deepcopy(CONFIG)
    cfg["tracking"].update(mode="yolo", count_once_per_track=False)
    counter = make_counter(cfg, 100, 100, counts=lambda tid: False)   # no ValueError, confirmation ignored
    assert all(c._counts is None and c._max_side is None for c in counter.rings)
    cfg["tracking"]["mode"] = "montion"
    with pytest.raises(ValueError):
        FramePipeline(cfg, None, 100, 100)


W, H, SIDE = 640, 360, 30


class SquareFinder:
    """Stands in for YOLO: finds the white square in the frame it is given, or sees nothing."""

    def __init__(self, sees: bool):
        self.sees, self.frames = sees, []

    def infer_tiles(self, frame, tiles, max_overlap):
        self.frames.append(frame)
        ys, xs = np.nonzero(frame[:, :, 0] > 200)
        if not self.sees or not len(xs):
            return [], 0.0
        return [Detection(0, "swiftlet", 0.9, (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))], 0.0


def run_square(sees: bool):
    """A white square flies from the left into the ring (EXIT) and is gone; returns (pipeline, counter, frames)."""
    cfg = copy.deepcopy(CONFIG)
    pipe = FramePipeline(cfg, SquareFinder(sees), W, H)
    counter = make_counter(cfg, W, H, counts=pipe.is_confirmed)
    xs = [None] * 5 + list(range(20, 301, 40)) + [None] * (2 * cfg["tracking"]["lost_track_buffer"] + 5)
    shown = []
    for x in xs:
        frame = np.full((H, W, 3), 60, np.uint8)
        if x is not None:
            frame[100:100 + SIDE, x:x + SIDE] = 255
        tracks, _, _ = pipe.track(frame)
        counter.update(tracks.tracker_id if tracks.tracker_id is not None else [], tracks.xyxy)
        shown.append((pipe.shown, pipe.counted(tracks)))
    return pipe, counter, shown


def test_moving_square_is_one_track_drawn_on_its_own_frame_and_counted_once_confirmed():
    pipe, counter, shown = run_square(sees=True)
    ids = {int(t) for _, tr in shown if tr.tracker_id is not None for t in tr.tracker_id}
    assert len(ids) == 1
    for img, tr in shown:                          # the box surrounds the square on the frame it is drawn on
        for x1, y1, x2, y2 in tr.xyxy.astype(int):
            assert (img[y1:y2, x1:x2, 0] == 255).any()
    assert (counter.entry_count, counter.exit_count) == (0, 1)
    assert not pipe.confirmed, "confirmed ids are forgotten once the counters have finished them"


def test_unconfirmed_square_is_neither_drawn_nor_counted_and_yolo_stops_once_confirmed():
    pipe, counter, shown = run_square(sees=False)
    assert pipe.engine.frames, "the square was tracked, so YOLO was asked"
    assert not any(len(tr) for _, tr in shown), "only tracks that count are drawn"
    assert (counter.entry_count, counter.exit_count, counter.ambiguous) == (0, 0, 0)
    pipe, _, _ = run_square(sees=True)
    assert len(pipe.engine.frames) == 1, "YOLO runs only while a track is unconfirmed"

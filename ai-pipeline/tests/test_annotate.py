"""Every frame sent to viewers shows a green box with its id on every tracked bird and no counting ring (the ring only counts)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import numpy as np  # noqa: E402
import supervision as sv  # noqa: E402
import yaml  # noqa: E402

from counting import MultiRingCounter  # noqa: E402
from inference import Detection  # noqa: E402
from pipeline import GREEN, LABEL_HEIGHT, YELLOW, FramePipeline, counts_text, draw, font_px, label_origin, text_patch  # noqa: E402

CONFIG = yaml.safe_load((Path(__file__).resolve().parents[1] / "config" / "config.yaml").read_text(encoding="utf-8-sig"))
CONFIG["tracking"]["mode"] = "yolo"     # FakeEngine boxes on blank frames: no motion to track
W, H = 640, 360
WHITE = (255, 255, 255)


def blank() -> np.ndarray:
    return np.zeros((H, W, 3), np.uint8)


def counter() -> MultiRingCounter:
    return MultiRingCounter([(CONFIG["tracking"]["ring"], True)], W, H)


SECOND_HOLE = [(0.05, 0.05), (0.2, 0.05), (0.2, 0.2), (0.05, 0.2)]


def has_color(img: np.ndarray, color, x1: int, y1: int, x2: int, y2: int) -> bool:
    """Any pixel of `color` inside the rectangle (clipped to the frame)."""
    region = img[max(y1, 0):min(y2, img.shape[0]), max(x1, 0):min(x2, img.shape[1])]
    return bool(np.all(region == np.array(color, np.uint8), axis=-1).any())


def tracks(boxes, ids) -> sv.Detections:
    return sv.Detections(xyxy=np.array(boxes, np.float32), tracker_id=np.array(ids, int))


def assert_ring(img: np.ndarray, counter: MultiRingCounter) -> None:
    for polygon in counter.polygons:
        pts = polygon.astype(int)
        for a, b in zip(pts, np.roll(pts, -1, axis=0)):
            mx, my = (a + b) // 2
            assert has_color(img, YELLOW, mx - 2, my - 2, mx + 3, my + 3), f"ring edge {a}-{b} not drawn"


def assert_no_ring(img: np.ndarray, counter: MultiRingCounter) -> None:
    assert not has_color(img, YELLOW, 0, 0, W, H), "the counting ring is drawn for the viewers"


def assert_box_and_label(img: np.ndarray, box) -> None:
    x1, y1, x2, y2 = (int(v) for v in box)
    mid_y = (y1 + y2) // 2
    assert has_color(img, GREEN, x1 - 1, mid_y - 1, x1 + 2, mid_y + 2), f"left edge of {box} not drawn"
    lx, ly = label_origin((x1, y1, x2, y2), img.shape)
    assert 0 <= ly < img.shape[0], "the id label is outside the frame"
    # the text sits above its baseline; the box border is outside this strip
    assert has_color(img, GREEN, lx, ly - LABEL_HEIGHT + 2, lx + 30, ly + 1), f"no #id label for {box}"


def test_draw_shows_each_box_with_its_id_and_the_counts_but_not_the_ring():
    ring = counter()
    boxes = [(100, 200, 120, 220), (400, 150, 425, 172)]
    img = draw(blank(), tracks(boxes, [3, 7]), ring, (30, 12))
    assert_no_ring(img, ring)
    for box in boxes:
        assert_box_and_label(img, box)
    assert has_color(img, WHITE, 10, H - 40, 600, H - 5), "counts not drawn"


def test_counts_line_reads_exits_entries_and_their_total():
    assert counts_text(entry=30, exit_=12) == "Ra 12   Vào 30   Tổng 42"


def test_counts_are_one_short_line_at_the_bottom_that_hides_little_of_the_frame():
    # Một dòng chữ viền, không nền: chỉ ở dải đáy, ngắn hơn nửa bề ngang; không FPS hay tên phiên
    img = draw(blank(), sv.Detections.empty(), counter(), (999, 999))
    assert has_color(img, WHITE, 0, H - 40, W // 2, H)
    assert not has_color(img, WHITE, 0, 0, W, H - 40), "text above the bottom strip"
    assert not has_color(img, WHITE, W // 2, 0, W, H), "line wider than half the frame"


def test_text_grows_with_the_frame_so_it_covers_the_same_share():
    assert font_px(1080) == 28
    assert font_px(2160) == 56
    assert font_px(240) == 14     # still readable on a small preview


def test_vietnamese_accents_are_drawn_not_a_missing_glyph_box():
    assert not np.array_equal(text_patch("Tổng", 28), text_patch("Tong", 28)), "the ổ is not drawn"
    # U+10FFFD is in no font: a font without Vietnamese would draw ổ as this same missing-glyph box
    assert not np.array_equal(text_patch("ổ", 28), text_patch("\U0010FFFD", 28)), "ổ falls back to the missing-glyph box"


def test_the_ring_is_drawn_only_when_asked_for_calibration_and_tools():
    ring = counter()
    assert_ring(draw(blank(), sv.Detections.empty(), ring, (0, 0), show_rings=True), ring)


def test_both_rings_of_a_two_hole_camera_are_drawn_when_asked():
    two = MultiRingCounter([(CONFIG["tracking"]["ring"], True), (SECOND_HOLE, False)], W, H)
    assert_ring(draw(blank(), sv.Detections.empty(), two, (0, 0), show_rings=True), two)


def test_config_hides_the_ring_from_viewers_by_default():
    assert CONFIG["overlay"]["show_rings"] is False


def test_frame_without_birds_still_shows_the_counts_and_no_ring():
    ring = counter()
    img = draw(blank(), sv.Detections.empty(), ring, (0, 0))
    assert_no_ring(img, ring)
    assert has_color(img, WHITE, 10, H - 40, 600, H - 5)
    assert not has_color(img, GREEN, 0, 0, W, H), "no bird, so no box"


def test_bird_at_the_top_edge_keeps_its_id_inside_the_frame():
    box = (300, 2, 318, 20)
    assert label_origin(box, (H, W, 3)) == (300, 20 + LABEL_HEIGHT + 2)   # below the box
    assert label_origin((300, 100, 318, 118), (H, W, 3)) == (300, 96)     # above when there is room
    img = draw(blank(), tracks([box], [12]), counter(), (0, 0))
    assert_box_and_label(img, box)


def test_label_stays_inside_a_frame_edge():
    assert label_origin((-5, 200, 10, 215), (H, W, 3))[0] == 0
    assert label_origin((620, H - 15, 639, H - 1), (H, W, 3))[1] <= H - 1


def test_label_of_a_bird_at_the_right_edge_is_not_cut():
    # "#1234" is wider than the 8 px between the box and the right edge: it moves left, whole
    assert label_origin((632, 100, 639, 118), (H, W, 3), text_width=40)[0] == W - 1 - 40
    img = draw(blank(), tracks([(632, 100, 639, 118)], [1234]), counter(), (0, 0))
    assert has_color(img, GREEN, W - 45, 80, W - 9, 97), "the #id label of a bird at the right edge is cut"


class FakeEngine:
    """Stands in for the ONNX model: one detection per bird per frame, moving a few px each frame."""

    def __init__(self, paths):
        self.paths = paths
        self.frame = 0

    def infer_tiles(self, frame, tiles, max_overlap):
        dets = []
        for path in self.paths:
            if self.frame < len(path):
                x, y = path[self.frame]
                dets.append(Detection(class_id=14, class_name="swiftlet", confidence=0.9, bbox=(x, y, x + 16, y + 16)))
        self.frame += 1
        return dets, 25.0


def test_every_published_frame_has_a_box_with_id_per_tracked_bird_and_no_ring():
    bird_a = [(60 + 6 * i, 250 - 3 * i) for i in range(20)]
    bird_b = [(500 - 5 * i, 60 + 4 * i) for i in range(5, 20)]   # appears later
    pipeline = FramePipeline(CONFIG, FakeEngine([bird_a, bird_b]), W, H)
    ring = counter()
    frames_with_birds = 0
    ids = set()
    for _ in range(20):
        frame = blank()
        tracked, _, _ = pipeline.track(frame)
        img = draw(frame.copy(), tracked, ring, (0, 0))
        assert_no_ring(img, ring)
        for box, tid in zip(tracked.xyxy, tracked.tracker_id if tracked.tracker_id is not None else []):
            assert_box_and_label(img, box)
            ids.add(int(tid))
        frames_with_birds += len(tracked) > 0
    assert frames_with_birds >= 18, "the tracker should follow the birds on almost every frame"
    assert len(ids) == 2, f"two birds, two ids: {ids}"

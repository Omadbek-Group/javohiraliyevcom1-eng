"""Plane RANSAC, room polygon extraction, coverage flags and scaling on synthetic box rooms."""

import numpy as np
import pytest

from app.scan.errors import INSUFFICIENT_GEOMETRY, SCALE_REFERENCE_UNAVAILABLE, PipelineError
from app.scan.planes import extract_planes, fit_plane, ransac_plane
from app.scan.result import scale_geometry
from app.scan.room import analyze_room
from tests.test_scan_synthetic import box_room

UNITS = 0.37  # synthetic model units per meter


def _analyze(**kw: object) -> dict:
    rec = box_room(units_per_meter=UNITS, **kw)  # type: ignore[arg-type]
    return analyze_room(rec.points, rec.camera_centers, rec.camera_down)


def test_fit_plane_recovers_exact_plane() -> None:
    pts = np.array([[0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], dtype=float)
    normal, offset = fit_plane(pts)
    assert abs(abs(normal[2]) - 1) < 1e-9
    assert np.allclose(pts @ normal + offset, 0)


def test_ransac_plane_ignores_outliers() -> None:
    rng = np.random.default_rng(1)
    plane = np.c_[rng.random((800, 2)) * 4, rng.normal(scale=0.005, size=800) + 2.0]
    outliers = rng.random((200, 3)) * 4
    found = ransac_plane(np.vstack([plane, outliers]), 0.03, 300, np.random.default_rng(2))
    assert found is not None
    normal, offset, mask = found
    assert abs(normal[2]) > 0.999
    assert abs(-offset / normal[2] - 2.0) < 0.01
    assert mask[:800].mean() > 0.97 and mask[800:].mean() < 0.1


def test_ransac_returns_none_for_too_few_points() -> None:
    assert ransac_plane(np.zeros((2, 3)), 0.1, 10, np.random.default_rng(0)) is None


def test_extract_planes_finds_all_six_box_faces() -> None:
    rec = box_room(units_per_meter=1.0, noise_m=0.005)
    planes = extract_planes(rec.points, 0.05, 300, 10, np.random.default_rng(7))
    assert len(planes) == 6
    assert sum(len(p.inliers) for p in planes) > 0.95 * len(rec.points)


def test_box_room_polygon_height_and_confidence() -> None:
    g = _analyze()
    poly = np.array(g["polygon"]) / UNITS
    size = np.sort(poly.max(axis=0) - poly.min(axis=0))
    assert len(poly) == 4
    assert size == pytest.approx([4.0, 5.0], rel=0.03)
    assert g["height"] / UNITS == pytest.approx(2.7, rel=0.03)
    assert g["planes"] == {"total": 6, "walls": 4, "floor": True, "ceiling": True}
    assert all(e["wall"] is not None and e["confidence"] > 0.8 for e in g["edges"])


def test_unobserved_wall_is_flagged_unknown_not_scanned() -> None:
    g = _analyze(missing_wall="x1")
    unknown = [e for e in g["edges"] if e["wall"] is None]
    assert len(unknown) == 1
    assert unknown[0]["confidence"] == 0.0 and unknown[0]["gaps"] == [[0.0, 1.0]]
    assert unknown[0]["length"] / UNITS == pytest.approx(4.0, rel=0.05)
    poly = np.array(g["polygon"]) / UNITS
    assert np.sort(poly.max(axis=0) - poly.min(axis=0)) == pytest.approx([4.0, 5.0], rel=0.05)


def test_too_few_points_fail_with_code() -> None:
    with pytest.raises(PipelineError) as e:
        analyze_room(np.zeros((50, 3)))
    assert e.value.code == INSUFFICIENT_GEOMETRY


@pytest.mark.parametrize(("kind", "meters"), [("ceiling_height", 2.7), ("room_length", 5.0), ("room_width", 4.0)])
def test_scaling_with_each_reference_kind(kind: str, meters: float) -> None:
    result, points = scale_geometry(_analyze(), {"kind": kind, "meters": meters}, "known_length")
    dims = result["dimensions"]
    assert dims["length"] == pytest.approx(5.0, rel=0.04)
    assert dims["width"] == pytest.approx(4.0, rel=0.04)
    assert dims["height"] == pytest.approx(2.7, rel=0.04)
    assert result["area"] == pytest.approx(20.0, rel=0.06)
    assert result["openings"] == [] and result["openingsDetected"] is True
    assert result["edgeConfidence"] == [w["confidence"] for w in result["walls"]] and result["scaleMethod"] == "known_length"
    assert result["unknownRegions"] == [] and result["warnings"] == []
    xs = [p["x"] for p in result["polygon"]]
    assert abs(max(xs) + min(xs)) < 1e-6  # centred on the origin
    assert len(points) > 100 and all(len(p) == 3 for p in points)


def test_unknown_wall_becomes_unknown_region_strip() -> None:
    result, _ = scale_geometry(_analyze(missing_wall="y0"), {"kind": "ceiling_height", "meters": 2.7}, "ar")
    regions = result["unknownRegions"]
    assert [r["reason"] for r in regions] == ["not_observed"]
    assert len(regions[0]["polygon"]) == 4
    assert sum(not w["observed"] for w in result["walls"]) == 1
    assert result["scale"]["method"] == "ar"
    assert result["confidence"] < 0.9


def test_ceiling_reference_needs_a_detected_ceiling() -> None:
    g = {**_analyze(), "height": None}
    with pytest.raises(PipelineError) as e:
        scale_geometry(g, {"kind": "ceiling_height", "meters": 2.7}, "known_length")
    assert e.value.code == SCALE_REFERENCE_UNAVAILABLE


def test_implausible_scale_is_warned() -> None:
    result, _ = scale_geometry(_analyze(), {"kind": "ceiling_height", "meters": 27.0}, "known_length")
    assert set(result["warnings"]) == {"height_out_of_range", "size_out_of_range"}


def test_surface_colors_come_from_the_points() -> None:
    rec = box_room(units_per_meter=1.0, noise_m=0.005)
    colors = analyze_room(rec.points, rec.camera_centers, rec.camera_down, colors=rec.colors)["colors"]
    assert colors == {"wall": "#c8aa96", "floor": "#785028", "ceiling": "#f0f0eb"}


def test_no_colors_without_point_colors() -> None:
    rec = box_room(units_per_meter=1.0, noise_m=0.005)
    assert analyze_room(rec.points, rec.camera_centers, rec.camera_down)["colors"] is None


def test_open_door_and_window_are_detected_from_what_is_seen_behind_them() -> None:
    room = box_room(holes={"y0": [(1.5, 0.9, -1.0, 2.1)], "x1": [(2.0, 1.2, 0.9, 2.1)]})
    g = analyze_room(room.points, room.camera_centers, room.camera_down, colors=room.colors)
    result, _ = scale_geometry(g, {"kind": "ceiling_height", "meters": 2.7}, "known_length")
    found = sorted(result["openings"], key=lambda o: o["kind"])
    assert [o["kind"] for o in found] == ["door", "window"]
    door, window = found
    walls = result["walls"]
    assert walls[door["edgeIndex"]]["length"] == pytest.approx(5.0, rel=0.05)
    assert min(door["offset"], 5.0 - door["offset"]) == pytest.approx(1.5, abs=0.2)
    assert door["width"] == pytest.approx(0.9, abs=0.2) and door["height"] == pytest.approx(2.1, abs=0.2)
    assert door["sillHeight"] == 0.0
    assert walls[window["edgeIndex"]]["length"] == pytest.approx(4.0, rel=0.05)
    assert window["offset"] == pytest.approx(2.0, abs=0.2)
    assert window["width"] == pytest.approx(1.2, abs=0.2) and window["height"] == pytest.approx(1.2, abs=0.2)
    assert window["sillHeight"] == pytest.approx(0.9, abs=0.2)
    assert all(0.4 <= o["confidence"] <= 0.9 for o in found)


def test_hole_with_nothing_behind_it_is_not_an_opening() -> None:
    assert _analyze(holes={"y0": [(1.5, 0.9, -1.0, 2.1)]}, see_through=False)["openings"] == []
    assert _analyze()["openings"] == []

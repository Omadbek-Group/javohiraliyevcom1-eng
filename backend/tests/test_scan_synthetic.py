"""Deterministic synthetic inputs for the Smart Scan tests (seeded RNG, so assertions are stable):
a box room point cloud with noise, and a small panning video written with cv2.VideoWriter."""

from pathlib import Path

import cv2
import numpy as np

from app.scan.colmap import Reconstruction


def _rotation(seed: int) -> np.ndarray:
    q, _ = np.linalg.qr(np.random.default_rng(seed).normal(size=(3, 3)))
    return q if np.linalg.det(q) > 0 else -q


WALL_RGB = (200, 170, 150)
EYE_M = 1.5  # synthetic camera height
BEHIND_M = 1.5  # distance from a holed wall to the surface seen through it

# hole = (center along the wall from its origin, width, bottom, top), meters
Hole = tuple[float, float, float, float]
SURFACE_RGB = {"floor": (120, 80, 40), "ceiling": (240, 240, 235)}


def box_room(
    length: float = 5.0,
    width: float = 4.0,
    height: float = 2.7,
    *,
    units_per_meter: float = 0.37,
    noise_m: float = 0.01,
    missing_wall: str | None = None,
    per_m2: int = 220,
    seed: int = 3,
    holes: dict[str, list[Hole]] | None = None,
    see_through: bool = True,
) -> Reconstruction:
    """Points on floor, ceiling and the four walls of a length × width × height room, expressed in an
    arbitrary rotated + scaled frame (like a COLMAP model). Walls: 'x0', 'x1', 'y0', 'y1'."""
    rng = np.random.default_rng(seed)

    def patch(origin: tuple[float, float, float], u: tuple[float, float, float], v: tuple[float, float, float]) -> np.ndarray:
        u_arr, v_arr = np.array(u), np.array(v)
        n = int(per_m2 * np.linalg.norm(u_arr) * np.linalg.norm(v_arr))
        s, t = rng.random((n, 1)), rng.random((n, 1))
        return np.array(origin) + s * u_arr + t * v_arr

    surfaces = {
        "floor": patch((0, 0, 0), (length, 0, 0), (0, width, 0)),
        "ceiling": patch((0, 0, height), (length, 0, 0), (0, width, 0)),
        "x0": patch((0, 0, 0), (0, width, 0), (0, 0, height)),
        "x1": patch((length, 0, 0), (0, width, 0), (0, 0, height)),
        "y0": patch((0, 0, 0), (length, 0, 0), (0, 0, height)),
        "y1": patch((0, width, 0), (length, 0, 0), (0, 0, height)),
    }
    frames = {  # wall: (origin, along, outward normal) in plan
        "x0": ((0, 0), (0, 1), (-1, 0)), "x1": ((length, 0), (0, 1), (1, 0)),
        "y0": ((0, 0), (1, 0), (0, -1)), "y1": ((0, width), (1, 0), (0, 1)),
    }
    eye = np.array([length / 2, width / 2, EYE_M])
    for wall, cut in (holes or {}).items():
        o, u, n = (np.array(v, dtype=float) for v in frames[wall])
        span = 2 * max(length, width)

        def inside(along: np.ndarray, z: np.ndarray) -> np.ndarray:
            return np.any([(abs(along - c) < w / 2) & (z > lo) & (z < hi) for c, w, lo, hi in cut], axis=0)

        pts = surfaces[wall]
        surfaces[wall] = pts[~inside((pts[:, :2] - o) @ u, pts[:, 2])]
        # far surface behind the wall; keep what the eye sees through the holes
        a, z = rng.random(int(per_m2 * 4 * span * height)) * 2 * span - span / 2, rng.random(int(per_m2 * 4 * span * height)) * 3 * height - height
        far = np.column_stack([o + np.outer(a, u) + BEHIND_M * n, z])
        ed = (eye[:2] - o) @ n
        s = -ed / (BEHIND_M - ed)
        hit = eye + (far - eye) * s
        if see_through:
            surfaces[f"behind_{wall}"] = far[inside((hit[:, :2] - o) @ u, hit[:, 2])]
    kept = [k for k in surfaces if k != missing_wall]
    pts = np.concatenate([surfaces[k] for k in kept])
    pts = pts + rng.normal(scale=noise_m, size=pts.shape)
    rgb = np.concatenate([np.tile(SURFACE_RGB.get(k, WALL_RGB), (len(surfaces[k]), 1)) for k in kept]).astype(np.uint8)
    ang = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    cams = np.stack([length / 2 + 1.2 * np.cos(ang), width / 2 + 1.0 * np.sin(ang), np.full_like(ang, 1.5)], axis=1)
    down = np.tile([0.0, 0.0, -1.0], (len(cams), 1))
    rot = _rotation(seed)
    shift = np.array([3.0, -2.0, 1.0])
    to_model = lambda p: (p @ rot.T) * units_per_meter + shift  # noqa: E731
    return Reconstruction(points=to_model(pts), camera_centers=to_model(cams), camera_down=down @ rot.T, registered=len(cams), dense=False, colors=rgb)


def write_pan_video(path: Path, *, seconds: float = 9.0, fps: int = 10, size: tuple[int, int] = (640, 480), static_frames: int = 0, blurred: tuple[int, ...] = ()) -> int:
    """Pans across a textured canvas (MJPG/AVI). The first `static_frames` frames do not move;
    frames listed in `blurred` are heavily blurred. Returns the frame count."""
    w, h = size
    rng = np.random.default_rng(11)
    total = int(seconds * fps)
    step = 6
    small = rng.integers(0, 256, size=(h // 4, (w + total * step) // 4), dtype=np.uint8)
    canvas = cv2.resize(small, (small.shape[1] * 4, small.shape[0] * 4), interpolation=cv2.INTER_NEAREST)
    canvas = cv2.cvtColor(canvas, cv2.COLOR_GRAY2BGR)
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), fps, (w, h))
    assert writer.isOpened(), "MJPG writer unavailable"
    try:
        for i in range(total):
            x = max(0, i - static_frames) * step
            frame = np.ascontiguousarray(canvas[:h, x : x + w])
            if i in blurred:
                frame = cv2.GaussianBlur(frame, (0, 0), 9)
            writer.write(frame)
    finally:
        writer.release()
    return total


def test_box_room_is_deterministic() -> None:
    a, b = box_room(), box_room()
    assert np.array_equal(a.points, b.points)
    assert len(box_room(missing_wall="x1").points) < len(a.points)

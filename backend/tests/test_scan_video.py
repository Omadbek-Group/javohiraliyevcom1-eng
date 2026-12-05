"""Video probing, validation and keyframe selection on a synthetic video written with cv2.VideoWriter."""

from pathlib import Path

import cv2
import pytest

from app.scan.errors import TOO_FEW_SHARP_FRAMES, VIDEO_RESOLUTION_TOO_LOW, VIDEO_TOO_LONG, VIDEO_TOO_SHORT, VIDEO_UNREADABLE, JobCancelled, PipelineError
from app.scan.video import BLUR_FLOOR, analyze_frames, probe_video, select_keyframes, sharpness, validate_info
from tests.test_scan_synthetic import write_pan_video

never = lambda: False  # noqa: E731
ignore = lambda _p: None  # noqa: E731


@pytest.fixture(scope="module")
def pan_video(tmp_path_factory: pytest.TempPathFactory) -> tuple[Path, int, tuple[int, ...]]:
    path = tmp_path_factory.mktemp("video") / "pan.avi"
    blurred = (40, 41, 42, 43, 44, 45)
    total = write_pan_video(path, static_frames=20, blurred=blurred)
    return path, total, blurred


def test_probe_reads_real_metadata(pan_video: tuple[Path, int, tuple[int, ...]]) -> None:
    path, total, _ = pan_video
    progress: list[float] = []
    info = probe_video(path, progress.append, never)
    assert (info.width, info.height, info.frames) == (640, 480, total)
    assert info.fps == pytest.approx(10, abs=0.01)
    assert info.duration == pytest.approx(total / 10, abs=0.2)
    assert progress[-1] == 1.0 and progress == sorted(progress)


def test_validate_info_limits(pan_video: tuple[Path, int, tuple[int, ...]]) -> None:
    info = probe_video(pan_video[0], ignore, never)
    validate_info(info, 2, 300, 480)
    for args, code in (((20, 300, 480), VIDEO_TOO_SHORT), ((1, 5, 480), VIDEO_TOO_LONG), ((1, 300, 720), VIDEO_RESOLUTION_TOO_LOW)):
        with pytest.raises(PipelineError) as e:
            validate_info(info, *args)
        assert e.value.code == code


def test_unreadable_file_is_rejected(tmp_path: Path) -> None:
    bad = tmp_path / "bad.mp4"
    bad.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"garbage" * 100)
    with pytest.raises(PipelineError) as e:
        probe_video(bad, ignore, never)
    assert e.value.code == VIDEO_UNREADABLE


def test_keyframes_skip_blur_and_static_segments(pan_video: tuple[Path, int, tuple[int, ...]], tmp_path: Path) -> None:
    path, total, blurred = pan_video
    frames = select_keyframes(path, tmp_path, max_frames=150, max_side=480, total_frames=total, progress=ignore, cancelled=never)
    indices = [int(f["index"]) for f in frames]
    assert indices == sorted(set(indices))
    assert not set(indices) & set(blurred)
    assert sum(1 for i in indices if i < 20) == 1  # camera did not move: one keyframe for the static start
    assert len(frames) >= 8
    assert all(f["sharpness"] >= BLUR_FLOOR for f in frames)
    for f in frames:
        img = cv2.imread(str(tmp_path / str(f["file"])))
        assert img is not None and max(img.shape[:2]) <= 480


def test_keyframes_respect_max_frames(pan_video: tuple[Path, int, tuple[int, ...]], tmp_path: Path) -> None:
    path, total, _ = pan_video
    frames = select_keyframes(path, tmp_path, max_frames=10, max_side=320, total_frames=total, progress=ignore, cancelled=never)
    assert len(frames) == 10
    assert len(list(tmp_path.glob("*.jpg"))) == 10


def test_blurred_video_has_too_few_sharp_frames(tmp_path: Path) -> None:
    path = tmp_path / "blur.avi"
    total = write_pan_video(path, seconds=4, blurred=tuple(range(40)))
    with pytest.raises(PipelineError) as e:
        select_keyframes(path, tmp_path / "f", max_frames=50, max_side=480, total_frames=total, progress=ignore, cancelled=never)
    assert e.value.code == TOO_FEW_SHARP_FRAMES


def test_sharpness_drops_with_blur(pan_video: tuple[Path, int, tuple[int, ...]]) -> None:
    cap = cv2.VideoCapture(str(pan_video[0]))
    ok, frame = cap.read()
    cap.release()
    assert ok
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    assert sharpness(gray) > 10 * sharpness(cv2.GaussianBlur(gray, (0, 0), 9))


def test_analyze_counts_textured_frames(pan_video: tuple[Path, int, tuple[int, ...]], tmp_path: Path) -> None:
    path, total, _ = pan_video
    frames = select_keyframes(path, tmp_path, max_frames=20, max_side=640, total_frames=total, progress=ignore, cancelled=never)
    stats = analyze_frames(tmp_path, frames, ignore, never)
    assert stats["keyframes"] == len(frames) and stats["texturedFrames"] >= 8


def test_cancel_stops_probe(pan_video: tuple[Path, int, tuple[int, ...]]) -> None:
    with pytest.raises(JobCancelled):
        probe_video(pan_video[0], ignore, lambda: True)

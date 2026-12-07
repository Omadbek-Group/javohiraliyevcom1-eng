"""Remote COLMAP client against a fake worker (httpx.MockTransport): job post, polling, result, errors."""

import io
from pathlib import Path

import httpx
import numpy as np
import pytest

from app.scan import remote
from app.scan.errors import PipelineError


def _npz() -> bytes:
    buf = io.BytesIO()
    np.savez_compressed(buf, points=np.ones((5, 3)), camera_centers=np.zeros((2, 3)), camera_down=np.zeros((2, 3)),
                        colors=np.full((5, 3), 7, np.uint8), registered=np.array(2))
    return buf.getvalue()


def _frames(tmp_path: Path) -> Path:
    d = tmp_path / "frames"
    d.mkdir()
    for i in range(3):
        (d / f"frame_{i:05d}.jpg").write_bytes(b"jpg")
    return d


def _client(answers: list[httpx.Response], seen: list[httpx.Request]) -> httpx.Client:
    def handle(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        if req.method == "POST":
            return httpx.Response(200, json={"id": "fc-1"})
        return answers.pop(0)

    return httpx.Client(transport=httpx.MockTransport(handle))


def _run(tmp_path: Path, answers: list[httpx.Response], seen: list[httpx.Request], **kw):
    steps: list[float] = []
    rec = remote.reconstruct(_frames(tmp_path), "https://w.example/", "k", max_features=4096, timeout_s=60,
                             progress=steps.append, cancelled=kw.get("cancelled", lambda: False),
                             client=_client(answers, seen), sleep=lambda _s: None)
    return rec, steps


def test_polls_until_the_model_arrives(tmp_path: Path) -> None:
    seen: list[httpx.Request] = []
    rec, steps = _run(tmp_path, [httpx.Response(200, json={"done": False}),
                                 httpx.Response(200, content=_npz(), headers={"content-type": "application/octet-stream"})], seen)
    assert rec.registered == 2 and rec.points.shape == (5, 3) and rec.colors is not None
    assert seen[0].headers["x-scan-key"] == "k" and seen[0].url.params["max_features"] == "4096"
    assert seen[1].url.path == "/jobs/fc-1"
    assert steps and all(0 < s < 1 for s in steps)


def test_worker_error_code_is_passed_on(tmp_path: Path) -> None:
    with pytest.raises(PipelineError) as e:
        _run(tmp_path, [httpx.Response(422, json={"done": True, "error": "INSUFFICIENT_GEOMETRY"})], [])
    assert e.value.code == "INSUFFICIENT_GEOMETRY"


def test_cancel_stops_polling(tmp_path: Path) -> None:
    with pytest.raises(PipelineError):
        _run(tmp_path, [], [], cancelled=lambda: True)

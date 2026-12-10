"""/api/scan: job creation limits, chunked/resumable upload, traversal protection, full lifecycle
(reconstruction mocked with a synthetic box room), missing engine, cancel, re-scale and delete."""

import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.routers import scan as scan_router
from app.scan import pipeline
from app.scan.settings import get_scan_settings
from tests.test_scan_synthetic import box_room, write_pan_video

REF = {"kind": "ceiling_height", "meters": 2.7}
MB = 1024 * 1024


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setattr(get_settings(), "usta_storage_dir", str(tmp_path / "storage"))
    s = get_scan_settings()
    monkeypatch.setattr(s, "scan_min_duration_s", 2.0)
    monkeypatch.setattr(s, "scan_chunk_mb", 1)
    monkeypatch.setattr(s, "scan_max_video_mb", 50)
    monkeypatch.setattr(s, "colmap_path", str(tmp_path / "missing" / "colmap.exe"))
    scan_router.create_limiter.reset()  # each test is a fresh user
    yield TestClient(app)


@pytest.fixture(scope="module")
def video_bytes(tmp_path_factory: pytest.TempPathFactory) -> bytes:
    path = tmp_path_factory.mktemp("v") / "room.avi"
    write_pan_video(path, seconds=6)
    return path.read_bytes()


def create(client: TestClient, size: int, name: str = "xona.avi", **kw: Any) -> Any:
    return client.post("/api/scan/jobs", json={"fileName": name, "size": size, "mimeType": "video/x-msvideo", "reference": REF, **kw})


def upload_all(client: TestClient, job_id: str, data: bytes) -> dict[str, Any]:
    step, offset, job = MB, 0, {}
    while offset < len(data):
        r = client.post(f"/api/scan/jobs/{job_id}/chunks", data={"offset": str(offset)}, files={"chunk": ("c", data[offset : offset + step])})
        assert r.status_code == 200, r.text
        job = r.json()
        offset = job["received"]
    return job


def wait_terminal(client: TestClient, job_id: str, timeout: float = 90) -> dict[str, Any]:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        job = client.get(f"/api/scan/jobs/{job_id}").json()
        if job["state"] in ("done", "failed", "cancelled"):
            return job
        time.sleep(0.2)
    raise AssertionError("job did not finish")


def test_capabilities_report_missing_engine(client: TestClient) -> None:
    body = client.get("/api/scan/capabilities").json()
    assert body["engine"] == {"available": False, "name": "colmap", "reason": "path_not_found", "gpu": False, "dense": False}
    assert body["limits"]["chunkBytes"] == MB and body["limits"]["maxVideoBytes"] == 50 * MB
    assert body["stages"][3] == "reconstruct" and body["openingsDetection"] is True


@pytest.mark.parametrize(
    ("payload", "status", "code"),
    [
        ({"fileName": "a.exe", "size": 10}, 415, "UNSUPPORTED_FILE_TYPE"),
        ({"fileName": "a.mp4", "size": 10, "mimeType": "text/html"}, 415, "UNSUPPORTED_FILE_TYPE"),
        ({"fileName": "a.mp4", "size": 51 * MB}, 413, "VIDEO_TOO_LARGE"),
    ],
)
def test_create_rejects_bad_files(client: TestClient, payload: dict[str, Any], status: int, code: str) -> None:
    r = client.post("/api/scan/jobs", json={**payload, "reference": REF})
    assert r.status_code == status and r.json()["detail"]["code"] == code


@pytest.mark.parametrize("ref", [{"kind": "ceiling_height", "meters": -2}, {"kind": "ceiling_height", "meters": 0}, {"kind": "wall", "meters": 3}, {"kind": "room_length", "meters": 500}])
def test_create_validates_reference(client: TestClient, ref: dict[str, Any]) -> None:
    r = client.post("/api/scan/jobs", json={"fileName": "a.mp4", "size": 10, "reference": ref})
    assert r.status_code == 422


def test_file_name_never_becomes_a_path(client: TestClient, tmp_path: Path) -> None:
    job = create(client, 10, name="..\\..\\evil/../../x.avi").json()
    assert job["fileName"] == "x.avi" and len(job["id"]) == 32
    created = [p.name for p in (tmp_path / "storage" / "scan").iterdir()]
    assert created == [job["id"]]


@pytest.mark.parametrize("bad_id", ["..", "..%2F..%2Fsecret", "a.b", "x" * 65])
def test_traversal_ids_are_not_found(client: TestClient, bad_id: str) -> None:
    for method, url in (("get", f"/api/scan/jobs/{bad_id}"), ("delete", f"/api/scan/jobs/{bad_id}"), ("get", f"/api/scan/jobs/{bad_id}/result")):
        r = client.request(method, url)
        assert r.status_code == 404, (url, r.status_code)


def test_chunk_offsets_resume_and_limits(client: TestClient) -> None:
    data = b"\x1a\x45\xdf\xa3" + b"\x00" * (2 * MB)  # room for a full 1 MB chunk after the resume point
    job_id = create(client, len(data), name="a.webm").json()["id"]
    url = f"/api/scan/jobs/{job_id}/chunks"
    too_big = client.post(url, data={"offset": "0"}, files={"chunk": ("c", data[: MB + 1])})
    assert too_big.status_code == 413 and too_big.json()["detail"]["code"] == "CHUNK_TOO_LARGE"
    assert client.post(url, data={"offset": "0"}, files={"chunk": ("c", data[:1000])}).json()["received"] == 1000
    stale = client.post(url, data={"offset": "0"}, files={"chunk": ("c", data[:1000])})
    assert stale.status_code == 409 and stale.json()["detail"] == {"code": "OFFSET_MISMATCH", "message": stale.json()["detail"]["message"], "received": 1000}
    # resume from what the server reports
    received = client.get(f"/api/scan/jobs/{job_id}").json()["received"]
    assert client.post(url, data={"offset": str(received)}, files={"chunk": ("c", data[received : received + MB])}).json()["received"] == received + MB


def test_non_video_content_is_rejected_after_upload(client: TestClient) -> None:
    data = b"<html>not a video</html>" * 10
    job_id = create(client, len(data)).json()["id"]
    r = client.post(f"/api/scan/jobs/{job_id}/chunks", data={"offset": "0"}, files={"chunk": ("c", data)})
    assert r.status_code == 415 and r.json()["detail"]["code"] == "UNSUPPORTED_CONTAINER"
    assert client.get(f"/api/scan/jobs/{job_id}").json()["state"] == "failed"


def test_missing_engine_fails_at_reconstruct(client: TestClient, video_bytes: bytes) -> None:
    job_id = create(client, len(video_bytes)).json()["id"]
    assert upload_all(client, job_id, video_bytes)["state"] in ("queued", "processing")
    job = wait_terminal(client, job_id)
    assert job["state"] == "failed"
    assert job["error"] == {"code": "RECONSTRUCTION_ENGINE_MISSING", "stage": "reconstruct"}
    status = {s["key"]: s["status"] for s in job["stages"]}
    assert status == {"validate": "done", "extract_frames": "done", "analyze": "done", "reconstruct": "failed", "detect_planes": "pending", "build_model": "pending", "scale": "pending"}
    assert "errorDetail" not in job and "video" not in job
    assert client.get(f"/api/scan/jobs/{job_id}/result").status_code == 409


def test_full_lifecycle_with_mocked_reconstruction(client: TestClient, video_bytes: bytes, monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    def fake_reconstruct(frames_dir: Path, _work: Path, progress: Any, _cancelled: Any) -> Any:
        assert len(list(frames_dir.glob("*.jpg"))) >= 8  # real keyframes reached this stage
        progress(1.0)
        return box_room()

    monkeypatch.setattr(pipeline, "reconstruct", fake_reconstruct)
    job_id = create(client, len(video_bytes)).json()["id"]
    upload_all(client, job_id, video_bytes)
    job = wait_terminal(client, job_id)
    assert job["state"] == "done", job
    assert all(s["status"] == "done" and s["progress"] == 1.0 for s in job["stages"])
    assert job["stats"]["video"]["width"] == 640 and job["stats"]["keyframes"] >= 8

    result = client.get(f"/api/scan/jobs/{job_id}/result").json()
    assert result["jobId"] == job_id
    assert result["dimensions"]["length"] == pytest.approx(5.0, rel=0.04)
    assert result["dimensions"]["height"] == pytest.approx(2.7, rel=0.01)
    assert len(client.get(f"/api/scan/jobs/{job_id}/points").json()["points"]) > 100
    job_dir = tmp_path / "storage" / "scan" / job_id
    assert not list(job_dir.glob("video.*")) and not (job_dir / "frames").exists()  # privacy cleanup

    rescaled = client.post(f"/api/scan/jobs/{job_id}/scale", json={"kind": "room_length", "meters": 10.0, "method": "ar"}).json()
    assert rescaled["dimensions"]["length"] == pytest.approx(10.0, rel=1e-6)
    assert rescaled["scale"]["method"] == "ar"
    assert client.get(f"/api/scan/jobs/{job_id}").json()["reference"]["meters"] == 10.0

    assert client.delete(f"/api/scan/jobs/{job_id}").status_code == 204
    assert not job_dir.exists()
    assert client.get(f"/api/scan/jobs/{job_id}").status_code == 404


def test_cancel_during_upload_and_delete_partial(client: TestClient) -> None:
    job_id = create(client, 5000).json()["id"]
    client.post(f"/api/scan/jobs/{job_id}/chunks", data={"offset": "0"}, files={"chunk": ("c", b"\x1a\x45\xdf\xa3" + b"0" * 996)})
    assert client.post(f"/api/scan/jobs/{job_id}/cancel").json()["state"] == "cancelled"
    closed = client.post(f"/api/scan/jobs/{job_id}/chunks", data={"offset": "1000"}, files={"chunk": ("c", b"0" * 10)})
    assert closed.status_code == 409 and closed.json()["detail"]["code"] == "UPLOAD_CLOSED"
    assert client.delete(f"/api/scan/jobs/{job_id}").status_code == 204


def test_rescale_without_geometry_is_conflict(client: TestClient) -> None:
    job_id = create(client, 100).json()["id"]
    client.post(f"/api/scan/jobs/{job_id}/cancel")
    r = client.post(f"/api/scan/jobs/{job_id}/scale", json=REF)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "NO_GEOMETRY"

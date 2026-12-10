"""Client IP behind a reverse proxy (HF Space): limits must be per user, not per proxy, and not spoofable."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.clientip import client_ip
from app.config import get_settings
from app.main import app
from app.routers import scan as scan_router
from app.scan.settings import get_scan_settings

REF = {"kind": "ceiling_height", "meters": 2.7}


def _req(xff: str | None, peer: str = "10.0.0.1") -> Request:
    headers = [(b"x-forwarded-for", xff.encode())] if xff is not None else []
    return Request({"type": "http", "headers": headers, "client": (peer, 1234)})


def test_without_proxy_the_peer_address_is_used(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "usta_proxy_hops", 0)
    assert client_ip(_req("1.2.3.4")) == "10.0.0.1"  # header ignored: nobody vouches for it


def test_one_proxy_hop_takes_the_address_the_proxy_appended(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "usta_proxy_hops", 1)
    assert client_ip(_req("203.0.113.7")) == "203.0.113.7"
    # a client cannot spoof: its own value is left of the one the proxy appended
    assert client_ip(_req("6.6.6.6, 203.0.113.7")) == "203.0.113.7"


def test_missing_or_short_header_falls_back_to_peer(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "usta_proxy_hops", 2)
    assert client_ip(_req(None)) == "10.0.0.1"
    assert client_ip(_req("203.0.113.7")) == "10.0.0.1"
    assert client_ip(_req("198.51.100.2, 203.0.113.7")) == "198.51.100.2"


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setattr(get_settings(), "usta_storage_dir", str(tmp_path / "storage"))
    monkeypatch.setattr(get_settings(), "usta_proxy_hops", 1)
    monkeypatch.setattr(get_scan_settings(), "scan_max_active_jobs", 3)
    scan_router.create_limiter.reset()
    yield TestClient(app)
    scan_router.create_limiter.reset()


def _create(client: TestClient, ip: str) -> int:
    body = {"fileName": "xona.mp4", "size": 1000, "mimeType": "video/mp4", "reference": REF}
    return client.post("/api/scan/jobs", json=body, headers={"X-Forwarded-For": ip}).status_code


def test_scan_job_creation_is_rate_limited_per_client(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_scan_settings(), "scan_max_active_jobs", 100)
    allowed = scan_router.create_limiter.capacity
    codes = [_create(client, "203.0.113.7") for _ in range(allowed + 1)]
    assert codes[:allowed] == [201] * allowed
    assert codes[-1] == 429
    assert _create(client, "198.51.100.2") == 201  # another user is not affected


def test_scan_server_caps_unfinished_jobs(client: TestClient) -> None:
    codes = [_create(client, f"203.0.113.{i}") for i in range(4)]
    assert codes == [201, 201, 201, 503]

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_reports_integrations_without_secrets(monkeypatch):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    for name, info in body["integrations"].items():
        assert isinstance(info["configured"], bool), name
        assert set(info) <= {"configured", "detail"}


def test_cors_allows_capacitor_origin():
    res = client.options(
        "/api/health",
        headers={"Origin": "https://localhost", "Access-Control-Request-Method": "GET"},
    )
    assert res.headers.get("access-control-allow-origin") == "https://localhost"


def test_rejects_oversized_requests():
    res = client.post("/api/scan/status", headers={"Content-Length": str(10**12)}, content=b"")
    assert res.status_code == 413


def test_routers_mounted():
    for module in ("scan", "ai", "masters", "auth"):
        assert client.get(f"/api/{module}/status").status_code == 200

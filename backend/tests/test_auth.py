"""Accounts: scrypt hashing, token signing/tamper/expiry, register/login flows, login rate limit."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.masters import db as masters_db
from app.masters.ratelimit import FailureLimiter, login_limiter
from app.masters.security import create_token, hash_password, verify_password, verify_token

SECRET = "test-secret-" + "x" * 40


@pytest.fixture
def client(tmp_path, monkeypatch) -> Iterator[TestClient]:
    masters_db.set_data_dir(tmp_path)
    monkeypatch.setattr(get_settings(), "auth_secret", SECRET)
    login_limiter.reset()
    with TestClient(app) as c:
        yield c
    masters_db.set_data_dir(None)
    login_limiter.reset()


def register(client: TestClient, email: str = "ali@example.uz", password: str = "Secret123", name: str = "Ali") -> dict:
    res = client.post("/api/auth/register", json={"email": email, "password": password, "name": name})
    assert res.status_code == 201, res.text
    return res.json()


# --- hashing ----------------------------------------------------------------------------------------


def test_hash_is_salted_and_verifies():
    a = hash_password("correct horse")
    b = hash_password("correct horse")
    assert a != b  # random salt
    assert a.startswith("scrypt$")
    assert verify_password("correct horse", a)
    assert not verify_password("wrong horse", a)


def test_verify_rejects_malformed_hash():
    assert not verify_password("x", "not-a-hash")
    assert not verify_password("x", "bcrypt$1$2$3$aa$bb")


# --- tokens -----------------------------------------------------------------------------------------


def test_token_roundtrip_tamper_and_expiry(monkeypatch):
    monkeypatch.setattr(get_settings(), "auth_secret", SECRET)
    token = create_token("user1", ttl=60, now=1_000)
    assert verify_token(token, now=1_030) == "user1"
    assert verify_token(token, now=1_060) is None  # expired exactly at exp

    payload, sig = token.split(".")
    flipped = sig[:-1] + ("A" if sig[-1] != "A" else "B")
    assert verify_token(f"{payload}.{flipped}", now=1_030) is None
    forged_payload = create_token("admin", ttl=60, now=1_000).split(".")[0]
    assert verify_token(f"{forged_payload}.{sig}", now=1_030) is None
    assert verify_token("garbage", now=1_030) is None


def test_token_signed_with_other_secret_is_rejected(monkeypatch):
    monkeypatch.setattr(get_settings(), "auth_secret", SECRET)
    token = create_token("user1", ttl=60, now=1_000)
    monkeypatch.setattr(get_settings(), "auth_secret", "another-secret-" + "y" * 40)
    assert verify_token(token, now=1_010) is None


# --- endpoints --------------------------------------------------------------------------------------


def test_not_configured_returns_503(tmp_path, monkeypatch):
    masters_db.set_data_dir(tmp_path)
    monkeypatch.setattr(get_settings(), "auth_secret", "")
    with TestClient(app) as c:
        assert c.get("/api/auth/status").json() == {"configured": False}
        res = c.post("/api/auth/register", json={"email": "a@b.uz", "password": "Secret123", "name": "A"})
        assert res.status_code == 503
    masters_db.set_data_dir(None)


def test_register_login_me(client):
    session = register(client)
    assert session["user"]["email"] == "ali@example.uz"
    assert session["expires_at"] > 0
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {session['token']}"})
    assert me.status_code == 200 and me.json()["name"] == "Ali" and me.json()["master_id"] is None

    login = client.post("/api/auth/login", json={"email": " ALI@example.uz ", "password": "Secret123"})
    assert login.status_code == 200
    assert login.json()["user"]["id"] == session["user"]["id"]


def test_register_validation_and_duplicates(client):
    register(client)
    assert client.post("/api/auth/register", json={"email": "ali@example.uz", "password": "Secret123", "name": "B"}).status_code == 409
    assert client.post("/api/auth/register", json={"email": "not-an-email", "password": "Secret123", "name": "B"}).status_code == 422
    assert client.post("/api/auth/register", json={"email": "b@example.uz", "password": "short", "name": "B"}).status_code == 422
    assert client.post("/api/auth/register", json={"email": "b@example.uz", "password": "Secret123", "name": "   "}).status_code == 422


def test_password_is_not_stored_in_plain_text(client):
    register(client, password="PlainSecret9")
    with masters_db.connect() as db:
        stored = db.execute("SELECT password_hash FROM users").fetchone()["password_hash"]
    assert "PlainSecret9" not in stored and stored.startswith("scrypt$")


def test_me_rejects_missing_or_tampered_token(client):
    session = register(client)
    assert client.get("/api/auth/me").status_code == 401
    bad = session["token"][:-2] + "zz"
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {bad}"}).status_code == 401


def test_login_wrong_password_and_rate_limit(client):
    register(client)
    for _ in range(5):
        res = client.post("/api/auth/login", json={"email": "ali@example.uz", "password": "WrongPass1"})
        assert res.status_code == 401
    blocked = client.post("/api/auth/login", json={"email": "ali@example.uz", "password": "Secret123"})
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0


def test_unknown_email_is_401_not_404(client):
    res = client.post("/api/auth/login", json={"email": "nobody@example.uz", "password": "Secret123"})
    assert res.status_code == 401 and res.json()["detail"] == "invalid_credentials"


def test_failure_limiter_window():
    limiter = FailureLimiter(max_failures=2, window=10)
    limiter.record_failure("k", now=0)
    assert limiter.retry_after("k", now=1) == 0
    limiter.record_failure("k", now=1)
    assert limiter.retry_after("k", now=2) > 0
    assert limiter.retry_after("k", now=11.5) == 0  # both failures slid out of the window

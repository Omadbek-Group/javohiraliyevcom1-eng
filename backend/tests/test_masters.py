"""Masters center: profile CRUD, listing filters + pagination, photos, review rules, reports, SQL injection."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.masters import db as masters_db
from app.masters.ratelimit import login_limiter

SECRET = "test-secret-" + "x" * 40
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


@pytest.fixture
def client(tmp_path, monkeypatch) -> Iterator[TestClient]:
    masters_db.set_data_dir(tmp_path)
    monkeypatch.setattr(get_settings(), "auth_secret", SECRET)
    login_limiter.reset()
    with TestClient(app) as c:
        yield c
    masters_db.set_data_dir(None)


def account(client: TestClient, email: str, name: str = "User") -> dict[str, str]:
    res = client.post("/api/auth/register", json={"email": email, "password": "Secret123", "name": name})
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def profile(**overrides) -> dict:
    body = {
        "name": "Bobur Karimov",
        "kind": "individual",
        "profession": "tiler",
        "experience_years": 7,
        "region": "samarkand",
        "city": "Samarqand",
        "service_area": "Samarqand shahri va tumanlari",
        "bio": "Kafel va mozaika",
        "phone": "+998 90 123 45 67",
        "telegram": "@bobur_tiles",
    }
    return body | overrides


def make_master(client: TestClient, email: str, **overrides) -> tuple[dict[str, str], str]:
    headers = account(client, email)
    res = client.put("/api/masters/me", json=profile(**overrides), headers=headers)
    assert res.status_code == 200, res.text
    return headers, res.json()["id"]


def test_empty_server_lists_nothing(client):
    res = client.get("/api/masters")
    assert res.status_code == 200
    assert res.json() == {"items": [], "total": 0, "page": 1, "limit": 20}


def test_profile_requires_login(client):
    assert client.put("/api/masters/me", json=profile()).status_code == 401
    assert client.get("/api/masters/me", headers=account(client, "a@x.uz")).status_code == 404


def test_create_update_get_delete_profile(client):
    headers, master_id = make_master(client, "m@x.uz")
    detail = client.get(f"/api/masters/{master_id}").json()
    assert detail["name"] == "Bobur Karimov"
    assert detail["telegram"] == "bobur_tiles"  # stored without "@"
    assert detail["average_rating"] is None and detail["reviews_count"] == 0

    updated = client.put("/api/masters/me", json=profile(experience_years=9, kind="team"), headers=headers).json()
    assert updated["id"] == master_id and updated["experience_years"] == 9 and updated["kind"] == "team"
    assert client.get("/api/masters").json()["total"] == 1

    me = client.get("/api/auth/me", headers=headers).json()
    assert me["master_id"] == master_id

    assert client.delete("/api/masters/me", headers=headers).status_code == 204
    assert client.get(f"/api/masters/{master_id}").status_code == 404


@pytest.mark.parametrize(
    "field,value",
    [("profession", "astronaut"), ("region", "mars"), ("kind", "robot"), ("experience_years", -1), ("telegram", "a b"), ("phone", "abc"), ("name", " ")],
)
def test_profile_validation(client, field, value):
    headers = account(client, "v@x.uz")
    assert client.put("/api/masters/me", json=profile(**{field: value}), headers=headers).status_code == 422


def test_filters_sort_and_pagination(client):
    for i in range(5):
        make_master(client, f"t{i}@x.uz", name=f"Tiler {i}", experience_years=i)
    make_master(client, "e@x.uz", name="Elektrik", profession="electrician", region="tashkent_city", city="Toshkent")

    page1 = client.get("/api/masters", params={"profession": "tiler", "limit": 2, "page": 1, "sort": "experience"}).json()
    page3 = client.get("/api/masters", params={"profession": "tiler", "limit": 2, "page": 3, "sort": "experience"}).json()
    assert page1["total"] == 5 and [m["experience_years"] for m in page1["items"]] == [4, 3]
    assert [m["experience_years"] for m in page3["items"]] == [0]

    assert client.get("/api/masters", params={"region": "tashkent_city"}).json()["total"] == 1
    assert client.get("/api/masters", params={"city": "toshkent"}).json()["total"] == 1
    assert client.get("/api/masters", params={"q": "elektr"}).json()["total"] == 1
    assert client.get("/api/masters", params={"profession": "astronaut"}).status_code == 422
    assert client.get("/api/masters", params={"limit": 500}).status_code == 422
    assert client.get("/api/masters", params={"sort": "name; DROP TABLE masters"}).status_code == 422


def test_sql_injection_attempts_are_inert(client):
    make_master(client, "s@x.uz")
    for payload in ["' OR 1=1 --", "%' OR '1'='1", "x'); DROP TABLE masters; --", "%", "_"]:
        res = client.get("/api/masters", params={"q": payload})
        assert res.status_code == 200
        assert res.json()["total"] == 0, payload
    assert client.get("/api/masters", params={"city": "' OR 1=1 --"}).json()["total"] == 0
    assert client.get("/api/masters/' OR 1=1 --").status_code == 404
    assert client.get("/api/masters").json()["total"] == 1  # table intact


def test_review_rules_and_average(client):
    owner, master_id = make_master(client, "owner@x.uz")
    assert client.post(f"/api/masters/{master_id}/reviews", json={"rating": 5, "text": "Zo'r"}).status_code == 401
    assert client.post(f"/api/masters/{master_id}/reviews", json={"rating": 5, "text": "Men"}, headers=owner).status_code == 403

    r1, r2 = account(client, "r1@x.uz", "Aziz"), account(client, "r2@x.uz", "Dilnoza")
    assert client.post(f"/api/masters/{master_id}/reviews", json={"rating": 6, "text": "x"}, headers=r1).status_code == 422
    assert client.post(f"/api/masters/{master_id}/reviews", json={"rating": 0, "text": "x"}, headers=r1).status_code == 422
    assert client.post(f"/api/masters/{master_id}/reviews", json={"rating": 4, "text": "  "}, headers=r1).status_code == 422
    ok = client.post(f"/api/masters/{master_id}/reviews", json={"rating": 4, "text": "Yaxshi ish"}, headers=r1)
    assert ok.status_code == 201 and ok.json()["viewer_has_reviewed"] is True
    assert client.post(f"/api/masters/{master_id}/reviews", json={"rating": 1, "text": "Again"}, headers=r1).status_code == 409
    client.post(f"/api/masters/{master_id}/reviews", json={"rating": 5, "text": "A'lo"}, headers=r2)

    detail = client.get(f"/api/masters/{master_id}").json()
    assert detail["average_rating"] == 4.5 and detail["reviews_count"] == 2
    assert {r["author_name"] for r in detail["reviews"]} == {"Aziz", "Dilnoza"}
    assert client.get("/api/masters", params={"min_rating": 4.6}).json()["total"] == 0
    assert client.get("/api/masters", params={"min_rating": 4.5}).json()["total"] == 1


def test_reports_hide_after_threshold(client):
    owner, master_id = make_master(client, "o@x.uz")
    assert client.post(f"/api/masters/{master_id}/report", json={"reason": "Spam"}, headers=owner).status_code == 403
    for i in range(3):
        headers = account(client, f"rep{i}@x.uz")
        res = client.post(f"/api/masters/{master_id}/report", json={"reason": "Soxta profil"}, headers=headers)
        assert res.status_code == 201
        if i == 0:
            again = client.post(f"/api/masters/{master_id}/report", json={"reason": "Soxta profil"}, headers=headers)
            assert again.status_code == 409
    assert res.json()["hidden"] is True
    assert client.get("/api/masters").json()["total"] == 0
    assert client.get(f"/api/masters/{master_id}").status_code == 404
    assert client.get("/api/masters/me", headers=owner).json()["hidden"] is True


def test_photo_upload_limits_and_delete(client):
    headers, master_id = make_master(client, "p@x.uz")
    up = client.post("/api/masters/me/photos", files={"file": ("x.png", PNG, "image/png")}, headers=headers)
    assert up.status_code == 201 and up.json()["content_type"] == "image/png"
    photo_id = up.json()["id"]

    # Type is judged by content, not by the client's filename/content-type.
    fake = client.post("/api/masters/me/photos", files={"file": ("evil.jpg", b"<?php echo 1;", "image/jpeg")}, headers=headers)
    assert fake.status_code == 415
    big = client.post("/api/masters/me/photos", files={"file": ("big.jpg", JPEG + b"\x00" * (5 * 1024 * 1024), "image/jpeg")}, headers=headers)
    assert big.status_code == 413

    got = client.get(f"/api/masters/photos/{photo_id}")
    assert got.status_code == 200 and got.headers["content-type"] == "image/png" and got.content == PNG
    detail = client.get(f"/api/masters/{master_id}").json()
    assert detail["cover_photo_id"] == photo_id and len(detail["photos"]) == 1

    other = account(client, "other@x.uz")
    assert client.delete(f"/api/masters/me/photos/{photo_id}", headers=other).status_code == 404
    assert client.delete(f"/api/masters/me/photos/{photo_id}", headers=headers).status_code == 204
    assert client.get(f"/api/masters/photos/{photo_id}").status_code == 404


def test_photo_count_limit(client):
    headers, _ = make_master(client, "lim@x.uz")
    for _ in range(12):
        assert client.post("/api/masters/me/photos", files={"file": ("a.jpg", JPEG, "image/jpeg")}, headers=headers).status_code == 201
    assert client.post("/api/masters/me/photos", files={"file": ("a.jpg", JPEG, "image/jpeg")}, headers=headers).status_code == 409

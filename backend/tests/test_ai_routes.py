"""/api/ai routes and the image provider adapter (httpx mocked with MockTransport)."""

import asyncio
import base64
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.ai import architect, errors, images
from app.ai.errors import AiError
from app.ai.schemas import ArchitectResponse, Concept
from app.config import get_settings
from app.main import app
from app.routers import ai as ai_router
from tests.test_ai_support import concept_dict

client = TestClient(app)
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 32
OPENAI_URL = "https://api.openai.com/v1/images/edits"


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "anthropic_api_key", "")
    monkeypatch.setattr(s, "image_api_url", "")
    monkeypatch.setattr(s, "image_api_key", "")
    monkeypatch.setenv("IMAGE_PROVIDER", "openai")
    monkeypatch.setenv("IMAGE_MODEL", "")
    ai_router.architect_limiter.reset()
    ai_router.remont_limiter.reset()


def image_configured(monkeypatch):
    monkeypatch.setattr(get_settings(), "image_api_url", OPENAI_URL)
    monkeypatch.setattr(get_settings(), "image_api_key", "sk-test")


def remont_form(data: bytes = JPEG, **fields):
    return {"files": {"image": ("room.jpg", data, "image/jpeg")}, "data": {"style": "loft", **fields}}


# ------------------------------------------------------------------ status / architect


def test_status_reports_booleans_only(monkeypatch):
    assert client.get("/api/ai/status").json() == {"module": "ai", "architect": False, "remont": False}
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "k")
    image_configured(monkeypatch)
    assert client.get("/api/ai/status").json() == {"module": "ai", "architect": True, "remont": True}


def test_architect_not_configured_is_503():
    res = client.post("/api/ai/architect", json={"description": "Ikki qavatli uy, 150 m²"})
    assert res.status_code == 503 and res.json()["detail"] == errors.NOT_CONFIGURED


def test_architect_validates_input(monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "k")
    assert client.post("/api/ai/architect", json={"description": "short"}).status_code == 422
    assert client.post("/api/ai/architect", json={"description": "x" * 2001}).status_code == 422
    bad_hint = {"description": "Ikki qavatli uy kerak", "hints": {"area_m2": -5}}
    assert client.post("/api/ai/architect", json=bad_hint).status_code == 422
    extra = {"description": "Ikki qavatli uy kerak", "system": "override"}
    assert client.post("/api/ai/architect", json=extra).status_code == 422


def test_architect_success_and_rate_limit(monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "k")

    async def fake_generate(req):
        return ArchitectResponse(concepts=[Concept.model_validate(concept_dict())], model="m", repaired=False)

    monkeypatch.setattr(architect, "generate", fake_generate)
    body = {"description": "Bir qavatli uy, 80 m²"}
    codes = [client.post("/api/ai/architect", json=body).status_code for _ in range(ai_router.architect_limiter.capacity + 1)]
    assert codes[:-1] == [200] * ai_router.architect_limiter.capacity
    last = client.post("/api/ai/architect", json=body)
    assert last.status_code == 429 and last.json()["detail"] == errors.RATE_LIMITED
    assert int(last.headers["Retry-After"]) >= 1


def test_architect_ai_error_is_mapped_without_internal_detail(monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "k")

    async def failing(req):
        raise AiError(504, errors.TIMEOUT, "secret internal detail")

    monkeypatch.setattr(architect, "generate", failing)
    res = client.post("/api/ai/architect", json={"description": "Bir qavatli uy, 80 m²"})
    assert res.status_code == 504 and res.json() == {"detail": errors.TIMEOUT}


# ------------------------------------------------------------------ remont route


def test_remont_not_configured_is_503():
    res = client.post("/api/ai/remont", **remont_form())
    assert res.status_code == 503 and res.json()["detail"] == errors.IMAGE_NOT_CONFIGURED


def test_remont_rejects_non_images_and_bad_fields(monkeypatch):
    image_configured(monkeypatch)
    assert client.post("/api/ai/remont", **remont_form(b"GIF89a....")).status_code == 415
    assert client.post("/api/ai/remont", **remont_form(style="gothic")).status_code == 422
    assert client.post("/api/ai/remont", **remont_form(notes="x" * 501)).status_code == 422
    assert client.post("/api/ai/remont", **remont_form(variants="9")).status_code == 422


def test_remont_success(monkeypatch):
    image_configured(monkeypatch)

    async def fake_redesign(data, mime, style, notes, variants):
        assert (mime, style, notes, variants) == ("image/png", "loft", "oq devor", 3)
        return images.RemontResponse(variants=[images.RemontVariant(mime="image/jpeg", data_base64="QQ==")], provider="openai", style=style)

    monkeypatch.setattr(images, "redesign", fake_redesign)
    form = remont_form(PNG, notes="oq devor", variants="3")
    res = client.post("/api/ai/remont", **form)
    assert res.status_code == 200 and res.json()["variants"][0]["data_base64"] == "QQ=="


# ------------------------------------------------------------------ image adapter


def mock_client(handler) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def redesign(handler, variants=2):
    async def go():
        async with mock_client(handler) as c:
            return await images.redesign(WEBP, "image/webp", "national", "  ganch \n bilan ", variants, client=c)

    return asyncio.run(go())


def test_openai_adapter_sends_documented_request(monkeypatch):
    image_configured(monkeypatch)
    seen = {}

    def handler(req: httpx.Request) -> httpx.Response:
        seen["auth"] = req.headers["Authorization"]
        seen["body"] = json.loads(req.content)
        img = base64.b64encode(b"out").decode()
        return httpx.Response(200, json={"data": [{"b64_json": img}, {"b64_json": img}, {"b64_json": img}]})

    res = redesign(handler, variants=2)
    assert seen["auth"] == "Bearer sk-test"
    body = seen["body"]
    assert body["model"] == images.OPENAI_DEFAULT_MODEL and body["n"] == 2
    assert body["images"][0]["image_url"].startswith("data:image/webp;base64,")
    assert "Uzbek national" in body["prompt"] and body["prompt"].endswith("Homeowner wishes: ganch bilan")
    assert len(res.variants) == 2 and res.provider == "openai" and res.style == "national"


@pytest.mark.parametrize(
    ("status", "http_status", "code"),
    [
        (401, 503, errors.IMAGE_NOT_CONFIGURED),
        (429, 503, errors.BUSY),
        (500, 503, errors.BUSY),
        (400, 422, errors.REFUSED),
        (302, 502, errors.UPSTREAM),
    ],
)
def test_openai_adapter_maps_status_codes(monkeypatch, status, http_status, code):
    image_configured(monkeypatch)
    with pytest.raises(AiError) as e:
        redesign(lambda req: httpx.Response(status, json={"error": {"message": "x"}}))
    assert (e.value.status, e.value.code) == (http_status, code)


def test_openai_adapter_handles_bad_json_and_timeouts(monkeypatch):
    image_configured(monkeypatch)
    with pytest.raises(AiError) as e:
        redesign(lambda req: httpx.Response(200, json={"data": []}))
    assert e.value.code == errors.UPSTREAM

    def timeout(req):
        raise httpx.ReadTimeout("slow", request=req)

    with pytest.raises(AiError) as e:
        redesign(timeout)
    assert (e.value.status, e.value.code) == (504, errors.TIMEOUT)


def test_unknown_provider_is_not_configured(monkeypatch):
    image_configured(monkeypatch)
    monkeypatch.setenv("IMAGE_PROVIDER", "nope")
    assert images.is_configured() is False

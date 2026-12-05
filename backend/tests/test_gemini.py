import asyncio

import httpx

from app.ai import images
from app.config import get_settings


def _settings(monkeypatch, **env):
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    get_settings.cache_clear()


def test_gemini_is_default_image_provider_when_key_set(monkeypatch):
    _settings(monkeypatch, GEMINI_API_KEY="k", IMAGE_API_URL="", IMAGE_PROVIDER="")
    assert images.provider_name() == "gemini"
    assert images.is_configured()
    get_settings.cache_clear()


def test_gemini_redesign_returns_inline_image(monkeypatch):
    _settings(monkeypatch, GEMINI_API_KEY="k", IMAGE_API_URL="", IMAGE_PROVIDER="")
    seen = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        part = {"inlineData": {"mimeType": "image/png", "data": "aGVsbG8="}}
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [part]}, "finishReason": "STOP"}]})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await images.redesign(b"\xff\xd8img", "image/jpeg", "modern", "", 2, client)

    out = asyncio.run(run())
    assert [v.data_base64 for v in out.variants] == ["aGVsbG8=", "aGVsbG8="]
    assert out.provider == "gemini"
    assert seen[0].headers["x-goog-api-key"] == "k"
    get_settings.cache_clear()


def test_cloudflare_redesign_returns_png(monkeypatch):
    import cv2
    import numpy as np

    _settings(monkeypatch, CLOUDFLARE_ACCOUNT_ID="acc", CLOUDFLARE_API_TOKEN="t", IMAGE_API_URL="", IMAGE_PROVIDER="")
    assert images.provider_name() == "cloudflare"
    photo = cv2.imencode(".jpg", np.full((1200, 900, 3), 128, np.uint8))[1].tobytes()
    seen = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req)
        return httpx.Response(200, content=b"\x89PNG", headers={"content-type": "image/png"})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await images.redesign(photo, "image/jpeg", "loft", "", 1, client)

    out = asyncio.run(run())
    assert out.provider == "cloudflare" and out.variants[0].mime == "image/png"
    assert "/accounts/acc/ai/run/" in str(seen[0].url) and seen[0].headers["authorization"] == "Bearer t"
    get_settings.cache_clear()

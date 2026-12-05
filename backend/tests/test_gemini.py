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

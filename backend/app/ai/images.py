"""AI Remont image editing. One real adapter (OpenAI Images edit API via httpx); add others to PROVIDERS."""

import base64
import logging
from collections.abc import Awaitable, Callable

import httpx
from pydantic_settings import BaseSettings, SettingsConfigDict

from ..config import BACKEND_DIR, get_settings
from . import errors
from .errors import AiError
from .schemas import RemontResponse, RemontStyle, RemontVariant

log = logging.getLogger("usta360.ai")

TIMEOUT_S = 180.0
OPENAI_DEFAULT_MODEL = "gpt-image-2"

STYLE_PROMPTS: dict[str, str] = {
    "modern": "a modern interior: clean lines, neutral walls with one accent color, integrated lighting, contemporary furniture",
    "minimalism": "a minimalist interior: very few objects, hidden storage, white and light grey surfaces, natural light",
    "classic": "a classic interior: moldings, symmetric layout, warm wood, elegant traditional furniture and chandelier",
    "loft": "an industrial loft interior: exposed brick or concrete textures, black metal details, open shelving, Edison lamps",
    "scandinavian": "a Scandinavian interior: light oak, white walls, cozy textiles, plants, simple functional furniture",
    "national": "an interior with Uzbek national motifs: carved wood details, ganch (carved plaster) ornaments, suzani textiles, warm earthy colors",
    "economy": "a budget-friendly renovation: affordable paint, laminate flooring, simple durable furniture, practical lighting",
    "luxury": "a luxury interior: marble, brass accents, premium fabrics, designer lighting, refined custom furniture",
}


class ImageSettings(BaseSettings):
    """IMAGE_PROVIDER / IMAGE_MODEL from backend/.env (IMAGE_API_URL / IMAGE_API_KEY come from core config)."""

    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")
    image_provider: str = "openai"
    image_model: str = ""


def build_prompt(style: RemontStyle, notes: str) -> str:
    base = (
        "Redesign the room in this photo as " + STYLE_PROMPTS[style] + ". Keep the same room geometry, camera angle, "
        "walls, windows and doors in the same places; change only finishes, furniture, decor and lighting. "
        "Photorealistic interior photograph."
    )
    clean = " ".join(notes.split())
    return f"{base} Homeowner wishes: {clean}" if clean else base


async def _openai_edit(image: bytes, mime: str, prompt: str, n: int, client: httpx.AsyncClient) -> list[RemontVariant]:
    s, extra = get_settings(), ImageSettings()
    data_url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
    body = {
        "model": extra.image_model.strip() or OPENAI_DEFAULT_MODEL,
        "images": [{"image_url": data_url}],
        "prompt": prompt,
        "n": n,
        "size": "auto",
        "quality": "medium",
        "output_format": "jpeg",
        "output_compression": 85,
    }
    res = await client.post(
        s.image_api_url.strip(),
        json=body,
        headers={"Authorization": f"Bearer {s.image_api_key}"},
        timeout=TIMEOUT_S,
    )
    if res.status_code in (401, 403, 404):
        raise AiError(503, errors.IMAGE_NOT_CONFIGURED, f"image provider status {res.status_code}")
    if res.status_code == 429 or res.status_code >= 500:
        raise AiError(503, errors.BUSY, f"image provider status {res.status_code}")
    if res.status_code == 400:
        raise AiError(422, errors.REFUSED, "image provider rejected the request (400)")
    if res.status_code >= 300:
        raise AiError(502, errors.UPSTREAM, f"image provider status {res.status_code}")
    try:
        items = res.json()["data"]
        variants = [RemontVariant(mime="image/jpeg", data_base64=str(it["b64_json"])) for it in items if it.get("b64_json")]
    except (ValueError, KeyError, TypeError) as e:
        raise AiError(502, errors.UPSTREAM, "image provider returned unexpected JSON") from e
    if not variants:
        raise AiError(502, errors.UPSTREAM, "image provider returned no images")
    return variants


Adapter = Callable[[bytes, str, str, int, httpx.AsyncClient], Awaitable[list[RemontVariant]]]
PROVIDERS: dict[str, Adapter] = {"openai": _openai_edit}


def provider_name() -> str:
    return ImageSettings().image_provider.strip().lower() or "openai"


def is_configured() -> bool:
    s = get_settings()
    return bool(s.image_api_url and s.image_api_key) and provider_name() in PROVIDERS


async def redesign(
    image: bytes, mime: str, style: RemontStyle, notes: str, variants: int, client: httpx.AsyncClient | None = None
) -> RemontResponse:
    if not is_configured():
        raise AiError(503, errors.IMAGE_NOT_CONFIGURED)
    name = provider_name()
    adapter = PROVIDERS[name]
    prompt = build_prompt(style, notes)
    try:
        if client is not None:
            out = await adapter(image, mime, prompt, variants, client)
        else:
            async with httpx.AsyncClient() as own:
                out = await adapter(image, mime, prompt, variants, own)
    except httpx.TimeoutException as e:
        raise AiError(504, errors.TIMEOUT, "image provider timeout") from e
    except httpx.HTTPError as e:
        raise AiError(502, errors.UPSTREAM, f"image provider connection error: {type(e).__name__}") from e
    return RemontResponse(variants=out[:variants], provider=name, style=style)

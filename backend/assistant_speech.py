"""Optional Azure Speech fallback for AI Usta's Uzbek voice interface."""

from io import BytesIO
import json
import logging
import os
import re
from threading import BoundedSemaphore
from typing import Annotated
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request as HTTPRequest, build_opener
import wave
from xml.sax.saxutils import escape

from fastapi import HTTPException, Request, Response
from pydantic import BaseModel, StringConstraints
from starlette.concurrency import run_in_threadpool

from backend.auth_routes import rate_limit


log = logging.getLogger(__name__)
SAMPLE_RATE = 16_000
MAX_AUDIO_SECONDS = 30
MAX_AUDIO_BYTES = 2 * SAMPLE_RATE * MAX_AUDIO_SECONDS + 4_096
MAX_MP3_BYTES = 2_000_000
LANGUAGE = "uz-UZ"
VOICE = "uz-UZ-MadinaNeural"
speech_slots = BoundedSemaphore(2)


class SpeechText(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2500)]


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def speech_settings():
    key = os.getenv("AZURE_SPEECH_KEY", "").strip()
    region = os.getenv("AZURE_SPEECH_REGION", "").strip().lower()
    if key and re.fullmatch(r"[a-z0-9]{3,32}", region):
        return key, region
    return None


def speech_available() -> bool:
    return speech_settings() is not None


def clean_wav(data: bytes) -> bytes:
    try:
        with wave.open(BytesIO(data), "rb") as audio:
            frames = audio.getnframes()
            if (audio.getframerate() != SAMPLE_RATE or audio.getnchannels() != 1
                    or audio.getsampwidth() != 2 or audio.getcomptype() != "NONE"
                    or not 0 < frames <= SAMPLE_RATE * MAX_AUDIO_SECONDS):
                raise ValueError("Unsupported recording format")
            pcm = audio.readframes(frames)
            if len(pcm) != frames * 2:
                raise ValueError("Incomplete recording")
    except (ValueError, EOFError, wave.Error) as exc:
        raise HTTPException(422, "Audio 30 soniyagacha, 16 kHz mono PCM WAV formatida bo‘lishi kerak.") from exc

    result = BytesIO()
    with wave.open(result, "wb") as audio:
        audio.setparams((1, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
        audio.writeframes(pcm)
    return result.getvalue()


def azure_request(url: str, key: str, body: bytes, headers: dict, limit: int) -> bytes:
    provider_headers = {"Ocp-Apim-Subscription-Key": key, "User-Agent": "USTA PRO", **headers}
    query = HTTPRequest(url, data=body, headers=provider_headers, method="POST")
    if not speech_slots.acquire(blocking=False):
        raise HTTPException(429, "Ovoz xizmati band. Birozdan keyin qayta urinib ko‘ring.")
    try:
        with build_opener(NoRedirect()).open(query, timeout=15) as response:
            output = response.read(limit + 1)
        if not output or len(output) > limit:
            raise ValueError("Speech response size is invalid")
        return output
    except HTTPError as exc:
        exc.close()
        log.warning("AI Usta speech service responded with HTTP %s", exc.code)
        if exc.code in {401, 403}:
            raise HTTPException(503, "Ovoz xizmati serverda qayta sozlanishi kerak.") from exc
        if exc.code == 429:
            raise HTTPException(429, "Ovoz xizmati band. Birozdan keyin qayta urinib ko‘ring.") from exc
        raise HTTPException(502, "Ovoz xizmati so‘rovni bajarmadi.") from exc
    except (TimeoutError, URLError, OSError, ValueError) as exc:
        log.warning("AI Usta speech request failed: %s", type(exc).__name__)
        if isinstance(exc, TimeoutError) or isinstance(getattr(exc, "reason", None), TimeoutError):
            raise HTTPException(504, "Ovoz xizmati javobi kechikdi.") from exc
        raise HTTPException(502, "Ovoz xizmatiga ulanib bo‘lmadi.") from exc
    finally:
        speech_slots.release()


def install_assistant_speech(app, db, account, digest, allow_guest):
    def authorize(request: Request):
        try:
            owner = account(request)["id"]
        except HTTPException as exc:
            if exc.status_code != 401 or not allow_guest():
                raise
            owner = None
        settings = speech_settings()
        if not settings:
            raise HTTPException(503, "O‘zbekcha server ovoz xizmati hali sozlanmagan.")
        if owner is None:
            host = request.client.host if request.client else "unknown"
            rate_limit(db, digest, f"assistant-speech-guest:{host}", 12, 300)
        else:
            rate_limit(db, digest, f"assistant-speech:{owner}", 36, 300)
        return settings

    @app.post("/api/assistant/transcribe")
    async def transcribe(request: Request):
        key, region = await run_in_threadpool(authorize, request)
        media = request.headers.get("content-type", "").partition(";")[0].strip().lower()
        if media != "audio/wav":
            raise HTTPException(415, "Ovoz yozuvini WAV formatida yuboring.")
        data = bytearray()
        async for chunk in request.stream():
            if len(data) + len(chunk) > MAX_AUDIO_BYTES:
                raise HTTPException(413, "Ovoz yozuvi 30 soniyadan oshmasin.")
            data.extend(chunk)
        audio = clean_wav(bytes(data))
        url = f"https://{region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language={LANGUAGE}&format=simple"
        raw = await run_in_threadpool(azure_request, url, key, audio,
                                      {"Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000"}, 65_536)
        try:
            result = json.loads(raw)
            status = result["RecognitionStatus"]
            text = result.get("DisplayText", "")
        except (ValueError, KeyError, TypeError) as exc:
            raise HTTPException(502, "Ovoz xizmatidan yaroqli matn olinmadi.") from exc
        if status != "Success" or not isinstance(text, str) or not text.strip():
            raise HTTPException(422, "Yozuvdan nutq aniqlanmadi. Aniqroq gapirib qayta urinib ko‘ring.")
        return {"text": text.strip()[:3000]}

    @app.post("/api/assistant/speak")
    def speak(payload: SpeechText, request: Request):
        key, region = authorize(request)
        text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", " ", payload.text)
        ssml = (
            f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{LANGUAGE}">'
            f'<voice name="{VOICE}">{escape(text)}</voice></speak>'
        ).encode("utf-8")
        url = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
        audio = azure_request(url, key, ssml, {"Content-Type": "application/ssml+xml",
                                              "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3"}, MAX_MP3_BYTES)
        frame_header = len(audio) > 2 and audio[0] == 0xff and audio[1] & 0xe0 == 0xe0
        if not audio.startswith(b"ID3") and not frame_header:
            raise HTTPException(502, "Ovoz xizmatidan yaroqli audio olinmadi.")
        return Response(content=audio, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})

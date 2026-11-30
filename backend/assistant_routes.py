"""AI Usta model transport and account-owned conversation history."""

import json
import logging
import os
from datetime import datetime, timezone
from threading import BoundedSemaphore
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request as HTTPRequest, build_opener
from uuid import UUID, uuid4

from fastapi import HTTPException, Request
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, StringConstraints

from backend.auth_routes import rate_limit
from backend.assistant_speech import speech_available


log = logging.getLogger(__name__)
MAX_REPLY = 12_000
MAX_QUESTION = 3_000
MAX_HISTORY = 200
MAX_PROVIDER_BYTES = 1_000_000
MODEL_TIMEOUT = 50
model_slots = BoundedSemaphore(2)
system_prompt = (
    "Siz USTA PRO qurilish yordamchisisiz. O‘zbek tilida qisqa va aniq javob bering. "
    "Hisob formulasini, birliklarni va foydalanuvchi bergan o‘lchamlarni ko‘rsating. "
    "Yetarli ma’lumot bo‘lmasa, aniqlashtiruvchi savol bering. Narxlarni o‘ylab topmang. "
    "Rasm yoki sensor kelmagan bo‘lsa, haqiqiy o‘lchov yoki sanoq natijasini da’vo qilmang. "
    "Ilovada biror amal bajarildi yoki loyiha o‘zgartirildi deb aytmang. "
    "Zarur hollarda konstruksiya muhandisi tasdig‘ini so‘rashni tushuntiring."
)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_REPLY)]


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=20)
    conversation_id: UUID | None = None
    request_id: UUID | None = None


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def model_name() -> str:
    if llama_url():
        return os.getenv("ASSISTANT_LLAMA_CPP_MODEL", "").strip() or "local-model"
    return os.getenv("OLLAMA_MODEL", "").strip()


def allow_guest() -> bool:
    return os.getenv("ASSISTANT_ALLOW_GUEST", "0") == "1"


def llama_url() -> str:
    return os.getenv("ASSISTANT_LLAMA_CPP_URL", "").strip().rstrip("/")


def context_messages(messages: list[dict]) -> list[dict]:
    recent = []
    remaining = 16_000
    for message in reversed(messages[-20:]):
        content = message["content"]
        if len(content) > remaining:
            break
        recent.append({"role": message["role"], "content": content})
        remaining -= len(content)
    recent.reverse()
    if recent and recent[0]["role"] == "assistant":
        recent.pop(0)
    return recent


def model_reply(model: str, messages: list[dict]) -> str:
    local_llama = llama_url()
    endpoint = local_llama or os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").strip().rstrip("/")
    try:
        parsed = urlsplit(endpoint)
        valid_url = (parsed.scheme in {"http", "https"} and parsed.hostname and not parsed.username
                     and not parsed.password and not parsed.query and not parsed.fragment)
        if local_llama:
            valid_url = (valid_url and parsed.hostname in {"127.0.0.1", "::1", "localhost"}
                         and not parsed.path)
    except ValueError:
        valid_url = False
    if not valid_url:
        raise HTTPException(503, "AI model serverining manzili sozlanmagan.")

    payload = {
        "model": model,
        "stream": False,
        "messages": [{"role": "system", "content": system_prompt}, *context_messages(messages)],
    }
    if local_llama:
        payload.update(temperature=0.4, max_tokens=1200)
        endpoint += "/v1/chat/completions"
    else:
        payload["options"] = {"num_ctx": 8192, "num_predict": 1200, "temperature": 0.4}
        endpoint += "/api/chat"
    body = json.dumps(payload).encode("utf-8")
    query = HTTPRequest(endpoint, data=body, headers={"Content-Type": "application/json"})
    if not model_slots.acquire(blocking=False):
        raise HTTPException(429, "AI yordamchi band. Birozdan keyin qayta urinib ko‘ring.", headers={"Retry-After": "5"})
    try:
        with build_opener(ProxyHandler({}), NoRedirect()).open(query, timeout=MODEL_TIMEOUT) as response:
            raw = response.read(MAX_PROVIDER_BYTES + 1)
        if len(raw) > MAX_PROVIDER_BYTES:
            raise ValueError("Provider response exceeds limit")
        result = json.loads(raw)
        message = result["choices"][0]["message"] if local_llama else result["message"]
        content = message["content"]
        if not isinstance(content, str) or not content.strip():
            raise ValueError("Empty model response")
        return content.strip()[:MAX_REPLY]
    except HTTPError as exc:
        exc.close()
        log.warning("AI Usta model responded with HTTP %s", exc.code)
        if exc.code == 404:
            raise HTTPException(503, "Tanlangan AI modeli serverda topilmadi.") from exc
        raise HTTPException(502, "AI modeli javob bermadi. Qayta urinib ko‘ring.") from exc
    except TimeoutError as exc:
        log.warning("AI Usta generation timed out")
        raise HTTPException(504, "AI javobi kechikdi. Qayta urinib ko‘ring.") from exc
    except URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            log.warning("AI Usta model connection timed out")
            raise HTTPException(504, "AI javobi kechikdi. Qayta urinib ko‘ring.") from exc
        log.warning("AI Usta model connection unavailable")
        raise HTTPException(502, "AI model serveriga ulanib bo‘lmadi.") from exc
    except (OSError, ValueError, KeyError, IndexError, TypeError) as exc:
        log.warning("AI Usta provider reply could not be read: %s", type(exc).__name__)
        raise HTTPException(502, "AI modelidan yaroqli javob olinmadi.") from exc
    finally:
        model_slots.release()


def read_conversation(db, owner, conversation_id):
    with db() as conn:
        return conn.execute("""
            SELECT id,title,messages,updated,revision,last_request_id
            FROM assistant_conversations WHERE user_id=%s AND id=%s
        """, (owner, conversation_id)).fetchone()


def previous_result(row, request_id, question):
    if not row or not request_id or row["last_request_id"] != request_id:
        return None
    user, assistant = row["messages"][-2:]
    if user["content"] != question:
        raise HTTPException(409, "Takroriy so‘rov matni oldingi xabarga mos kelmadi.")
    return {"content": assistant["content"], "conversation_id": row["id"], "created": assistant["created"]}


def install_assistant(app, db, account, digest):
    @app.get("/api/assistant/config")
    def configuration():
        configured = bool(model_name())
        provider = ("llama.cpp" if llama_url() else "ollama") if configured else None
        speech = speech_available()
        return {"configured": configured, "provider": provider,
                "guest_allowed": allow_guest(), "speech_stt": speech, "speech_tts": speech}

    @app.get("/api/assistant/conversations")
    def list_conversations(request: Request):
        owner = account(request)["id"]
        with db() as conn:
            return conn.execute("""
                SELECT id,title,updated FROM assistant_conversations
                WHERE user_id=%s ORDER BY updated DESC LIMIT 100
            """, (owner,)).fetchall()

    @app.get("/api/assistant/conversations/{conversation_id}")
    def get_conversation(conversation_id: UUID, request: Request):
        row = read_conversation(db, account(request)["id"], conversation_id)
        if not row:
            raise HTTPException(404, "Suhbat topilmadi.")
        return {key: row[key] for key in ("id", "title", "updated", "messages")}

    @app.delete("/api/assistant/conversations/{conversation_id}")
    def delete_conversation(conversation_id: UUID, request: Request):
        owner = account(request)["id"]
        with db() as conn:
            result = conn.execute("DELETE FROM assistant_conversations WHERE user_id=%s AND id=%s",
                                  (owner, conversation_id))
            if not result.rowcount:
                raise HTTPException(404, "Suhbat topilmadi.")
        return {"ok": True}

    @app.post("/api/assistant")
    def chat(data: ChatRequest, request: Request):
        try:
            owner = account(request)["id"]
        except HTTPException as exc:
            if exc.status_code != 401 or not allow_guest() or data.conversation_id:
                raise
            owner = None

        question = data.messages[-1]
        if question.role != "user" or len(question.content) > MAX_QUESTION:
            raise HTTPException(422, "Oxirgi xabar foydalanuvchi savoli va 3000 belgidan qisqa bo‘lishi kerak.")
        if owner is None:
            return guest_chat(data, request, db, digest)

        conversation_id = data.conversation_id or data.request_id or uuid4()
        row = read_conversation(db, owner, conversation_id)
        if data.conversation_id and not row:
            raise HTTPException(404, "Suhbat topilmadi.")
        retry = previous_result(row, data.request_id, question.content)
        if retry:
            return retry
        if not data.conversation_id and row:
            raise HTTPException(409, "Suhbat yangilangan. Tarixdan ochib davom eting.")

        history = row["messages"] if row else []
        if len(history) >= MAX_HISTORY:
            raise HTTPException(409, "Bu suhbat to‘ldi. Yangi suhbat oching.")
        model = model_name()
        if not model:
            raise HTTPException(503, "AI modeli serverda hali sozlanmagan.")
        rate_limit(db, digest, f"assistant:{owner}", 30, 300)

        user = {**question.model_dump(), "created": datetime.now(timezone.utc).isoformat()}
        context = [*history, user] if row else [message.model_dump() for message in data.messages]
        answer = model_reply(model, context)
        created = datetime.now(timezone.utc).isoformat()
        messages = Jsonb([*history, user, {"role": "assistant", "content": answer, "created": created}])
        with db() as conn:
            if row:
                saved = conn.execute("""
                    UPDATE assistant_conversations
                    SET messages=%s,updated=now(),revision=revision+1,last_request_id=%s
                    WHERE user_id=%s AND id=%s AND revision=%s
                """, (messages, data.request_id, owner, conversation_id, row["revision"]))
            else:
                title = " ".join(question.content.split())[:80]
                saved = conn.execute("""
                    INSERT INTO assistant_conversations(user_id,id,title,messages,last_request_id)
                    VALUES(%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING
                """, (owner, conversation_id, title, messages, data.request_id))
        if not saved.rowcount:
            retry = previous_result(read_conversation(db, owner, conversation_id), data.request_id, question.content)
            if retry:
                return retry
            raise HTTPException(409, "Suhbat o‘zgargan. Tarixdan yangidan oching.")
        return {"content": answer, "conversation_id": conversation_id, "created": created}


def guest_chat(data, request, db, digest):
    model = model_name()
    if not model:
        raise HTTPException(503, "AI modeli serverda hali sozlanmagan.")
    host = request.client.host if request.client else "unknown"
    rate_limit(db, digest, f"assistant-guest:{host}", 6, 300)
    content = model_reply(model, [message.model_dump() for message in data.messages])
    return {"content": content, "conversation_id": None, "created": datetime.now(timezone.utc).isoformat()}

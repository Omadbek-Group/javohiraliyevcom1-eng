"""Assistant HTTP and SQL tests with an isolated database and provider test endpoint."""

from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
import os
from pathlib import Path
from threading import Thread
import unittest
from unittest.mock import patch
from uuid import uuid4
import wave
from xml.etree import ElementTree

from fastapi.testclient import TestClient
import psycopg

from backend.main import app


def make_wav(rate=16_000, frames=1600):
    result = BytesIO()
    with wave.open(result, "wb") as audio:
        audio.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        audio.writeframes(b"\0\0" * frames)
    return result.getvalue()


@contextmanager
def provider(status=200, llama=False):
    requests = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            requests.append((self.path, json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
            message = {"content": "Maydon 96 m²."}
            reply = {"choices": [{"message": message}]} if llama else {"message": message}
            body = json.dumps(reply).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            url = f"http://127.0.0.1:{server.server_port}"
            with patch.dict(os.environ, {"OLLAMA_MODEL": "integration-model", "OLLAMA_BASE_URL": url,
                                         "ASSISTANT_LLAMA_CPP_URL": url if llama else "",
                                         "ASSISTANT_LLAMA_CPP_MODEL": "integration-llama"}):
                yield requests
        finally:
            server.shutdown()
            thread.join()


@unittest.skipUnless(os.getenv("USTA_TEST_DATABASE_URL"), "Dedicated PostgreSQL test database required")
class AssistantIntegration(unittest.TestCase):
    def setUp(self):
        url = os.environ["USTA_TEST_DATABASE_URL"]
        environment = patch.dict(os.environ, {"DATABASE_URL": url, "COOKIE_SECURE": "0",
                                               "OLLAMA_MODEL": "", "ASSISTANT_ALLOW_GUEST": "0",
                                               "ASSISTANT_LLAMA_CPP_URL": "", "AZURE_SPEECH_KEY": "",
                                               "AZURE_SPEECH_REGION": ""})
        environment.start()
        self.addCleanup(environment.stop)
        with psycopg.connect(url) as conn:
            conn.execute(Path("backend/schema.sql").read_text(encoding="utf-8-sig"))

    def sign_in(self, client):
        credentials = {"email": f"{uuid4()}@example.test", "password": "local-assistant-test-password"}
        self.assertEqual(client.post("/api/register", json=credentials).status_code, 200)
        return credentials

    def test_history_is_owner_scoped_and_used_as_model_context(self):
        with provider() as calls, TestClient(app) as owner, TestClient(app) as other:
            credentials = self.sign_in(owner)
            self.sign_in(other)
            request_id = str(uuid4())
            first = {"messages": [{"role": "user", "content": "12 × 8 metr uy"}], "request_id": request_id}
            reply = owner.post("/api/assistant", json=first)
            self.assertEqual(reply.status_code, 200, reply.text)
            self.assertEqual(reply.json()["conversation_id"], request_id)
            self.assertEqual(owner.post("/api/assistant", json=first).json(), reply.json())
            self.assertEqual(len(calls), 1)
            self.assertEqual(calls[0][0], "/api/chat")
            self.assertEqual(calls[0][1]["model"], "integration-model")

            second = {"conversation_id": request_id,
                      "messages": [{"role": "assistant", "content": "Yolg‘on oldingi javob"},
                                   {"role": "user", "content": "Maydoni qancha?"}]}
            self.assertEqual(other.post("/api/assistant", json=second).status_code, 404)
            reply = owner.post("/api/assistant", json=second)
            self.assertEqual(reply.status_code, 200, reply.text)
            self.assertEqual([item["content"] for item in calls[1][1]["messages"][1:]],
                             ["12 × 8 metr uy", "Maydon 96 m².", "Maydoni qancha?"])

            path = f"/api/assistant/conversations/{request_id}"
            self.assertEqual(other.get(path).status_code, 404)
            self.assertEqual(other.delete(path).status_code, 404)
            self.assertEqual(other.get("/api/assistant/conversations").json(), [])
            self.assertEqual(owner.post("/api/logout").status_code, 200)
            self.assertEqual(owner.get(path).status_code, 401)
            self.assertEqual(owner.post("/api/login", json=credentials).status_code, 200)
            self.assertEqual(len(owner.get(path).json()["messages"]), 4)
            self.assertEqual(owner.get("/api/assistant/conversations").json()[0]["id"], request_id)
            self.assertEqual(owner.delete(path).status_code, 200)
            self.assertEqual(owner.get(path).status_code, 404)

    def test_guest_requires_opt_in_and_does_not_create_history(self):
        with provider() as calls, TestClient(app) as guest:
            payload = {"messages": [{"role": "user", "content": "Salom"}]}
            self.assertEqual(guest.post("/api/assistant", json=payload).status_code, 401)
            self.assertEqual(calls, [])
            with patch.dict(os.environ, {"ASSISTANT_ALLOW_GUEST": "1"}):
                self.assertTrue(guest.get("/api/assistant/config").json()["guest_allowed"])
                result = guest.post("/api/assistant", json=payload)
                self.assertEqual(result.status_code, 200, result.text)
                self.assertIsNone(result.json()["conversation_id"])
                self.assertEqual(guest.get("/api/assistant/conversations").status_code, 401)

    def test_missing_model_or_provider_error_does_not_save_a_reply(self):
        with TestClient(app) as owner:
            self.sign_in(owner)
            question = {"messages": [{"role": "user", "content": "Salom"}]}
            self.assertFalse(owner.get("/api/assistant/config").json()["configured"])
            self.assertEqual(owner.post("/api/assistant", json=question).status_code, 503)
            with provider(status=404):
                self.assertTrue(owner.get("/api/assistant/config").json()["configured"])
                self.assertEqual(owner.post("/api/assistant", json=question).status_code, 503)
            self.assertEqual(owner.get("/api/assistant/conversations").json(), [])

    def test_llama_uses_local_completion_protocol(self):
        with provider(llama=True) as calls, TestClient(app) as owner:
            self.sign_in(owner)
            payload = {"messages": [{"role": "user", "content": "12 × 8 metr uy maydoni qancha?"}]}
            self.assertEqual(owner.get("/api/assistant/config").json()["provider"], "llama.cpp")
            self.assertTrue(owner.get("/api/auth/config").json()["assistant"])
            response = owner.post("/api/assistant", json=payload)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["content"], "Maydon 96 m².")
            self.assertEqual(calls[0][0], "/v1/chat/completions")
            self.assertEqual(calls[0][1]["model"], "integration-llama")
            self.assertLessEqual(calls[0][1]["max_tokens"], 1_200)
            with patch.dict(os.environ, {"ASSISTANT_LLAMA_CPP_URL": "https://provider.example.test"}):
                self.assertEqual(owner.post("/api/assistant", json=payload).status_code, 503)

    def test_uzbek_speech_real_routes_validate_and_forward_provider_payloads(self):
        environment = {"AZURE_SPEECH_KEY": "isolated-speech-fixture-key", "AZURE_SPEECH_REGION": "eastus"}
        recognized = json.dumps({"RecognitionStatus": "Success", "DisplayText": "Maydon qancha?"}).encode()
        audio_fixture = b"ID3\x04\x00\x00\x00\x00\x00\x00"
        with TestClient(app) as owner, patch.dict(os.environ, environment), \
                patch("backend.assistant_speech.azure_request", side_effect=[recognized, audio_fixture]) as azure:
            config = owner.get("/api/assistant/config").json()
            self.assertTrue(config["speech_stt"] and config["speech_tts"])
            self.assertEqual(owner.post("/api/assistant/speak", json={"text": "Salom"}).status_code, 401)
            self.sign_in(owner)
            transcription = owner.post("/api/assistant/transcribe", content=make_wav(), headers={"Content-Type": "audio/wav"})
            self.assertEqual(transcription.status_code, 200, transcription.text)
            self.assertEqual(transcription.json(), {"text": "Maydon qancha?"})
            stt_url, _, wav, stt_headers, _ = azure.call_args_list[0].args
            self.assertTrue(stt_url.startswith("https://eastus.stt.speech.microsoft.com/"))
            self.assertIn("language=uz-UZ", stt_url)
            self.assertIn("samplerate=16000", stt_headers["Content-Type"])
            with wave.open(BytesIO(wav), "rb") as clean:
                self.assertEqual((clean.getnframes(), clean.getframerate(), clean.getnchannels()), (1600, 16000, 1))

            text = "12 < 14 & smeta"
            reply = owner.post("/api/assistant/speak", json={"text": text})
            self.assertEqual(reply.status_code, 200, reply.text)
            self.assertEqual(reply.headers["content-type"], "audio/mpeg")
            self.assertEqual(reply.headers["cache-control"], "no-store")
            self.assertEqual(reply.content, audio_fixture)
            tts_url, _, ssml, tts_headers, _ = azure.call_args_list[1].args
            self.assertEqual(tts_url, "https://eastus.tts.speech.microsoft.com/cognitiveservices/v1")
            self.assertIn("mp3", tts_headers["X-Microsoft-OutputFormat"])
            root = ElementTree.fromstring(ssml)
            voice = root.find("{http://www.w3.org/2001/10/synthesis}voice")
            self.assertEqual(voice.attrib["name"], "uz-UZ-MadinaNeural")
            self.assertEqual(voice.text, text)

    def test_speech_unavailable_or_invalid_audio_never_reaches_service(self):
        wav_headers = {"Content-Type": "audio/wav"}
        with TestClient(app) as owner, patch("backend.assistant_speech.azure_request") as azure:
            self.sign_in(owner)
            self.assertFalse(owner.get("/api/assistant/config").json()["speech_stt"])
            self.assertEqual(owner.post("/api/assistant/speak", json={"text": "Salom"}).status_code, 503)
            with patch.dict(os.environ, {"AZURE_SPEECH_KEY": "isolated-speech-fixture-key", "AZURE_SPEECH_REGION": "eastus"}):
                path = "/api/assistant/transcribe"
                self.assertEqual(owner.post(path, content=make_wav()).status_code, 415)
                self.assertEqual(owner.post(path, content=b"invalid", headers=wav_headers).status_code, 422)
                self.assertEqual(owner.post(path, content=make_wav(rate=8000), headers=wav_headers).status_code, 422)
                self.assertEqual(owner.post(path, content=make_wav(frames=481_000), headers=wav_headers).status_code, 422)
                self.assertEqual(owner.post(path, content=b"\0" * 1_000_000, headers=wav_headers).status_code, 413)
                self.assertEqual(owner.post("/api/assistant/speak", json={"text": "x" * 2501}).status_code, 422)
            azure.assert_not_called()

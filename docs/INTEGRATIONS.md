# USTA360 — External integrations

Every feature that needs an external service, API key or server documents it here (one section per agent).
The app never contains secrets: keys live only in `backend/.env` (template: `backend/.env.example`).
When something is not configured, the app says so clearly — it never pretends the feature works.

## Foundation: backend server connection

**What it enables:** everything under `/api/*` (Smart Scan processing, AI Architect / AI Remont, Masters center, auth).
Offline features (calculators, projects, 3D Studio, estimates, measurements, backup) work without it.

### 1. Run the backend

```powershell
cd backend
py -3.14 -m venv .venv            # use the standard build, NOT 3.14t (free-threaded) — OpenCV has no wheels for it
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env            # then fill in what you need (all optional)
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Check: `GET http://<host>:8000/api/health` → `{"status":"ok","integrations":{"ai_text":{"configured":false},…}}`
(booleans only, secret values are never returned).

### 2. Point the app at it

In the app: **Profil → Sozlamalar → Server manzili** (`settings.serverUrl`), e.g. `https://api.example.uz`.
- Empty → every server feature shows "Server sozlanmagan" with a link to settings (`ApiError kind: not_configured`).
- A phone on the same Wi-Fi can use `http://192.168.x.x:8000` for testing; production must be HTTPS
  (the app runs on `https://localhost`, Android blocks mixed content).
- Add any non-default web origin to `USTA_CORS_ORIGINS` (the Capacitor origins are allowed by default).

### 3. Server settings (`backend/.env`)

| Variable | Purpose |
|---|---|
| `USTA_ENV` | `development` / `production` |
| `USTA_CORS_ORIGINS` | extra comma-separated CORS origins |
| `USTA_MAX_UPLOAD_MB` | request body limit (default 500 MB); larger requests get HTTP 413 |
| `USTA_PROXY_HOPS` | reverse proxies in front of the app that append `X-Forwarded-For` (0 = direct, HF Space = 1). Rate limits use the client address found that many entries from the right; if every user hits one limit, this value is too low |
| `SCAN_MAX_ACTIVE_JOBS` | unfinished Smart Scan jobs accepted at once (default 10); more → HTTP 503 `SCAN_BUSY`. New jobs per client are limited to 6 per hour (HTTP 429) |
| `USTA_STORAGE_DIR` | where uploads/jobs are stored (default `backend/storage`, git-ignored) |

Feature-specific variables (`ANTHROPIC_*`, `IMAGE_API_*`, `SCAN_GPU_*`, `AUTH_SECRET`, `SMS_*`) are described in the sections of the owning features below.

## Projects and Masters: public deployment

The Masters Center and account authentication require the FastAPI backend and a server-side `AUTH_SECRET` (at least 32 characters) in `backend/.env`. Deploy behind HTTPS, set `USTA_CORS_ORIGINS` for the app origin, and keep `backend/storage` on persistent private disk. Never put `AUTH_SECRET` in the APK or commit `.env`. If the app server URL is empty or unreachable, the UI intentionally shows the not-configured/offline state and does not invent masters or reviews.

## Tour: video export, gallery, sharing (no external service)

The virtual tour (`src/features/tour`) needs **no server, API key or network**. Everything runs on the device:

| Capability | Requirement | When missing |
|---|---|---|
| MP4 export (H.264, frame by frame) | WebCodecs `VideoEncoder` + `VideoFrame` in Android System WebView (Chrome 94+). Muxing is done by the bundled `mediabunny`. Resolutions are offered only if `VideoEncoder.isConfigSupported` accepts an `avc1` profile at that size. | Falls back to `MediaRecorder` on `canvas.captureStream()` (real-time recording). MP4 if the WebView can record MP4, otherwise **WebM** — the UI states the actual format. If neither API exists the export section says so and suggests updating Android System WebView. |
| Resolution cap | `GRAPHICS_PRESETS[quality].maxVideoHeight` (low 480p, medium 720p, high 1080p). | Higher sizes are listed as "limited by graphics quality" with a hint to raise quality in Settings. |
| Save to phone gallery | Native plugin `UstaGallery` (native agent, `src/core/native.ts saveToGallery`). | Falls back to `Documents/USTA360` (native) or a browser download (web); the toast shows the real path. |
| Share | `@capacitor/share` (native) / Web Share API (web). | Web without Web Share: the file is downloaded and the toast says "saved". |

All captures (videos, screenshots, 360° panoramas) are stored in IndexedDB (`mediaRepo`, `source: 'tour'`) and listed on the "My videos" screen (`/videos`).

## Library: furniture & materials (no external service)

The library (`src/features/library`, see `docs/LIBRARY.md`) needs **no server, API key, network or asset files**.
Models and textures are generated procedurally on the device, so there is nothing to license or download.

## Estimate: supplier prices (not configured)

The Materials Market stores only products and prices entered by the user. A future supplier connector must be a backend-only adapter such as `GET /api/materials/search?q=&category=&unit=` returning `{ id, type, name, size, unit, priceUzs, manufacturer, seller, updatedAt, source }[]`. Supplier keys stay in `backend/.env`; until this exists, the catalog banner remains visible and users enter prices themselves.

| Capability | Requirement | When missing |
|---|---|---|
| 3D preview, furniture thumbnails | WebGL in the WebView | Preview shows "3D preview unavailable"; thumbnails fall back to category icons. Adding to a project still works. |
| Thumbnail cache | IndexedDB | Thumbnails are re-rendered each session (memory cache only). |

## Shell: startup, backend health and offline mode

The shell has no embedded API keys. Startup waits for the local IndexedDB opening before leaving the animated splash. Home, onboarding, settings and profile remain usable without an account or server. The Settings screen accepts a user-provided backend URL and calls `GET /api/health`; it reports the client error when the URL is empty, offline, unreachable or not configured.

To enable server-backed health/integrations, run the FastAPI backend, set its address in the app's Settings, and configure secrets only in `backend/.env` using the existing `.env.example`. The APK must never contain those secrets. AI, scan, masters and live marketplace data remain unavailable until their owning backend integrations are configured; the shell does not fabricate results.

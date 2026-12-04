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
| `USTA_STORAGE_DIR` | where uploads/jobs are stored (default `backend/storage`, git-ignored) |

Feature-specific variables (`ANTHROPIC_*`, `IMAGE_API_*`, `SCAN_GPU_*`, `AUTH_SECRET`, `SMS_*`) are described in the sections of the owning features below.

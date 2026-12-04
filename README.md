# USTA360

Universal construction & 3D architecture app for Android (Capacitor + Vite + React + TypeScript + three.js) with a Python FastAPI backend.

- Product spec (uz): `docs/SPEC.md`
- Architecture & shared contract: `docs/ARCHITECTURE.md`
- External integrations (server, AI, scan, SMS): `docs/INTEGRATIONS.md`

## Develop

```bash
npm install
npm run dev          # web preview (http://localhost:5173)
npm run typecheck
npm test
npm run build
npm run cap:sync     # build + copy web assets into android/
```

Android APK: open `android/` in Android Studio (JDK 21, SDK 36) or run `android\gradlew assembleDebug`.
Launcher/splash PNGs are regenerated with `node scripts/gen-android-assets.mjs` (uses a local Chrome/Edge).

## Backend

```powershell
cd backend
py -3.14 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m pytest
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

# USTA360 v1.0.0 — imkoniyatlar

## Internetsiz ishlaydi
- 35+ qurilish kalkulyatori (formula koʻrinadi, natija saqlanadi, smetaga qoʻshiladi)
- 3D Studio: devor/xona chizish, eshik-deraza, qavatlar, tom, 3D koʻrinish, mebel va materiallar kutubxonasi, tayyor uy shablonlari
- Loyihalar va qurilish bosqichlari, smeta (PDF/Excel eksport), materiallar katalogi (narxlarni oʻzingiz kiritasiz)
- Aqlli metr: ARCore boʻlsa AR oʻlchash, boʻlmasa qoʻlda kiritish
- Profil, sozlamalar (til uz/ru/en, tungi rejim, valyuta kursi qoʻlda), zaxiralash va tiklash (JSON)

## Server va tashqi xizmat talab qiladi
Ilovada: Sozlamalar → Server manzili. Server sozlanmagan boʻlsa, funksiya “sozlanmagan” deb koʻrsatiladi.

| Funksiya | Muhit oʻzgaruvchisi (backend) |
|---|---|
| AI Dizayner (matn) | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` |
| AI Remont (rasm) | `IMAGE_API_URL`, `IMAGE_API_KEY`, `IMAGE_MODEL` |
| Smart Scan (server CPU) | `COLMAP_PATH` (COLMAP oʻrnatilgan boʻlishi kerak) |
| Smart Scan (GPU) | `SCAN_GPU_WORKER_URL` |
| Ustalar markazi, hisoblar | `AUTH_SECRET` |
| SMS tasdiqlash | `SMS_API_URL` |

Doʻkon/narx integratsiyasi yoʻq — narxlar faqat foydalanuvchi kiritgani.

## APK oʻrnatish
1. `release/USTA360-1.0.0-debug.apk` faylini telefonga koʻchiring.
2. Telefonda “Nomaʼlum manbalardan oʻrnatish”ga ruxsat bering va faylni oching.
3. Android 7+ kerak; AR oʻlchash uchun ARCore qoʻllab-quvvatlanadigan telefon.

APKni qayta yigʻish:
```
npm run build && npx cap sync android
cd android && gradlew.bat assembleDebug
```

## Backendni ishga tushirish
```
cd backend
python -m venv .venv && .venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Testlar: `backend/.venv/Scripts/python.exe -m pytest backend/tests -q`.
Telefondan ulanish uchun ilovaga kompyuterning lokal IP manzilini kiriting (masalan `http://192.168.1.10:8000`).

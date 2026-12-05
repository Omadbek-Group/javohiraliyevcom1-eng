# Codex uchun topshiriq (USTA360 davomi)

Sen C:\Users\USTAFON\Desktop\asadbek\usta360 loyihasida ishlaysan: Vite + React + TypeScript + Three.js + Capacitor (Android) ilovasi, backend/ ichida FastAPI.
Avval o'qi: docs/SPEC.md (talablar), docs/ARCHITECTURE.md (shartnoma: routes, ui kit, i18n uz/ru/en, repositorylar), docs/FEATURES.md (agar bo'lsa), `git log --oneline` va `git status`.

Qoidalar: soxta ma'lumot/AI/progress yo'q, ishlamaydigan tugma yo'q, servis ulanmagan bo'lsa halol xabar; barcha matnlar i18n orqali (uz/ru/en); qora rejim tokenlar orqali; kod o'qiladigan, siqilmagan, fayl 800 qatordan kichik; har o'zgarishdan keyin test.

## Qilinishi kerak (tartib bilan)
1. `npm run typecheck`, `npm test`, `npm run build` — hammasini o'tkaz (testlarni zaiflashtirma, ildiz sababni tuzat).
2. `backend/.venv/Scripts/python.exe -m pytest backend/tests -q` — o'tkaz.
3. `src/core/routes.ts` dagi har bir route haqiqiy ekran ko'rsatsin: `grep -ri "placeholder\|in progress\|TODO" src` va topilganini tugat.
4. `npx vite --port 5180` bilan ochib, asosiy oqimlarni qo'lda tekshir: onboarding → bosh sahifa → yangi loyiha → 3D Studio (devor chizish, eshik/deraza, 3D ko'rinish, undo/redo, avtosaqlash) → kalkulyator (g'isht: natija, saqlash, PDF, smetaga qo'shish) → smeta (PDF/Excel) → loyihalar (nusxa, arxiv, o'chirish tasdiq bilan) → sozlamalar (til, qora rejim, zaxira/tiklash).
5. APK: `JAVA_HOME="C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot"`, `ANDROID_HOME=C:\Users\USTAFON\AppData\Local\Android\Sdk`; `npm run build && npx cap sync android && cd android && gradlew.bat assembleDebug`; APKni `release\USTA360-1.0.0-debug.apk` ga nusxala.
6. docs/FEATURES.md (o'zbekcha): ishlayotgan funksiyalar, tashqi servis talab qiladiganlar (ANTHROPIC_API_KEY — AI Arxitektor; IMAGE_PROVIDER/IMAGE_API_KEY — AI Remont; COLMAP_PATH + GPU server — Smart Scan; ochiq backend + SECRET_KEY — Ustalar markazi), APK o'rnatish, backendni ishga tushirish.
7. `git add -A && git commit -m "fix: ..."`.

## v1.0.0 dan keyin qolgan aniq kamchiliklar
- Shell: profil rasmi va hisobdan chiqish tugmasi yo'q; 12 ta shell ekrani tezkor qayta yozilgan — telefonda ko'rib chiq.
- PDF/Excel eksport sarlavhalari va Qurilish jarayoni (Progress) ekrani faqat o'zbekcha — ru/en qo'sh.
- AI Arxitektor: taxminiy smeta bo'limi olib tashlangan (estimateParams.ts qolgan) — qayta ula.
- Ustalar: portfel rasmini yuklash UI yo'q. Aqlli metr: faqat metrik birliklar.
- `dist-recovered/` papkasini repodan o'chir (`git rm -r dist-recovered`), `src/features/projects/Placeholder.tsx` nomini mazmuniga mos o'zgartir.
- Release (imzolangan) APK yo'q, faqat debug.

## Ma'lum xavfli joylar (avval shularni tekshir)
- 3D Studio va Smart Scan/Aqlli metr/Ustalar/Materiallar ekranlari tezkor rejimda (alohida reviewsiz) yozilgan — xatolar bo'lishi mumkin.
- Kalkulyator formulalari mustaqil tekshirilmagan: g'isht, beton aralashmasi, tom maydoni (qiyalik bilan), kafel/laminat qadoqlari, sotix = 100 m².
- Android: ARCore MeasureActivity telefonda sinalmagan; orqaga tugmasi modal/sheet'larni yopishini tekshir.
- PDF'da kirill va o'zbek harflari to'g'ri chiqishini tekshir.

Oxirida qisqa hisobot ber: nima tuzatildi, testlar soni, APK yo'li, nima qoldi.

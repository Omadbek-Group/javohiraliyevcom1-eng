# USTA360 — Spetsifikatsiya (foydalanuvchi topshirig'i)

Dizayn namunasi: `docs/design-reference.webp` (6 ta blokli mobil ekranlar to'plami).

## Dizayn namunasidan olingan ekranlar oqimi

1. **Bosh sahifa → Yangi loyiha**: USTA360 sarlavha + qo'ng'iroqcha; to'q ko'k banner "Qurilishning yangi davri / Orzuingizdagi uyni yarating" + sabzirang "+ Yangi loyiha" tugma; "Asosiy yo'nalishlar": Usta PRO (Hisob-kitoblar), 3D Studio (Uy loyihalash); pastki navigatsiya: Asosiy, Hisoblash, 3D, Loyihalar, Profil.
   Yangi loyiha → "Loyiha turini tanlash" (Turar joy uyi, Xonadon/kvartira, Xo'jalik binosi, Hovli loyihasi) → loyiha nomi, umumiy maydon, qavatlar soni → "Yaratish" → "Loyiha muvaffaqiyatli yaratildi!" (3D ko'rish, Hisoblash, Saqlash, Loyihalarimga o'tish).
2. **Usta PRO**: kalkulyatorlar to'ri (G'isht, Beton, Sement/Qum, Bo'yoq, Kafel, Aqlli metr) → G'isht hisoblash formasi (devor uzunligi, balandligi, eshik/deraza maydoni, zaxira slider) → Natija (g'isht soni, sof devor maydoni, 1 m² ga g'isht, zaxira; Saqlash, Smetaga qo'shish) → Beton hisoblash (uzunlik, kenglik, qalinlik → hajm m³) → Aqlli metr (kamera ustida o'lchov chiziqlari va metr belgilar).
   DIQQAT: rasmdagi raqamlar namunaviy, ularni ko'chirma — formulalarni mustaqil tekshir.
3. **3D Studio**: banner + "Yangi loyiha", Tayyor loyihalar, 2D reja (plan), Mebel kutubxonasi → 2D reja muharriri (xonalar m² bilan; asboblar: Devor, Eshik, Deraza, Xona, O'lcham) → 3D model (2D/3D almashtirgich, Material, Mebel) → Material tanlash (Devor/Pol/Tom/Fasad tablari; oq bo'yoq, bej bo'yoq, tekstura, g'isht, yog'och) → Virtual sayr/Video (Video yaratish, 3D ko'rish, Saqlash).
4. **Smart Scan**: Video olish / Videoni yuklash → yozish ekrani (taymer) → video yuklash (fayl nomi, hajmi) → qayta ishlash (haqiqiy bosqichlar: video tahlili, xona o'lchamlarini aniqlash, 3D model yaratish) → natija 3D xona + o'lchamlar (uzunlik, kenglik, balandlik), Tahrirlash, Saqlash.
5. **Smeta**: Hisob-kitoblarni qo'shish, Materiallar katalogi, Smeta hisoblash, Narxlarni yangilash → Materiallar katalogi (kategoriya tablari, narx/birlik, + qo'shish) → Smeta natijasi (material, miqdor, narx jadvali, jami so'm; PDF saqlash) → Mening loyihalarim (filtr tablari, kartalar) → Loyiha tafsiloti (3D ko'rish, Smeta, Tahrirlash).
6. **AI Dizayner** (matn tavsifi → loyiha yaratish) → AI natija (3D ko'rish, Saqlash) → AI Remont (Oldin/Keyin suriladigan taqqoslash, uslub variantlari, Qo'llash) → Ustalar markazi (filtr: Barchasi, Usta, Brigada; kartalar bog'lanish tugmasi bilan) → Profil va sozlamalar (Mening loyihalarim, Sozlamalar, Tungi rejim switch, Til, Yordam, Chiqish).

Uslub: oq fon, sabzirang (#F26A1B atrofida) asosiy tugmalar, to'q ko'k (#13233F atrofida) banner/matn, yumaloq kartalar, bir xil chiziqli ikonlar.

---

## Foydalanuvchining to'liq topshirig'i (asl matn)

USTA360 — UNIVERSAL QURILISH VA 3D ARXITEKTURA ILOVASI

1. Asosiy topshiriq
Mavjud loyiha sifatsiz va ko'plab muammolarga ega. Eski loyihani zaxiralab, yangi loyihani mutlaqo noldan yarat.
Eski, sifatsiz interfeys, ishlamaydigan funksiyalar, keraksiz kodlar va demo elementlardan foydalanma.
Yangi ilova nomi: USTA360
Ilova faqat Android APK shaklida ishlatish uchun yaratiladi. Oddiy veb-sayt emas, professional mobil ilova bo'lishi kerak.
Yuborilgan dizayn rasmlarini diqqat bilan o'rgan. Har bir ekran, tugma, menyu va keyingi sahifani bir-biriga bog'la. Rasmlardagi hisob-kitob natijalarini ko'r-ko'rona ko'chirma, formulalarni mustaqil tekshir.
Faqat dizayn yaratib to'xtama. Barcha asosiy funksiyalar real ishlasin.

2. Professional dizayn
- Asosiy ranglar: oq, sabzirang va to'q ko'k.
- Mukammal qora rejim.
- Zamonaviy professional logotip.
- Bir xil uslubdagi SVG ikonkalar.
- Qurilish materiallarining sifatli rasmlari.
- Realistik 3D uy modellari.
- Chiroyli sahifa almashish animatsiyalari.
- Tugmalar bosilgandagi animatsiyalar.
- Yuklanish animatsiyalari.
- Telefon vibratsiyasi bilan taktil effektlar.
- Skeleton loading.
- Android orqaga qaytish tugmasini to'g'ri boshqarish.
- Kichik va katta telefonlarga moslashish.
- O'zbek, rus va ingliz tillari.
- Interfeys sun'iy intellekt tomonidan shoshilinch yaratilgandek ko'rinmasin.

3. Ilovaga birinchi kirish
Professional Splash Screen yarat. USTA360 logotipi animatsiya bilan chiqsin.
Keyin tanishtiruv sahifalari:
1. Qurilish hisob-kitoblarini oson bajaring.
2. Orzuingizdagi uyni 3D shaklda yarating.
3. Kamera yordamida xonalarni skanerlang.
4. Qurilish xarajatlaringizni boshqaring.
Til tanlash imkoniyati bo'lsin.
Foydalanuvchi yo'nalishini tanlay olsin: Quruvchi yoki usta; Uy qurmoqchi bo'lgan inson; Arxitektor yoki dizayner; Remont qilayotgan inson.
Ro'yxatdan o'tmasdan ham asosiy offline funksiyalardan foydalanish mumkin bo'lsin.

4. Bosh sahifa
Yuqori qismda: USTA360 logotipi, Bildirishnomalar, Profil, Qidiruv, Kunduzgi va tungi rejim.
Katta banner: "Orzuingizdagi uyni loyihalang va quring!" — sifatli zamonaviy 3D uy rasmi va «Yangi loyiha» tugmasi.
Ikkita asosiy katta yo'nalish: Usta PRO (Qurilish, o'lchash va hisob-kitob); 3D Studio (Uy yaratish, loyihalash va dizayn).
Qo'shimcha vositalar: Smart Scan, AI Dizayner, AI Remont, Aqlli metr, Smeta, Materiallar, Ustalar markazi, Tayyor loyihalar.
Pastki navigatsiyada faqat 5 ta bo'lim: Bosh sahifa, Hisoblash, 3D Studio, Loyihalar, Profil.

5. USTA PRO — Universal qurilish kalkulyatori
Kamida: 1 G'isht, 2 Gazoblok, 3 Penoblok, 4 Shlakoblok, 5 Beton hajmi, 6 Sement, 7 Qum, 8 Shag'al, 9 Kafel, 10 Laminat, 11 Parket, 12 Linoleum, 13 Bo'yoq, 14 Oboy, 15 Gipsokarton, 16 Suvoq, 17 Shpaklyovka, 18 Tom qoplamasi, 19 Issiqlik izolyatsiyasi, 20 Poydevor hajmi, 21 Devor maydoni, 22 Pol maydoni, 23 Shift maydoni, 24 Xona hajmi, 25 Yer maydoni, 26 Panjara uzunligi, 27 Plintus, 28 Quvur uzunligi, 29 Kvadrat metr, 30 Kub metr, 31 Perimetr, 32 Material narxi, 33 Ustaning ish haqi, 34 Transport xarajatlari, 35 O'lchov birliklarini almashtirish.
Har bir kalkulyator o'zining alohida ikonka, rasm, ma'lumot kiritish va natija sahifasiga ega bo'lsin.
G'isht kalkulyatori parametrlari: devor uzunligi, balandligi, qalinligi; g'isht uzunligi, kengligi, balandligi; chok qalinligi; eshiklar soni va o'lchami; derazalar soni va o'lchami; qo'shimcha zaxira foizi; bitta g'isht narxi.
Natija: umumiy devor maydoni, sof devor maydoni, taxminiy g'isht soni, zaxira miqdori, umumiy narx, hisoblash formulasi, ishlatilgan parametrlar.
Natija tugmalari: Saqlash, PDF chiqarish, Smetaga qo'shish, Ulashish, Qayta hisoblash.
Boshqa kalkulyatorlar ham haqiqiy matematik formulalar bilan ishlasin. Manfiy qiymatlar, bo'sh maydonlar, noto'g'ri birliklar, nolga bo'lish xatolarini nazorat qil.
Konstruktiv xavfsizlik, yuk ko'tarish, poydevor mustahkamligi, elektr va gaz tizimlari bo'yicha ilova tasdiqlangan muhandislik loyihasini almashtirmasin.

6. Aqlli metr — kamera orqali o'lchash
Android kamerasi va mos qurilmalarda ARCore. Masofa, devor uzunligi/balandligi, xona kengligi/maydoni/hajmi, eshik va deraza o'lchami, bir nechta nuqtalar orasidagi masofa.
Kamera ekranida o'lchov chiziqlari va metr qiymatlari. O'lchovlarni saqlash, nomlash, loyihaga biriktirish.
ARCore ishlamaydigan telefonlarda qo'lda o'lcham kiritish rejimi. Taxminiy aniqlikni ko'rsat; yakuniy o'lchovlarni haqiqiy metr bilan tekshirish kerakligi yozilsin.

7. 3D STUDIO — Haqiqiy interaktiv 3D muharrir (oddiy rasmni 3D deb ko'rsatma).
Noldan uy yaratish, tayyor loyiha tanlash, 2D reja chizish, 2D/3D o'tish, bir nechta qavat, xonalar qo'shish, devor chizish, devorlarni surish, o'lchamlarni o'zgartirish, eshik va deraza qo'shish, zinapoya, balkon, tom shakli, hovli, garaj, bog', basseyn, panjara.
3D boshqaruv: barmoq bilan aylantirish, ikki barmoq bilan kattalashtirish, kamerani surish, 360°, obyekt tanlash/ko'chirish/aylantirish, nusxalash, o'chirish, Undo/Redo, avtomatik saqlash, qavatlar orasida o'tish, devorlarni vaqtincha yashirish, yuqoridan / ichkaridan / tashqaridan ko'rish.

8. 3D materiallar va mebellar kutubxonasi (haqiqiy 3D obyektlar, kengaytiriladigan).
Kategoriyalar: divanlar, kreslolar, stollar, stullar, karavotlar, shkaflar, oshxona mebellari, televizorlar, muzlatkichlar, konditsionerlar, yoritgichlar, pardalar, gilamlar, gullar, hammom jihozlari, daraxtlar, hovli jihozlari.
Materiallar: g'isht, yog'och, beton, marmar, granit, kafel, laminat, oboy, shisha, metall, tom qoplamalari.
Tanlanganda darhol 3D modelda aks etsin. Sifatli, optimallashtirilgan va foydalanish huquqi mavjud obyektlar.

9. Virtual sayr va video
Birinchi shaxs ko'rinishi, virtual joystick, xonalar bo'ylab yurish, kamera yo'nalishi, kunduzgi/tungi ko'rinish, yoritish, quyosh nuri simulyatsiyasi, 360° panorama, skrinshot, kamera harakatlarini yozish, MP4 eksport (480p/720p/1080p qurilmaga qarab). Galereyaga saqlash va ulashish. Video eksport haqiqiy ishlasin.

10. SMART SCAN — video orqali 3D model
Ikki tugma: Video olish, Tayyor video yuklash.
Bosqichlar: format tekshiruvi → kadrlar ajratish → tasvir tahlili → xona geometriyasi → devor/pol/shift → 3D model → masshtab (ma'lum o'lchov yoki AR) → natija.
Natija: interaktiv 3D model, xona o'lchamlari, taxminiy maydon, devorlarni tahrirlash, mebel qo'shish, materiallarni o'zgartirish, 3D Studio'da ochish, loyihaga saqlash.
Fotogrammetriya yoki mos 3D rekonstruksiya; zarur bo'lsa backend va GPU server integratsiyasi.
Ko'rinmagan joylarni skanerlangan deb ko'rsatma; aniqlanmagan geometriyani belgilab, qo'lda tuzatish imkonini ber.
Soxta foizlar, demo 3D natijalar, ishlamaydigan AI tugmalari YO'Q. Serverga yuborishdan oldin rozilik; yuklangan videoni o'chirish imkoniyati.

11. AI ARXITEKTOR
Matnli tavsif (masalan, "150 m², ikki qavatli, 5 xonali, balkonli, garajli, zamonaviy uy").
Taklif: bir nechta konseptual dizayn, xonalar joylashuvi, 2D reja, tashqi ko'rinish, ichki dizayn, ranglar, materiallar ro'yxati, taxminiy smeta.
Natija tahrirlanadigan 3D loyihaga aylantirilsin. AI rasmi 3D model sifatida ko'rsatilmasin. Muhandis tasdiqlagan chizma hisoblanmasin.

12. AI REMONT
Xona rasmini olish/yuklash. Uslublar: zamonaviy, minimalizm, klassik, loft, skandinaviya, milliy, ekonom, hashamatli.
AI yangi interyer variantlari; oldin/keyin suriladigan taqqoslash; saqlash, ulashish, loyiha sifatida yaratish.

13. SMETA
Materiallar, soni, birlik narxi, ish haqi, transport, yetkazib berish, qo'shimcha xarajatlar, rejalashtirilgan budjet, sarflangan, qolgan.
Qo'shish/tahrirlash/o'chirish. Grafik va diagrammalar. So'mda. PDF va Excel eksport.

14. 3D Studio va kalkulyatorlarni birlashtirish
3D modelning haqiqiy geometriyasidan: devorlar maydoni, eshik/deraza maydoni, g'isht miqdori, pol qoplamasi, bo'yoq sarfi, tom maydoni, materiallar xarajati. Model o'zgarsa hisob yangilansin. Ma'lumot yetarli bo'lmasa so'ra.

15. Materiallar bozori
Rasm, nomi, o'lchami, narxi, birligi, ishlab chiqaruvchi, sotuvchi, narx yangilangan sana. Qidiruv, filter, kategoriyalar, narx taqqoslash.
Real sotuvchilar integratsiyasi bo'lmasa — foydalanuvchi o'z materiallari va narxlarini kiritadi. Soxta do'kon va narxlar YO'Q.

16. Ustalar markazi
Quruvchi, g'isht teruvchi, suvoqchi, kafelchi, santexnik, elektrik, arxitektor, dizayner, bo'yoqchi, duradgor.
Profil: ismi, kasbi, tajriba, portfel, xizmat hududi, haqiqiy baholar, bog'lanish.
Faqat real ro'yxatdan o'tgan mutaxassislar. Soxta profil va reyting YO'Q.

17. Mening loyihalarim
Avtomatik saqlash. Rasm, nom, sana, maydon, qavatlar, 2D chizma, 3D model, videolar, hisob-kitoblar, smeta, materiallar, qurilish jarayoni.
Ochish, davom ettirish, nusxalash, arxivlash, o'chirish (tasdiqlash oynasi bilan).

18. Qurilish jarayoni
Bosqichlar: loyiha tayyorlash, yer ishlari, poydevor, devorlar, tom, eshik va derazalar, muhandislik tizimlari, ichki remont, tashqi bezatish, yakuniy tekshiruv.
Har bosqich: sana, vazifa, surat, xarajat, holat. Umumiy progress %.

19. Profil va sozlamalar
Profil rasmi, shaxsiy ma'lumotlar, mening loyihalarim, saqlangan hisob-kitoblar, saqlangan videolar, bildirishnomalar, til, qora rejim, o'lchov birliklari, valyuta, grafik sifati, offline rejim, zaxiralash, tiklash, maxfiylik, yordam markazi.

20. Animatsiyalar
Logotip, sahifa o'tishi, tugma bosilishi, natija raqamlari animatsiyasi, 2D→3D o'tish, material tanlash, 3D uy aylanishi, modal, pastki menyu, loyiha saqlanishi, haqiqiy yuklanish progressi. Telefonni sekinlashtirmasin.

21. Texnik arxitektura
Modulli. Tavsiya: Vite, TypeScript, Capacitor, Three.js, Android native, ARCore, SQLite, Python backend, OpenCV, fotogrammetriya, AI API, Supabase yoki boshqa backend. Muqobillar mumkin.
Bitta ulkan HTML fayl YO'Q. Har funksiya alohida modul. API kalitlari APK ichida YO'Q. Kamera/mikrofon/fayl ruxsatlari faqat kerak bo'lganda.

22. Optimallashtirish
Low/Medium/High grafik rejimlari, 3D siqish, tekstura optimallashtirish, lazy loading, kam xotira, katta videolarni samarali qayta ishlash, offline kalkulyatorlar, offline loyihalar, internet uzilganda tushunarli xabarlar.

23. Qat'iy talablar
Demo yo'q. Ishlamaydigan tugma yo'q. Soxta AI yo'q. Soxta 3D natija yo'q. Soxta baza yo'q. Tasodifiy raqamli hisob yo'q. Funksiyalar bir-biriga bog'langan. Rasmlarni shunchaki fon qilmaslik. Ishlamaydigan funksiyani tayyor demaslik. Tashqi servis/kalit/server yetishmasa — aniq ko'rsat va integratsiya yo'riqnomasini yoz. Barcha ma'lumotlar kerakli joyda saqlansin.

24. Testlash
Kalkulyator formulalari, natija aniqligi, 3D boshqaruv, material almashtirish, kamera ruxsatlari, video yuklash, 3D rekonstruksiya, video eksport, PDF/Excel eksport, loyiha saqlash, qayta ochish, internet uzilishi, qora rejim, til almashtirish, Android orqaga tugmasi, turli ekran o'lchamlari. Xatolarni tuzat va qayta test qil.

25. Yakuniy natija
To'liq yangi kod, Android APK, o'rnatish yo'riqnomasi, backend konfiguratsiyasi, test natijalari, ishlayotgan funksiyalar ro'yxati, tashqi integratsiya talab qiladigan funksiyalar ro'yxati.

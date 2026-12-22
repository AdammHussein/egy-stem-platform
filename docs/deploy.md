# رفع المنصة أونلاين (Deploy)

الخطوات دي بتتعمل مرة واحدة. كل حاجة هنا على باقات مجانية أو قريبة من المجانية، والتكلفة مكتوبة جنب كل خدمة.

| الخدمة | بنستخدمها في إيه | التكلفة المتوقعة |
|---|---|---|
| Firebase (Blaze) | الدخول، قاعدة البيانات، الـ Functions، استضافة الموقع | **$0** في الاستخدام ده (جوه الحصة المجانية). Blaze محتاج كارت بس. |
| Cloudflare R2 | تخزين الفيديوهات المشفّرة | حوالي **$0.66 في الشهر** (`npm run cost`). مفيش رسوم على المشاهدة. |
| YouTube Live | الحصص اللايف | **$0** |
| GitHub | الكود + الاختبارات التلقائية | **$0** (مستودع خاص، 2000 دقيقة اختبارات في الشهر) |

> حط حد للميزانية في Google Cloud (Billing > Budgets) على **$5 في الشهر** عشان يجيلك إيميل لو حصل أي حاجة غريبة.

## 1. Firebase

1. من [console.firebase.google.com](https://console.firebase.google.com) افتح مشروع `egy-stem` وحوّله لباقة **Blaze**.
2. فعّل **Authentication > Email/Password**.
3. فعّل **Firestore** (اختار `eur3` أو أقرب منطقة).
4. من الترمينال، جوه فولدر المشروع:
   ```powershell
   npx firebase login
   ```
   ```powershell
   npx firebase use egy-stem
   ```

## 2. الإعدادات (مش بتترفع على GitHub)

1. انسخ `web/.env.example` لـ `web/.env.production.local` وحط فيه بيانات Firebase من **Project settings > Your apps** (الـ `appId` لازم يكون الحقيقي).
2. انسخ `functions/.env.example` لـ `functions/.env`. سيب `AI_PROVIDER=stub` دلوقتي (مجاني).

## 3. Cloudflare R2 (الفيديوهات)

1. من لوحة Cloudflare: **R2 > Create bucket** باسم `egy-stem-videos`.
2. **Settings > Custom domain**: اربطه بـ `videos.egystem.com` (أو أي دومين عندك). لو لسه مفيش دومين، استخدم الـ `r2.dev` المؤقت.
3. **Settings > CORS policy**:
   ```json
   [{ "AllowedOrigins": ["https://egy-stem.web.app"], "AllowedMethods": ["GET", "HEAD"], "AllowedHeaders": ["Range"], "MaxAgeSeconds": 86400 }]
   ```
   لما تضيف دومين للمنصة بعدين، زوّده في `AllowedOrigins`.
4. حط عنوان الفيديوهات في `VITE_VIDEO_BASE_URL` في `web/.env.production.local`.

## 4. الرفع

```powershell
npx firebase deploy
```

ده بيرفع الموقع والـ Functions والـ rules مع بعض. المنصة هتبقى على `https://egy-stem.web.app`.

## 5. أول أدمن

1. اعمل حساب عادي من الموقع.
2. نزّل مفتاح Service Account من **Project settings > Service accounts > Generate new private key** واحفظه **برّه** فولدر المشروع.
3. ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\key.json"; node scripts/make-admin.mjs your@email.com --project egy-stem
   ```
4. اخرج وادخل تاني. من **Admin > Users** تقدر تعمل مدرّسين وأدمنز من غير السكريبت ده.

## 6. برنامج الويندوز (EGY STEM Player)

```powershell
npm --prefix desktop install; npm --prefix desktop run dist
```

الملف بيطلع في `desktop/dist/EGY-STEM-Player-Setup-1.0.0.exe`. ارفعه في **GitHub > Releases** وحط اللينك في الموقع.

- البرنامج بيفتح المنصة من العنوان اللي في `desktop/config.json`. لو غيّرت الدومين، غيّره هناك واعمل build جديد.
- البرنامج **مش موقّع** (Code signing)، فويندوز هيظهر تحذير SmartScreen أول مرة: الطالب يدوس **More info > Run anyway**. الشهادة بتتكلف حوالي $100–$300 في السنة، فممكن نأجلها.

## 7. إضافة دومين بعدين

1. **Firebase Hosting > Add custom domain** (مثلاً `learn.egystem.com`) وحط سجلات الـ DNS اللي هيطلبها.
2. زوّد الدومين في:
   - **Authentication > Settings > Authorized domains**
   - `ALLOWED_ORIGINS` في `functions/src/core.js`
   - CORS بتاع R2
   - `desktop/config.json` (وبعدين build جديد للبرنامج)
3. `npx firebase deploy` تاني.

## إضافة فيديو مسجّل

```powershell
node video/encode.mjs lesson1.mp4 arduino-kids-s1 --course arduino-kids --title "Blink an LED" --register
```
```powershell
rclone copy video/out/arduino-kids-s1 r2:egy-stem-videos/arduino-kids-s1
```

بعدها من **Teach > Sessions** اختار الفيديو للحصة. فولدر `video/keys/` بيفضل على جهازك بس.

## حصة لايف

1. ابدأ بث على YouTube Live واختار **Unlisted** (مش Public).
2. من **Teach > Sessions** افتح الحصة وحط ميعادها ولينك البث.
3. الطلاب المشتركين بس هيشوفوا البث جوه المنصة بعلامة مائية عليها اسمهم، والحضور بيتسجّل لوحده كل دقيقة.
4. بعد الحصة، نفس اللينك بيبقى هو التسجيل، وبيشتغل من برنامج الويندوز. ولحماية أقوى: نزّل التسجيل من YouTube Studio، شفّره بـ `encode.mjs`، واختاره لنفس الحصة.

> لينك YouTube Unlisted ممكن يتسرّب لو حد نسخه. عشان كده التسجيل الدائم بيبقى الفيديو المشفّر، مش لينك يوتيوب. ممكن تمسح البث من YouTube بعد ما ترفع النسخة المشفّرة.

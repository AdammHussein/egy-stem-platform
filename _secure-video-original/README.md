# نظام الفيديو المحمي (DIY) — EGY STEM

الفيديو بيتحوّل لقطع مشفّرة (AES-128) وبتتخزّن على Cloudflare R2 (البث مجاني).
مفتاح فك التشفير بتسلّمه دالة Firebase للطالب المشترك بس، والمشغّل بيحط علامة مائية باسم الطالب.

```
فيديو mp4 ──ffmpeg──▶ قطع مشفّرة ──rclone──▶ R2 (عام، بس القطع مشفّرة)
                          مفتاح ──▶ Firestore (videoKeys، ممنوع من الموقع)
الطالب ▶ المشغّل ▶ يجيب القطع من R2 ▶ يطلب المفتاح من getKey ▶ يتأكد (دخول + اشتراك + جهاز)
```

## محتويات المجلد

| الملف | الوظيفة |
|---|---|
| `encode/encode.sh` | تحويل الفيديو لـHLS مشفّر بجودتين (480p و720p) وتوليد المفتاح |
| `functions/index.js` | دالة `getKey` اللي بتسلّم المفتاح |
| `src/components/SecureVideoPlayer.jsx` + `src/styles/SecureVideoPlayer.css` | المشغّل والعلامة المائية |
| `firestore.rules.snippet` | قواعد Firestore الجديدة |

## الخطوات

### 1) Cloudflare R2
1. اعمل حساب Cloudflare وفعّل R2 (غالباً هيطلب كارت حتى للشريحة المجانية).
2. اعمل Bucket اسمه `egy-stem-videos`.
3. اربطه بدومين فرعي مثل `videos.yourdomain.com` (من Settings ▶ Custom Domains). ده بيتطلب إن الدومين يكون على Cloudflare DNS.
   - الرابط `r2.dev` المؤقت مناسب للتجربة بس، مش للإنتاج.
4. في Bucket ▶ Settings ▶ CORS حط:
   ```json
   [{
     "AllowedOrigins": ["https://egy-stem.web.app", "http://localhost:5173"],
     "AllowedMethods": ["GET", "HEAD"],
     "AllowedHeaders": ["*"],
     "MaxAgeSeconds": 3600
   }]
   ```
5. اعمل R2 API Token (صلاحية Object Read & Write) وظبّط **rclone** بالشكل ده (`rclone config` أو ملف `rclone.conf`):
   ```ini
   [r2]
   type = s3
   provider = Cloudflare
   access_key_id = <ACCESS_KEY>
   secret_access_key = <SECRET_KEY>
   endpoint = https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   acl = private
   ```

### 2) دالة المفتاح على Firebase
1. الدوال بتحتاج خطة Blaze (دفع حسب الاستخدام). الاستهلاك هنا صغير جداً، بس راجع الشريحة المجانية الحالية قبل ما تعتمد.
2. من مجلد مشروعك: `firebase init functions` (اختار JavaScript)، وبعدين **استبدل** `functions/index.js` بالملف اللي هنا.
3. في أول الملف عدّل `ALLOWED_ORIGINS` (دومين موقعك) و`MAX_DEVICES` (عدد الأجهزة).
4. `firebase deploy --only functions`
5. **خلّي الرابط ثابت** (مهم): الرابط بيتكتب جوه ملفات الفيديو، فلو اتغيّر هتضطر تعيد التحويل. أضمن طريقة إنك تستخدم Hosting rewrite في `firebase.json`:
   ```json
   "hosting": {
     "rewrites": [{ "source": "/getKey", "function": { "functionId": "getKey", "region": "us-central1" } }]
   }
   ```
   وبعدين `firebase deploy --only hosting`، ويبقى رابط المفتاح: `https://egy-stem.web.app/getKey`.

### 3) Firestore
- ادمج `firestore.rules.snippet` مع قواعدك الحالية.
- **مهم جداً:** الاشتراك لازم يتسجّل في `enrollments/{uid}_{courseId}` من عندك أو من الباك إند بعد الدفع، مش من زرار Enroll في الموقع. زرار Enroll الحالي بيكتب في `users`، والطالب يقدر يضيف نفسه في أي كورس، فمينفعش يتبني عليه صلاحية مشاهدة.

### 4) تحويل ورفع فيديو
```bash
cd encode
./encode.sh lesson1.mp4 arduino-s1 https://egy-stem.web.app/getKey
rclone copy out/arduino-s1 r2:egy-stem-videos/arduino-s1
```
السكريبت في الآخر بيطبع لك الـ`keyHex`. في Firestore (من الكونسول) اعمل مستندين:
- `videoKeys/arduino-s1` ← `{ keyHex: "<القيمة المطبوعة>" }`
- `videos/arduino-s1` ← `{ courseId: "arduino", title: "Arduino - الجلسة 1" }`

وبعدين اعمل اشتراك تجريبي لحسابك: `enrollments/<uid>_arduino` ← `{ uid: "<uid>", courseId: "arduino", active: true }`.

> مجلد `keys/` فيه المفاتيح السرية، متترفعش على R2 ولا على Git (موجود في `.gitignore`).

### 5) الموقع (React)
```bash
npm install hls.js
```
- انسخ `SecureVideoPlayer.jsx` إلى `src/components/` و`SecureVideoPlayer.css` إلى `src/styles/`.
- ملف `.env`:
  ```
  VITE_VIDEO_BASE_URL=https://videos.yourdomain.com
  VITE_KEY_ENDPOINT=https://egy-stem.web.app/getKey
  ```
- استخدمه في صفحة (مثلاً `/watch/:videoId`):
  ```jsx
  <SecureVideoPlayer
    videoId="arduino-s1"
    watermark={`${auth.currentUser.email} • ${auth.currentUser.uid.slice(0, 6)}`}
  />
  ```

### 6) الاختبار (لازم تعمله قبل ما تطلق)
- حساب مشترك ▶ الفيديو يشتغل.
- حساب مش مشترك ▶ رسالة "مش مشترك".
- أكتر من جهازين على نفس الحساب ▶ الجهاز التالت يتمنع (لو عايز تفتحه من جديد امسح `devices/<uid>` من Firestore).
- جرّب على **iPhone فعلي**: hls.js بيشتغل على iOS الأحدث، بس مش متأكد من الإصدارات الأقدم، فاختبر على أجهزة الطلاب.
- ملء الشاشة على الموبايل: على iPhone الزرار ممكن ميظهرش العلامة المائية، لأن iOS بيفتح الفيديو وحده.

## التكلفة (تقديري)
- R2: التخزين حوالي 0.015$ للجيجا في الشهر (أول 10 جيجا مجانية)، والبث مجاني. مع 50 ساعة فيديو، يعني **حوالي 10$ في السنة**.
- الدالة: الاستهلاك صغير جداً (طلب واحد لكل فيديو لكل طالب).
- **الإجمالي المتوقع: أقل بكتير من 200$ في السنة**، من غير سعر الدومين لو لسه مش عندك.

## حدود الحماية (اقرأها)
- التشفير بيمنع التحميل السهل ونسخ القطع، لكن مش DRM حقيقي. شخص تقني يقدر يطلّع المفتاح من طلب الشبكة بعد ما يسجّل دخول بحساب مشترك.
- **مش بيمنع تسجيل الشاشة ولا السكرين شوت ولا التصوير بالموبايل.**
- العلامة المائية والفحص بتاعها (إيقاف الفيديو لو اتشالت) ردع للطالب العادي، ومتخصص ممكن يتخطاها.
- القوة الحقيقية هنا: **اسم الطالب على الفيديو + حد الأجهزة + إنك تعرف مين سرّب**.
- لو ظهر تسريب متكرر، انقل الفيديوهات الحساسة بس لخدمة DRM مدفوعة.

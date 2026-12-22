# جرّب فيديو محمي على جهازك (من غير إنترنت ولا كارت)

كل ده بيشتغل على جهازك بس: قاعدة البيانات والسيرفر نسخة محلية (Emulators)، والفيديوهات بيقدّمها سيرفر صغير بدل Cloudflare R2.

## مرة واحدة بس
- ffmpeg متسطّب (`winget install Gyan.FFmpeg`).
- افتح PowerShell جديد بعد التسطيب عشان يلاقيه.

## كل مرة تجرّب: 3 نوافذ PowerShell

في كل نافذة الأول:
```powershell
$env:Path = "C:\Users\midoh\tools\node;C:\Users\midoh\tools\jdk21\bin;" + $env:Path; $env:JAVA_HOME = "C:\Users\midoh\tools\jdk21"; cd "C:\Users\midoh\OneDrive\Documents\Default Project\egy-stem-platform"
```

**النافذة 1: قاعدة البيانات والسيرفر**
```powershell
npm run emulators
```
استنى لحد ما يكتب `All emulators ready`. وبعدين في نافذة تانية مرة واحدة: `node scripts/seed.mjs` (بيحط بيانات تجريبية).

**النافذة 2: سيرفر الفيديوهات (بدل R2)**
```powershell
node scripts/serve-videos.mjs
```

**النافذة 3: الموقع**
```powershell
npm --prefix web run dev
```
وافتح http://localhost:5173

## ارفع فيديو
1. شفّر الفيديو وسجّله (غيّر المسار واسم الحصة):
   ```powershell
   $env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080"
   node video/encode.mjs "C:\path\to\lesson.mp4" arduino-kids-s1 --course arduino-kids --title "Meet the Arduino" --register
   ```
   - `arduino-kids-s1` اسم الفيديو: حروف إنجليزي وأرقام وشَرطة بس.
   - ساعة فيديو بتاخد تقريباً 10–20 دقيقة تشفير.
   - الناتج: `video/out/<الاسم>/` (ده اللي يترفع، ومفيهوش المفتاح) و`video/keys/<الاسم>.key` (المفتاح: ما يترفعش أبداً).
2. ادخل كمدرّس: `teacher@egystem.test` / `egystem-demo-123`
3. **Teach > الكورس > Sessions**، دوس القلم جنب الحصة، واختار الفيديو من **Video**، و**Save**.
4. اخرج وادخل كطالب: `student@egystem.test` / `egystem-demo-123`، وافتح الحصة.

## اللي المفروض تشوفه
- الفيديو شغال وعليه اسم الطالب بيتحرك.
- مفيش زرار تحميل ولا Picture-in-Picture.
- لو مسحت العلامة المائية من أدوات المطوّر (F12)، الفيديو بيقف.
- الطالب التاني `student2@egystem.test` (مش مشترك) مش بيشغّل الفيديو.
- لو فتحت بنفس الحساب من متصفح تالت مختلف، بيترفض (الحد جهازين).

## لما المنصة تبقى أونلاين
نفس الخطوة 1 بس على المشروع الحقيقي، وبعدها ترفع فولدر `video/out/<الاسم>` على R2. التفاصيل في `docs/deploy.md`.

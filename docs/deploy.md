# رفع المنصة أونلاين (Deploy)

المنصة كلها شغالة **من غير كارت ومن غير باقة Blaze**.

| الخدمة | بنستخدمها في إيه | التكلفة |
|---|---|---|
| Firebase (باقة Spark المجانية) | الدخول وقاعدة البيانات | **$0** |
| GitHub Pages | الموقع والاختبارات التلقائية | **$0** |
| YouTube (Unlisted) | الفيديوهات واللايف | **$0** |
| Cloudflare Workers (اختياري) | المساعد الذكي بالذكاء الاصطناعي | **$0**، ولما الحصة المجانية تخلص بيقف ومفيش فاتورة |

## 1. تحديث الموقع

أي تعديل يترفع على فرع `main` بينزل على الموقع لوحده بعد ما الاختبارات تنجح.

## 2. تحديث قواعد قاعدة البيانات

لازم بعد أي تعديل في `firestore.rules` أو `firestore.indexes.json`:

```powershell
npx firebase deploy --only firestore --project egy-stem
```

## 3. أول أدمن

الخطوات في [user-guide.md](user-guide.md). بعد كده الأدمن بيعيّن الباقي من الموقع.

## 4. تشغيل المساعد بالذكاء الاصطناعي (اختياري)

من غير الخطوة دي المساعد شغال وبيجاوب من شرح الكورس اللي بتحطه في **التدريس > محتوى المساعد**. الخطوة دي بتخليه يشرح بأسلوبه.

1. اعمل حساب مجاني على [dash.cloudflare.com](https://dash.cloudflare.com/sign-up).
2. من فولدر المشروع:
   ```powershell
   npm --prefix worker install
   ```
   ```powershell
   npm --prefix worker run login
   ```
   ```powershell
   npm --prefix worker run deploy
   ```
3. هيطلعلك لينك آخره `workers.dev`. حطه على GitHub في **Settings > Secrets and variables > Actions > Variables** باسم `VITE_AI_URL`.
4. من **Actions > Pages** دوس **Run workflow**.

الحصة المجانية بتكفي تقريباً 400 إجابة في اليوم لكل الطلاب مع بعض، وكل طالب له 10 أسئلة في اليوم. ولما تخلص، المساعد بيرجع يجاوب من شرح الكورس لحد تاني يوم.

## 5. مشغّل الويندوز (EGY STEM Player)

```powershell
npm --prefix desktop install; npm --prefix desktop run dist
```

الملف بيطلع في `desktop/dist/EGY-STEM-Player-Setup.exe`. ارفعه في **GitHub > Releases** بنفس الاسم، وزرار التنزيل في الموقع بياخد آخر نسخة لوحده.

- المشغّل بيفتح الموقع من العنوان اللي في `desktop/config.json`. لو غيّرت الدومين، غيّره هناك واعمل نسخة جديدة.
- المشغّل **مش موقّع**، فالويندوز هيطلع تحذير أول مرة: **More info > Run anyway**. شهادة التوقيع بتتكلف حوالي $100–$300 في السنة.

## 6. إضافة دومين بعدين

زوّد الدومين في:
- **Firebase > Authentication > Settings > Authorized domains**
- `ALLOWED_ORIGINS` في `worker/wrangler.jsonc`
- `desktop/config.json`

## 7. الفيديوهات المتشفّرة وحد الجهازين (مؤجلة)

الكود جاهز ومتجرّب في `functions/` و`video/`، بس سيرفر المفاتيح محتاج باقة Blaze (كارت)، والتخزين محتاج Cloudflare R2 (حوالي $0.66 في الشهر). التجربة على جهازك من غير كارت: [try-a-video.md](try-a-video.md).

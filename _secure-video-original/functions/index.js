/**
 * getKey — بتسلّم مفتاح فك تشفير الفيديو للطالب المسموح له بس.
 *
 * الشروط:
 *  1) الطالب مسجّل دخول (Firebase ID token في header: Authorization: Bearer ...)
 *  2) الطالب مشترك في الكورس (مستند enrollments/{uid}_{courseId})
 *  3) الطالب ما عدّاش الحد الأقصى للأجهزة (MAX_DEVICES)
 *
 * الفيديو نفسه (القطع المشفّرة) بيتقدّم من Cloudflare R2 مباشرة،
 * فالدالة دي بتتنادى مرة واحدة بس عند بداية كل فيديو.
 */
const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

// ⚙️ عدّل القيم دي
const ALLOWED_ORIGINS = ["https://egy-stem.web.app", "http://localhost:5173"];
const MAX_DEVICES = 2;

async function hasAccess(uid, courseId) {
  const snap = await db.doc(`enrollments/${uid}_${courseId}`).get();
  if (!snap.exists) return false;
  const e = snap.data();
  if (e.active === false) return false;
  if (e.expiresAt && e.expiresAt.toMillis() < Date.now()) return false;
  return true;
}

async function registerDevice(uid, deviceId) {
  const ref = db.doc(`devices/${uid}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const ids = snap.exists ? snap.data().ids || [] : [];
    if (ids.includes(deviceId)) return true;
    if (ids.length >= MAX_DEVICES) return false;
    tx.set(ref, { ids: [...ids, deviceId] }, { merge: true });
    return true;
  });
}

exports.getKey = onRequest(
  { cors: ALLOWED_ORIGINS, region: "us-central1", maxInstances: 5 },
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    try {
      if (req.method !== "GET") return res.status(405).send("method not allowed");

      const videoId = String(req.query.v || "");
      if (!/^[a-zA-Z0-9-]{1,60}$/.test(videoId)) {
        return res.status(400).send("bad video id");
      }

      const deviceId = String(req.get("X-Device-Id") || "");
      if (!/^[a-zA-Z0-9-]{8,64}$/.test(deviceId)) {
        return res.status(400).send("device id missing");
      }

      // 1) تسجيل الدخول
      const match = (req.get("Authorization") || "").match(/^Bearer (.+)$/);
      if (!match) return res.status(401).send("login required");

      let decoded;
      try {
        decoded = await admin.auth().verifyIdToken(match[1]);
      } catch (e) {
        return res.status(401).send("invalid token");
      }
      const uid = decoded.uid;
      const isStaff = decoded.admin === true; // custom claim اختياري للمدرّسين

      // 2) الفيديو والمفتاح
      const [videoSnap, keySnap] = await Promise.all([
        db.doc(`videos/${videoId}`).get(),
        db.doc(`videoKeys/${videoId}`).get(),
      ]);
      if (!videoSnap.exists || !keySnap.exists) {
        return res.status(404).send("video not found");
      }

      // 3) الاشتراك
      if (!isStaff) {
        const courseId = String(videoSnap.data().courseId || "");
        if (!courseId || !(await hasAccess(uid, courseId))) {
          return res.status(403).send("not enrolled");
        }

        // 4) حد الأجهزة
        if (!(await registerDevice(uid, deviceId))) {
          return res.status(403).send("device limit reached");
        }
      }

      res.set("Content-Type", "application/octet-stream");
      return res.status(200).send(Buffer.from(keySnap.data().keyHex, "hex"));
    } catch (err) {
      logger.error("getKey failed", err);
      return res.status(500).send("server error");
    }
  }
);

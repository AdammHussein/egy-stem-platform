const admin = require("firebase-admin");

if (!admin.apps.length) admin.initializeApp();

const db = admin.firestore();
const { FieldValue, Timestamp } = require("firebase-admin/firestore");

const REGION = "us-central1";
const MAX_DEVICES = 2;

// Origins allowed to call the HTTP endpoints from a browser. The project's own Firebase Hosting
// addresses are derived from the project id, so moving to another Firebase project needs no edit here.
// Add a custom domain to this list when you connect one.
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || "";
const ALLOWED_ORIGINS = [
  ...(PROJECT_ID ? [`https://${PROJECT_ID}.web.app`, `https://${PROJECT_ID}.firebaseapp.com`] : []),
  "https://adammhussein.github.io", // GitHub Pages copy of the site
  "https://egystem.com",
  "https://www.egystem.com",
  "https://learn.egystem.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5000",
];

const ID_RE = /^[A-Za-z0-9-]{1,80}$/;
const DEVICE_RE = /^[A-Za-z0-9-]{8,64}$/;

function enrollmentId(uid, courseId) {
  return `${uid}_${courseId}`;
}

function isEnrollmentActive(data, now = Date.now()) {
  if (!data || data.active !== true) return false;
  if (data.expiresAt && data.expiresAt.toMillis() <= now) return false;
  return true;
}

async function hasActiveEnrollment(uid, courseId) {
  const snap = await db.doc(`enrollments/${enrollmentId(uid, courseId)}`).get();
  return snap.exists && isEnrollmentActive(snap.data());
}

async function teachesCourse(decoded, courseId) {
  if (decoded.role === "admin") return true;
  if (decoded.role !== "instructor") return false;
  const c = await db.doc(`courses/${courseId}`).get();
  return c.exists && (c.data().instructorIds || []).includes(decoded.uid);
}

/**
 * Registers a device for the student, enforcing MAX_DEVICES.
 * devices/{uid} = { list: { [deviceId]: { kind, firstSeen, lastSeen } } }
 * Legacy shape { ids: [...] } (from the first secure-video version) is migrated in place.
 * Returns { ok: true } or { ok: false, reason: "device-limit" }.
 */
async function registerDevice(uid, deviceId, kind = "web") {
  const ref = db.doc(`devices/${uid}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : {};
    const list = { ...(data.list || {}) };
    for (const legacyId of data.ids || []) {
      if (!list[legacyId]) list[legacyId] = { kind: "web", firstSeen: Timestamp.now(), lastSeen: Timestamp.now() };
    }
    const now = Timestamp.now();
    if (list[deviceId]) {
      // Only touch lastSeen once an hour to avoid a write on every key request.
      const last = list[deviceId].lastSeen?.toMillis?.() || 0;
      if (Date.now() - last > 60 * 60 * 1000 || data.ids) {
        list[deviceId] = { ...list[deviceId], lastSeen: now };
        tx.set(ref, { list, ids: FieldValue.delete() }, { merge: true });
      }
      return { ok: true };
    }
    if (Object.keys(list).length >= MAX_DEVICES) return { ok: false, reason: "device-limit" };
    list[deviceId] = { kind, firstSeen: now, lastSeen: now };
    tx.set(ref, { list, ids: FieldValue.delete() }, { merge: true });
    return { ok: true };
  });
}

/** Same order as firestore.rules: roles/{uid} (admin-written) wins over the token's claim. */
async function roleOf(uid, claim) {
  const r = await db.doc(`roles/${uid}`).get();
  if (!r.exists) return claim || "student";
  return r.data().disabled ? "disabled" : r.data().role;
}

async function verifyBearer(req) {
  const m = (req.get("Authorization") || "").match(/^Bearer (.+)$/);
  if (!m) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(m[1]);
    return { ...decoded, role: await roleOf(decoded.uid, decoded.role) };
  } catch {
    return null;
  }
}

async function audit(actorUid, action, details) {
  await db.collection("auditLog").add({ actorUid, action, details, at: FieldValue.serverTimestamp() });
}

module.exports = {
  admin,
  db,
  FieldValue,
  Timestamp,
  REGION,
  MAX_DEVICES,
  ALLOWED_ORIGINS,
  ID_RE,
  DEVICE_RE,
  enrollmentId,
  isEnrollmentActive,
  hasActiveEnrollment,
  teachesCourse,
  registerDevice,
  roleOf,
  verifyBearer,
  audit,
};

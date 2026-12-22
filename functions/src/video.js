/**
 * Protected video endpoints.
 *
 *  getKey     - web player (HLS AES-128). Returns the 16-byte key for one video.
 *  playerKey  - Desktop Player phase 2. Returns the AES-256 course key used for .egyv files.
 *  issueLicense / resetDevices - admin callables.
 *
 * Every key request checks: valid Firebase ID token -> active enrollment -> device limit (2).
 * Staff who teach the course skip enrollment + device checks.
 */
const crypto = require("node:crypto");
const { onRequest, onCall, HttpsError } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const {
  db, FieldValue, Timestamp, REGION, ALLOWED_ORIGINS, ID_RE, DEVICE_RE,
  hasActiveEnrollment, teachesCourse, registerDevice, roleOf, verifyBearer, audit,
} = require("./core");
const { LICENSE_SIGNING_KEY, licenseSecrets, readSecret } = require("./secrets");

const KEY_REQUESTS_PER_HOUR = 120;

/** Counts key requests per user per hour. Blocks scripted key harvesting. */
async function keyRateOk(uid) {
  const hour = Math.floor(Date.now() / 3_600_000);
  const ref = db.doc(`rateLimits/key_${uid}`);
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.exists ? s.data() : {};
    const count = d.hour === hour ? d.count || 0 : 0;
    if (count >= KEY_REQUESTS_PER_HOUR) return false;
    tx.set(ref, { hour, count: count + 1 });
    return true;
  });
}

/**
 * Shared access decision. Returns { status, message } on failure or { ok: true, decoded }.
 * Exported for unit tests.
 */
async function authorizeKeyRequest({ req, decoded, courseId, deviceId, kind }) {
  if (decoded === undefined) decoded = await verifyBearer(req);
  if (!decoded) return { status: 401, message: "login required" };

  if (decoded.role === "disabled") return { status: 403, message: "account disabled" };
  if (await teachesCourse(decoded, courseId)) return { ok: true, decoded, staff: true };

  if (!(await hasActiveEnrollment(decoded.uid, courseId))) {
    return { status: 403, message: "not enrolled" };
  }
  const dev = await registerDevice(decoded.uid, deviceId, kind);
  if (!dev.ok) return { status: 403, message: "device limit reached" };
  if (!(await keyRateOk(decoded.uid))) return { status: 429, message: "too many requests" };
  return { ok: true, decoded, staff: false };
}

exports.getKey = onRequest(
  { cors: ALLOWED_ORIGINS, region: REGION, maxInstances: 5, memory: "256MiB", concurrency: 40 },
  async (req, res) => {
    res.set("Cache-Control", "no-store, private");
    try {
      if (req.method !== "GET") return res.status(405).send("method not allowed");

      const videoId = String(req.query.v || "");
      if (!ID_RE.test(videoId)) return res.status(400).send("bad video id");

      const deviceId = String(req.get("X-Device-Id") || "");
      if (!DEVICE_RE.test(deviceId)) return res.status(400).send("device id missing");

      // Auth is checked before revealing whether a video exists.
      const decoded = await verifyBearer(req);
      if (!decoded) return res.status(401).send("login required");

      const [videoSnap, keySnap] = await Promise.all([
        db.doc(`videos/${videoId}`).get(),
        db.doc(`videoKeys/${videoId}`).get(),
      ]);
      if (!videoSnap.exists || !keySnap.exists) return res.status(404).send("video not found");

      const courseId = String(videoSnap.data().courseId || "");
      if (!courseId) return res.status(404).send("video not found");

      // Informational only (shown to admins in the device list); the limit is the same for both kinds.
      const kind = req.get("X-Device-Kind") === "desktop" ? "desktop" : "web";
      const r = await authorizeKeyRequest({ req, decoded, courseId, deviceId, kind });
      if (!r.ok) return res.status(r.status).send(r.message);

      res.set("Content-Type", "application/octet-stream");
      return res.status(200).send(Buffer.from(keySnap.data().keyHex, "hex"));
    } catch (err) {
      logger.error("getKey failed", err);
      return res.status(500).send("server error");
    }
  }
);

/**
 * Desktop Player (phase 2): POST /api/playerKey { courseId, deviceId }
 * deviceId is the Player's hardware-bound device hash (same one it puts into .egylic files).
 * Response: { keyB64, watermark, expiresAt } - the Player keeps the key in memory only.
 */
exports.playerKey = onRequest(
  { region: REGION, maxInstances: 3, memory: "256MiB" },
  async (req, res) => {
    res.set("Cache-Control", "no-store, private");
    try {
      if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
      const { courseId, deviceId } = req.body || {};
      if (!ID_RE.test(String(courseId || ""))) return res.status(400).json({ error: "bad course id" });
      if (!DEVICE_RE.test(String(deviceId || ""))) return res.status(400).json({ error: "bad device id" });

      const r = await authorizeKeyRequest({ req, courseId, deviceId, kind: "desktop" });
      if (!r.ok) return res.status(r.status).json({ error: r.message });

      const keySnap = await db.doc(`courseKeys/${courseId}`).get();
      if (!keySnap.exists) return res.status(404).json({ error: "course has no desktop key" });

      const user = await db.doc(`users/${r.decoded.uid}`).get();
      const name = user.exists ? user.data().name : "";
      return res.status(200).json({
        keyB64: Buffer.from(keySnap.data().keyHex, "hex").toString("base64"),
        watermark: `${name} · ${r.decoded.uid.slice(0, 6)}`,
        // The Player must re-request after this time (re-checks enrollment + device).
        expiresAt: Date.now() + 6 * 60 * 60 * 1000,
      });
    } catch (err) {
      logger.error("playerKey failed", err);
      return res.status(500).json({ error: "server error" });
    }
  }
);

async function requireAdmin(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "login required");
  if ((await roleOf(request.auth.uid, request.auth.token.role)) !== "admin") throw new HttpsError("permission-denied", "admin only");
  return request.auth.uid;
}

/** Admin: remove one device (or all) so the student can register a new one. */
exports.resetDevices = onCall({ region: REGION }, async (request) => {
  const actor = await requireAdmin(request);
  const { uid, deviceId } = request.data || {};
  if (typeof uid !== "string" || !uid) throw new HttpsError("invalid-argument", "uid required");
  const ref = db.doc(`devices/${uid}`);
  if (deviceId) {
    await ref.set({ list: { [deviceId]: FieldValue.delete() } }, { merge: true });
  } else {
    await ref.delete();
  }
  await audit(actor, "resetDevices", { uid, deviceId: deviceId || "all" });
  return { ok: true };
});

/** Admin: list a student's registered devices (devices/ is not client-readable). */
exports.listDevices = onCall({ region: REGION }, async (request) => {
  await requireAdmin(request);
  const uid = String(request.data?.uid || "");
  const snap = await db.doc(`devices/${uid}`).get();
  const list = snap.exists ? snap.data().list || {} : {};
  return Object.entries(list).map(([id, d]) => ({
    id,
    kind: d.kind || "web",
    firstSeen: d.firstSeen?.toMillis?.() || null,
    lastSeen: d.lastSeen?.toMillis?.() || null,
  }));
});

/**
 * Admin: issue a device-bound Desktop Player license, signed with Ed25519.
 * The license JSON matches what Studio puts in a .egylic file; the Player verifies the signature
 * with the public key baked into it. See docs/desktop-player-api.md.
 */
function signLicense(payload, privateKeyPem) {
  const body = Buffer.from(JSON.stringify(payload));
  const sig = crypto.sign(null, body, crypto.createPrivateKey(privateKeyPem));
  return { v: 1, payload: body.toString("base64"), sig: sig.toString("base64") };
}
exports.signLicense = signLicense;

exports.issueLicense = onCall({ region: REGION, secrets: licenseSecrets() }, async (request) => {
  const actor = await requireAdmin(request);
  const { uid, courseId, deviceId, days } = request.data || {};
  if (typeof uid !== "string" || !uid) throw new HttpsError("invalid-argument", "uid required");
  if (!ID_RE.test(String(courseId || ""))) throw new HttpsError("invalid-argument", "bad course id");
  if (!DEVICE_RE.test(String(deviceId || ""))) throw new HttpsError("invalid-argument", "bad device id");

  const pem = readSecret(LICENSE_SIGNING_KEY);
  if (!pem) {
    throw new HttpsError("failed-precondition",
      "License signing is not configured. Set LICENSES_ENABLED=true and the LICENSE_SIGNING_KEY secret.");
  }
  if (!(await hasActiveEnrollment(uid, courseId))) {
    throw new HttpsError("failed-precondition", "student is not actively enrolled in this course");
  }

  const user = await db.doc(`users/${uid}`).get();
  const now = Date.now();
  const payload = {
    licenseId: crypto.randomUUID(),
    uid,
    courseId,
    deviceId,
    watermark: `${user.exists ? user.data().name : ""} · ${uid.slice(0, 6)}`,
    issuedAt: now,
    expiresAt: Number(days) > 0 ? now + Number(days) * 86_400_000 : null,
  };
  const license = signLicense(payload, pem);
  await db.doc(`licenses/${payload.licenseId}`).set({
    ...payload,
    expiresAt: payload.expiresAt ? Timestamp.fromMillis(payload.expiresAt) : null,
    issuedAt: FieldValue.serverTimestamp(),
    issuedBy: actor,
  });
  await audit(actor, "issueLicense", { uid, courseId, deviceId, licenseId: payload.licenseId });
  return { fileName: `${courseId}-${uid.slice(0, 6)}.egylic`, license };
});

exports._test = { authorizeKeyRequest, keyRateOk };

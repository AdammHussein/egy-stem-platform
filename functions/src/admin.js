/**
 * Admin-only callables. Roles are Firebase Auth custom claims (source of truth) and are mirrored
 * to users/{uid}.role for display. Clients can never write either (see firestore.rules).
 */
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { admin, db, FieldValue, Timestamp, REGION, ROLES, ID_RE, enrollmentId, audit } = require("./core");

function requireAdmin(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "login required");
  if (request.auth.token.role !== "admin") throw new HttpsError("permission-denied", "admin only");
  return request.auth.uid;
}

function requireUid(v) {
  if (typeof v !== "string" || !/^[A-Za-z0-9]{6,128}$/.test(v)) throw new HttpsError("invalid-argument", "bad uid");
  return v;
}

exports.setRole = onCall({ region: REGION }, async (request) => {
  const actor = requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  const role = request.data?.role;
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "bad role");
  if (uid === actor && role !== "admin") {
    throw new HttpsError("failed-precondition", "you cannot remove your own admin role");
  }
  const user = await admin.auth().getUser(uid);
  await admin.auth().setCustomUserClaims(uid, { ...(user.customClaims || {}), role });
  // Forces the user's next token refresh to pick up the new claim.
  await admin.auth().revokeRefreshTokens(uid);
  await db.doc(`users/${uid}`).set({ role, roleUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await audit(actor, "setRole", { uid, role });
  return { ok: true };
});

/**
 * The ONLY way an enrollment is created or changed.
 * data: { uid, courseId, active, expiresAt?: millis|null, note? }
 */
exports.setEnrollment = onCall({ region: REGION }, async (request) => {
  const actor = requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  const courseId = String(request.data?.courseId || "");
  if (!ID_RE.test(courseId)) throw new HttpsError("invalid-argument", "bad course id");
  const active = request.data?.active === true;
  const exp = request.data?.expiresAt;
  if (exp != null && !(Number.isFinite(exp) && exp > 0)) throw new HttpsError("invalid-argument", "bad expiresAt");

  const [course] = await Promise.all([db.doc(`courses/${courseId}`).get(), admin.auth().getUser(uid)]);
  if (!course.exists) throw new HttpsError("not-found", "course not found");

  const id = enrollmentId(uid, courseId);
  const ref = db.doc(`enrollments/${id}`);
  const prev = await ref.get();
  await ref.set(
    {
      uid,
      courseId,
      active,
      expiresAt: exp ? Timestamp.fromMillis(exp) : null,
      note: typeof request.data?.note === "string" ? request.data.note.slice(0, 200) : null,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor,
      ...(prev.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    },
    { merge: true }
  );
  await db.doc(`enrollmentRequests/${id}`).delete().catch(() => {});
  if (active && !(prev.exists && prev.data().active)) {
    await db.collection("notifications").add({
      uid,
      type: "enrolled",
      courseId,
      title: { en: `You're in: ${course.data().title?.en || courseId}`, ar: `تم تفعيل اشتراكك: ${course.data().title?.ar || courseId}` },
      createdAt: FieldValue.serverTimestamp(),
      readAt: null,
    });
  }
  await audit(actor, "setEnrollment", { uid, courseId, active, expiresAt: exp || null });
  return { ok: true, id };
});

/** Admin confirms parental consent after contacting the parent (phone/WhatsApp). */
exports.reviewConsent = onCall({ region: REGION }, async (request) => {
  const actor = requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  const status = request.data?.status;
  if (!["verified", "rejected"].includes(status)) throw new HttpsError("invalid-argument", "bad status");
  const ref = db.doc(`consents/${uid}`);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "no consent request");
  await ref.update({ status, reviewedBy: actor, reviewedAt: FieldValue.serverTimestamp() });
  await audit(actor, "reviewConsent", { uid, status });
  return { ok: true };
});

/** Admin: find users by email (emails live in Auth, not Firestore, to minimise stored data). */
exports.findUsers = onCall({ region: REGION }, async (request) => {
  requireAdmin(request);
  const q = String(request.data?.query || "").trim().toLowerCase();
  const out = [];
  if (q.includes("@")) {
    try {
      const u = await admin.auth().getUserByEmail(q);
      out.push(u);
    } catch {
      /* not found */
    }
  } else {
    let page = await admin.auth().listUsers(1000);
    for (const u of page.users) {
      if (!q || (u.displayName || "").toLowerCase().includes(q) || (u.email || "").includes(q)) out.push(u);
      if (out.length >= 50) break;
    }
  }
  const profiles = await Promise.all(out.map((u) => db.doc(`users/${u.uid}`).get()));
  return out.map((u, i) => ({
    uid: u.uid,
    email: u.email || "",
    name: profiles[i].exists ? profiles[i].data().name : u.displayName || "",
    ageGroup: profiles[i].exists ? profiles[i].data().ageGroup || null : null,
    role: (u.customClaims && u.customClaims.role) || "student",
    disabled: u.disabled,
    lastSignIn: u.metadata.lastSignInTime || null,
  }));
});

exports.setUserDisabled = onCall({ region: REGION }, async (request) => {
  const actor = requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  if (uid === actor) throw new HttpsError("failed-precondition", "you cannot disable yourself");
  const disabled = request.data?.disabled === true;
  await admin.auth().updateUser(uid, { disabled });
  if (disabled) await admin.auth().revokeRefreshTokens(uid);
  await audit(actor, "setUserDisabled", { uid, disabled });
  return { ok: true };
});

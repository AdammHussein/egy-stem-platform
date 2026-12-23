import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc, Timestamp,
  updateDoc, where, writeBatch,
} from "firebase/firestore";
import { auth, db } from "./config";
import { isEnrollmentActive } from "../lib/data";
import { studentCode } from "../../../shared/logic/outreach.js";

// Staff actions, written straight to Firestore. firestore.rules decide who may do each one, so a
// student calling these from the browser console is refused by the database itself.

const me = () => auth.currentUser.uid;

function addAudit(batch, action, details) {
  batch.set(doc(collection(db, "auditLog")), { actorUid: me(), action, details, at: serverTimestamp() });
}

/** Admin: change a user's role or switch the account off. Takes effect at once, without signing in again. */
export async function setRole({ uid, role, disabled = false }) {
  const batch = writeBatch(db);
  batch.set(doc(db, "roles", uid), { role, disabled, updatedAt: serverTimestamp(), updatedBy: me() });
  addAudit(batch, "setRole", { uid, role, disabled });
  await batch.commit();
}

/**
 * Admin: everything about one staff member, saved together. courseIds: the courses an instructor teaches.
 * perms, hours and phone are described in firestore.rules (roles).
 */
export async function saveStaff({ uid, role, disabled = false, perms = {}, hours = null, phone = "", courseIds = [], courses = [] }) {
  const batch = writeBatch(db);
  batch.set(doc(db, "roles", uid), { role, disabled, perms, hours, phone, updatedAt: serverTimestamp(), updatedBy: me() });
  for (const c of courses) {
    const has = (c.instructorIds || []).includes(uid);
    const wants = role === "instructor" && courseIds.includes(c.id);
    if (has !== wants) batch.update(doc(db, "courses", c.id), { instructorIds: wants ? arrayUnion(uid) : arrayRemove(uid) });
  }
  addAudit(batch, "saveStaff", { uid, role, disabled, perms, hours });
  await batch.commit();
}

/** Admin: gives each of these students the next Student ID, unless they have one. The counter stops two admins giving the same number. */
export async function giveStudentCodes(uids) {
  const year = new Date().getFullYear();
  const counter = doc(db, "counters", `studentId-${year % 100}`);
  const given = {};
  for (let i = 0; i < uids.length; i += 100) {
    const part = uids.slice(i, i + 100);
    await runTransaction(db, async (tx) => {
      const refs = part.map((u) => doc(db, "studentIds", u));
      const [count, ...have] = await Promise.all([tx.get(counter), ...refs.map((r) => tx.get(r))]);
      let last = count.data()?.last || 0;
      const fresh = {};
      have.forEach((snap, k) => {
        if (snap.exists()) return;
        fresh[part[k]] = studentCode(year, ++last);
        tx.set(refs[k], { code: fresh[part[k]], createdAt: serverTimestamp() });
      });
      if (Object.keys(fresh).length) tx.set(counter, { last });
      Object.assign(given, fresh);
    });
  }
  return given;
}

/** Admin: refresh the copies of WhatsApp numbers that course instructors use for reminders. */
export async function savePhoneCopies(rows) {
  for (let i = 0; i < rows.length; i += 200) {
    const batch = writeBatch(db);
    rows.slice(i, i + 200).forEach((r) => batch.set(doc(db, "phones", `${r.uid}_${r.courseId}`), r));
    await batch.commit();
  }
}

export const saveTemplate = (id, f) =>
  setDoc(id ? doc(db, "templates", id) : doc(collection(db, "templates")), { name: f.name.trim(), channel: f.channel, subject: f.subject.trim(), body: f.body, updatedAt: serverTimestamp() });

/** status: "sent" or "failed" for email, "opened" for WhatsApp (the site can't see whether it was sent). */
export const logSend = ({ uid, channel, title, status, courseId = null }) =>
  addDoc(collection(db, "sendLog"), { uid, channel, title: title.slice(0, 200), status, courseId, by: me(), at: serverTimestamp() });

/** Admin: the only way a course opens for a student. expiresAt: millis or null. */
export async function setEnrollment({ uid, courseId, active, expiresAt = null, mode = null }) {
  const id = `${uid}_${courseId}`;
  const ref = doc(db, "enrollments", id);
  const [prev, course, contact] = await Promise.all([getDoc(ref), getDoc(doc(db, "courses", courseId)), getDoc(doc(db, "contacts", uid))]);
  const batch = writeBatch(db);
  batch.set(
    ref,
    {
      uid,
      courseId,
      active,
      ...(mode ? { mode } : {}),
      expiresAt: expiresAt ? Timestamp.fromMillis(expiresAt) : null,
      updatedAt: serverTimestamp(),
      updatedBy: me(),
      ...(prev.exists() ? {} : { createdAt: serverTimestamp() }),
    },
    { merge: true }
  );
  batch.delete(doc(db, "enrollmentRequests", id));
  if (active && !prev.data()?.active) {
    const title = course.data()?.title || {};
    batch.set(doc(collection(db, "notifications")), {
      uid,
      type: "enrolled",
      courseId,
      title: { en: `You're in: ${title.en || courseId}`, ar: `تم تفعيل اشتراكك: ${title.ar || courseId}` },
      createdAt: serverTimestamp(),
      readAt: null,
    });
  }
  if (active && contact.exists()) batch.set(doc(db, "phones", id), { uid, courseId, whatsapp: contact.data().whatsapp });
  addAudit(batch, "setEnrollment", { uid, courseId, active, expiresAt });
  await batch.commit();
  if (active) await giveStudentCodes([uid]);
}

/** Admin confirms (or rejects) parental consent after contacting the parent. */
export async function reviewConsent({ uid, status }) {
  const batch = writeBatch(db);
  batch.update(doc(db, "consents", uid), { status, reviewedBy: me(), reviewedAt: serverTimestamp() });
  addAudit(batch, "reviewConsent", { uid, status });
  await batch.commit();
}

/** Admin: everyone who signed up, newest first, with their role and staff settings. (Sign-in emails stay in Firebase Auth.) */
export async function listUsers() {
  const [users, roles] = await Promise.all([
    getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"), limit(1000))),
    getDocs(collection(db, "roles")),
  ]);
  const roleOf = Object.fromEntries(roles.docs.map((d) => [d.id, d.data()]));
  return users.docs.map((d) => {
    const u = d.data();
    const r = roleOf[d.id];
    return {
      uid: d.id, name: u.name || "", ageGroup: u.ageGroup || null, createdAt: u.createdAt,
      role: r?.role || u.role || "student", // u.role: accounts made admin by scripts/make-admin.mjs
      disabled: r?.disabled === true,
      perms: r?.perms || {}, hours: r?.hours || null, phone: r?.phone || "", locale: u.locale || "ar",
    };
  });
}

/** Student: their own details. The WhatsApp number is stored apart, because their mentor may see it. */
export async function saveMyInfo(uid, f) {
  const keys = ["nameAr", "nameEn", "email", "governorate", "school", "gradeLevel", "parentName", "parentPhone", "relation"];
  const mine = await getDocs(query(collection(db, "enrollments"), where("uid", "==", uid)));
  const batch = writeBatch(db);
  batch.set(doc(db, "studentInfo", uid), { ...Object.fromEntries(keys.map((k) => [k, f[k].trim()])), updatedAt: serverTimestamp() });
  batch.set(doc(db, "contacts", uid), { whatsapp: f.whatsapp.trim(), updatedAt: serverTimestamp() });
  mine.docs.map((d) => d.data()).filter((e) => isEnrollmentActive(e))
    .forEach((e) => batch.set(doc(db, "phones", `${uid}_${e.courseId}`), { uid, courseId: e.courseId, whatsapp: f.whatsapp.trim() }));
  await batch.commit();
}

/** Student: ask to join the team, or correct what they sent. */
export const saveApplication = (uid, application) =>
  setDoc(doc(db, "applications", uid), { ...application, updatedAt: serverTimestamp() });

/** Student: their opinion of a course. */
export const saveFeedback = ({ uid, courseId, rating, mode, text }) =>
  setDoc(doc(db, "feedback", `${courseId}_${uid}`), { uid, courseId, rating, mode, text, updatedAt: serverTimestamp() });

/** Course staff: correct one student's attendance. An empty status goes back to the automatic record. */
export async function saveAttendanceMark({ uid, sessionId, courseId, status }) {
  const ref = doc(db, "attendanceMarks", `${sessionId}_${uid}`);
  if (!status) return deleteDoc(ref);
  return setDoc(ref, { uid, sessionId, courseId, status, updatedAt: serverTimestamp(), updatedBy: me() });
}

export const saveScoring = (courseId, scoring) => updateDoc(doc(db, "courses", courseId), { scoring });

const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: me() });

/** Course staff: a student takes the course online, or in full with the workshop. */
export const setMode = ({ uid, courseId, mode }) => updateDoc(doc(db, "enrollments", `${uid}_${courseId}`), { mode, ...stamp() });

/** Course staff: task, workshop, quiz and project scores, and how the student takes the course. Scores show only when published. */
export async function saveCourseScores(data, mode = null) {
  const batch = writeBatch(db);
  batch.set(doc(db, "courseScores", `${data.courseId}_${data.uid}`), { ...data, ...stamp() });
  if (mode) batch.update(doc(db, "enrollments", `${data.uid}_${data.courseId}`), { mode, ...stamp() });
  await batch.commit();
}

/** Admin or the course's instructor: choose (or clear) a student's mentor in one course. */
export async function setMentor({ uid, courseId, mentorUid }) {
  const ref = doc(db, "mentoring", uid);
  const mentors = { ...((await getDoc(ref)).data()?.mentors || {}) };
  if (mentorUid) mentors[courseId] = mentorUid;
  else delete mentors[courseId];
  await setDoc(ref, { mentors, mentorUids: [...new Set(Object.values(mentors))], courseId, updatedAt: serverTimestamp(), updatedBy: me() });
}

/** Zaki or Farida. */
export const saveBuddy = (uid, buddy) => setDoc(doc(db, "users", uid), { buddy }, { merge: true });

/** Student settings. Turning the leaderboard off also takes the student's name off every board now. */
export async function saveLeaderboardChoice({ uid, nickname, optIn }) {
  await setDoc(doc(db, "users", uid), { nickname, leaderboardOptIn: optIn }, { merge: true });
  if (optIn) return;
  const mine = await getDocs(query(collection(db, "leaderboard"), where("uid", "==", uid)));
  await Promise.all(mine.docs.map((d) => deleteDoc(d.ref)));
}

/** Human-readable message for a failed action. */
export function errorMessage(err, t) {
  const map = {
    "permission-denied": t("err.permission"),
    unauthenticated: t("err.login"),
    unavailable: t("err.unavailable"),
    "not-found": t("err.notFound"),
  };
  return map[String(err?.code || "").replace("firestore/", "")] || t("err.generic");
}

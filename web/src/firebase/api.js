import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, deleteField, FieldPath,
} from "firebase/firestore";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth, db } from "./config";
import { INFO_KEYS } from "../lib/studentInfo";
import { isEnrollmentActive } from "../lib/data";
import { KINDS, joinDevices } from "../../../shared/logic/devices.js";
import { accountName } from "../../../shared/logic/names.js";
import { idStyle, inStyle, studentCode } from "../../../shared/logic/outreach.js";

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

/**
 * Admin: gives each of these students the next Student ID in the course's style, unless they have one. again: change the IDs
 * that are in another style too. Codes somebody already has are skipped, and the counter stops two admins giving the same one.
 */
export async function giveStudentCodes(uids, course = null, { again = false } = {}) {
  const style = idStyle(course, new Date().getFullYear());
  const counter = doc(db, "counters", style.counter);
  const lastOf = (snap) => snap.data()?.last ?? style.start - 1;
  const given = {};
  let queue = [...uids];
  let skip = 0;
  while (queue.length) {
    const part = queue.slice(0, 20);
    const last = lastOf(await getDoc(counter));
    const next = Array.from({ length: 30 }, (_, i) => last + 1 + skip + i);
    const taken = new Set((await getDocs(query(collection(db, "studentIds"), where("code", "in", next.map((n) => studentCode(style, n)))))).docs.map((d) => d.data().code));
    const free = next.filter((n) => !taken.has(studentCode(style, n)));
    if (!free.length) {
      skip += 30;
      continue;
    }
    const done = await runTransaction(db, async (tx) => {
      const refs = part.map((u) => doc(db, "studentIds", u));
      const [count, ...have] = await Promise.all([tx.get(counter), ...refs.map((r) => tx.get(r))]);
      if (lastOf(count) !== last) return null; // another admin was faster: look again
      const fresh = {};
      const left = [];
      let used = null;
      let k = 0;
      have.forEach((snap, i) => {
        const old = snap.data()?.code;
        if (old && (!again || inStyle(style, old))) return;
        if (k >= free.length) return void left.push(part[i]);
        used = free[k++];
        fresh[part[i]] = studentCode(style, used);
        tx.set(refs[i], { code: fresh[part[i]], createdAt: serverTimestamp() });
      });
      if (used !== null) tx.set(counter, { last: used });
      return { fresh, left };
    });
    if (!done) continue;
    skip = 0;
    Object.assign(given, done.fresh);
    queue = [...done.left, ...queue.slice(20)];
  }
  return given;
}

/** Admin: this course's students get IDs in its style, in the order they joined. Returns how many changed. */
export async function renumberCourse(courseId) {
  const [course, list] = await Promise.all([getDoc(doc(db, "courses", courseId)), getDocs(query(collection(db, "enrollments"), where("courseId", "==", courseId)))]);
  const uids = list.docs.map((d) => d.data()).filter((e) => isEnrollmentActive(e)).sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0)).map((e) => e.uid);
  const given = Object.keys(await giveStudentCodes(uids, course.data(), { again: true })).length;
  const batch = writeBatch(db);
  addAudit(batch, "renumberCourse", { courseId, given });
  await batch.commit();
  return given;
}

/** Does another student have this ID? */
export const codeTaken = async (code, uid) => (await getDocs(query(collection(db, "studentIds"), where("code", "==", code), limit(2)))).docs.some((d) => d.id !== uid);

/** Admin: students who joined before the site used English names. rows: [{ uid, name }] */
export const setAccountNames = (rows) => Promise.allSettled(rows.map((r) => updateDoc(doc(db, "users", r.uid), { name: r.name })));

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

/** A note about following a student up, for their mentor, the course's instructors and admins. day: "2027-01-09". */
export async function addFollowUp({ uid, courseId, kind, day, text }) {
  const name = (await getDoc(doc(db, "users", me()))).data().name;
  return addDoc(collection(db, "followUps"), { uid, courseId, kind, day, text, by: me(), name, createdAt: serverTimestamp() });
}
export const deleteFollowUp = (id) => deleteDoc(doc(db, "followUps", id));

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
  if (active) await giveStudentCodes([uid], course.data());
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

/** A student's details. The WhatsApp number is stored apart, because their mentor may see it. */
async function setInfo(batch, uid, f) {
  const keys = INFO_KEYS.filter((k) => k !== "whatsapp");
  const mine = await getDocs(query(collection(db, "enrollments"), where("uid", "==", uid)));
  batch.set(doc(db, "studentInfo", uid), { ...Object.fromEntries(keys.map((k) => [k, f[k].trim()])), updatedAt: serverTimestamp() });
  batch.set(doc(db, "contacts", uid), { whatsapp: f.whatsapp.trim(), updatedAt: serverTimestamp() });
  mine.docs.map((d) => d.data()).filter((e) => isEnrollmentActive(e))
    .forEach((e) => batch.set(doc(db, "phones", `${uid}_${e.courseId}`), { uid, courseId: e.courseId, whatsapp: f.whatsapp.trim() }));
}

/** Student: their own details. Their English name becomes the name everyone sees. */
export async function saveMyInfo(uid, f) {
  const batch = writeBatch(db);
  batch.update(doc(db, "users", uid), { name: accountName(f.nameEn) });
  await setInfo(batch, uid, f);
  await batch.commit();
}

/** Admin: correct a student's details. The log keeps which fields changed, never what they say. */
export async function saveStudentDetails(r, f, withInfo) {
  const batch = writeBatch(db);
  const account = { name: withInfo ? accountName(f.nameEn) : f.name.trim(), ...(f.ageGroup ? { ageGroup: f.ageGroup } : {}) };
  if (Object.keys(account).some((k) => account[k] !== r[k])) batch.update(doc(db, "users", r.uid), account);
  if (withInfo) await setInfo(batch, r.uid, f);
  if (f.code && f.code !== r.code) batch.set(doc(db, "studentIds", r.uid), { code: f.code, createdAt: serverTimestamp() });
  addAudit(batch, "editStudent", { uid: r.uid, fields: Object.keys(f).filter((k) => f[k].trim() !== (r[k] || "")) });
  await batch.commit();
}

/** Student: put this sign-in on their list of devices. Two devices joining at once can't both take the place. */
export const joinThisDevice = (uid, me) => runTransaction(db, async (tx) => {
  const ref = doc(db, "signIns", uid);
  const data = (await tx.get(ref)).data();
  const { next } = joinDevices(data, me);
  if (!next) return;
  for (const kind of KINDS) if (next[kind][me.sid]) next[kind][me.sid].seen = serverTimestamp();
  tx.set(ref, { ...next, out: data?.out || [], ...(data?.moves && { moves: data.moves }) });
});

/** Student: takes the place of the other device, which then logs out by itself. The rules allow it twice a week. */
export const moveToThisDevice = (uid, { sid, kind, id, name }) => runTransaction(db, async (tx) => {
  const ref = doc(db, "signIns", uid);
  const data = (await tx.get(ref)).data() || {};
  tx.set(ref, { web: {}, app: {}, [kind]: { [sid]: { id, name, seen: serverTimestamp() } }, out: data.out || [], moves: { last: serverTimestamp(), prev: data.moves?.last || null } });
});

/** Student: logging out frees this device's place. */
export const leaveThisDevice = (uid, { kind, sid }) => updateDoc(doc(db, "signIns", uid), new FieldPath(kind, sid), deleteField());

/** Admin: end these sign-ins. Each device logs out by itself, and courses stop opening on it at once. */
export const signOutDevices = (uid, sids) => runTransaction(db, async (tx) => {
  const ref = doc(db, "signIns", uid);
  const data = (await tx.get(ref)).data();
  if (!data) return;
  const keep = (group) => Object.fromEntries(Object.entries(group || {}).filter(([k]) => !sids.includes(k)));
  tx.set(ref, { web: keep(data.web), app: keep(data.app), out: [...new Set([...(data.out || []), ...sids])].slice(-50), ...(data.moves && { moves: data.moves }) });
  addAudit(tx, "signOutDevices", { uid, count: sids.length });
});

/** Admin: Firebase emails the student a link to choose a new password. Nobody ever sees the password itself. */
export async function sendPasswordLink({ uid, email, locale }) {
  auth.languageCode = locale;
  await sendPasswordResetEmail(auth, email);
  const batch = writeBatch(db);
  addAudit(batch, "passwordLink", { uid });
  await batch.commit();
}

/** Keeps the address someone signs in with where admins can find it, to send that link to the right place. Written once per device. */
export async function rememberLoginEmail(user) {
  const key = `loginEmail.${user.uid}`;
  if (!user.email || localStorage.getItem(key)) return;
  await setDoc(doc(db, "loginEmails", user.uid), { email: user.email });
  localStorage.setItem(key, "1"); // not the address itself: the computer may be shared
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

/** One line under a lecture. A reply from staff also tells the student who asked. */
export async function addComment({ session, name, text, staff, live, replyTo = null }) {
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "comments")), {
    sessionId: session.id, courseId: session.courseId, uid: me(), name: staff ? String(name || "") : String(name || "").split(" ")[0], staff, text, live,
    ...(replyTo ? { replyTo: replyTo.id } : {}), createdAt: serverTimestamp(),
  });
  if (staff && replyTo && !replyTo.staff) {
    batch.set(doc(collection(db, "notifications")), {
      uid: replyTo.uid, type: "reply", courseId: session.courseId, sessionId: session.id,
      body: { en: `“${replyTo.text}”\n${text}`, ar: `«${replyTo.text}»\n${text}` },
      title: { en: `Your instructor replied in "${session.title}"`, ar: `مدرّسك رد عليك في «${session.title}»` },
      createdAt: serverTimestamp(), readAt: null,
    });
  }
  await batch.commit();
}
export const deleteComment = (id) => deleteDoc(doc(db, "comments", id));
export const setCommentsOff = (sessionId, off) => updateDoc(doc(db, "sessions", sessionId), { commentsOff: off });

/**
 * Course staff: a quiz in three records, so its questions stay closed until a student starts, and its answers until
 * everybody is done. opens: the lecture that waits until this quiz is passed. opened: the ones that waited for it before.
 */
export async function saveQuiz({ id, courseId, title, slot, durationMin, openAt, dueAt, published, items, shuffle, review, pass, opens, opened = [], sessionId = null }) {
  const ref = id ? doc(db, "quizzes", id) : doc(collection(db, "quizzes"));
  const at = (ms) => (ms ? Timestamp.fromMillis(ms) : null);
  const batch = writeBatch(db);
  batch.set(ref, { courseId, title: title.trim(), slot, count: items.length, durationMin, openAt: at(openAt), dueAt: at(dueAt), published, shuffle, review, pass, sessionId, updatedAt: serverTimestamp() });
  batch.set(doc(db, "quizQuestions", ref.id), { courseId, items: items.map(({ q, options }) => ({ q: q.trim(), options: options.map((o) => o.trim()) })) });
  batch.set(doc(db, "quizKeys", ref.id), {
    courseId, answers: items.map((x) => x.answer ?? -1),
    right: Object.fromEntries(items.flatMap((x, i) => (x.answer === null || x.answer === undefined ? [] : [[i, x.answer]]))),
  });
  for (const s of opened) if (s !== opens) batch.update(doc(db, "sessions", s), { needsQuiz: null });
  if (opens) batch.update(doc(db, "sessions", opens), { needsQuiz: ref.id });
  await batch.commit();
  return ref.id;
}
/** Opens the lecture behind a must-pass quiz. A student's own is accepted only if their answers pass; staff can let anyone through. */
export const savePass = (quiz, uid) => setDoc(doc(db, "quizPasses", `${quiz.id}_${uid}`), { uid, quizId: quiz.id, courseId: quiz.courseId, by: me(), at: serverTimestamp() });

/** Course staff: puts quiz marks in their place in the score sheet. points: { uid: n }. Students see them once their scores are published. */
export async function saveQuizScores(courseId, slot, points) {
  const old = await getDocs(query(collection(db, "courseScores"), where("courseId", "==", courseId)));
  const by = Object.fromEntries(old.docs.map((d) => [d.data().uid, d.data()]));
  const all = Object.entries(points);
  for (let i = 0; i < all.length; i += 10) {
    await Promise.all(all.slice(i, i + 10).map(([uid, n]) => {
      const base = by[uid] || { uid, courseId, inWorkshop: false, workshop: null, workshopDays: [], tasks: [], project: null, projectBonus: null, published: false };
      const quizzes = Array.from({ length: Math.max(slot, base.quizzes?.length || 0) }, (_, k) => (k === slot - 1 ? n : base.quizzes?.[k] ?? null));
      return setDoc(doc(db, "courseScores", `${courseId}_${uid}`), { ...base, quizzes, ...stamp() });
    }));
  }
}

const OWN_RECORDS = ["studentInfo", "contacts", "loginEmails", "signIns", "studentIds", "mentoring", "consents", "activity", "applications", "staffSeen", "newsSeen"];
const OWN_LISTS = [
  "enrollments", "enrollmentRequests", "phones", "attendance", "attendanceMarks", "progress", "submissions", "grades", "courseScores", "quizAttempts", "quizPasses", "comments",
  "certificates", "feedback", "leaderboard", "notifications", "sendLog", "followUps", "aiLogs", "aiFlags", "aiSuggestions",
];

/**
 * Admin: erases a student for good. Marking the account removed comes first: it shuts them out and is what lets
 * the rest be deleted. users/{uid} goes last, so a delete that was cut off can be run again from the list.
 * Only its owner or the Firebase console can erase the sign-in itself; AuthProvider does it when it's next used.
 */
export async function deleteAccount(uid) {
  const first = writeBatch(db);
  first.set(doc(db, "removed", uid), { at: serverTimestamp(), by: me() });
  addAudit(first, "deleteAccount", { uid });
  await first.commit();

  const found = await Promise.all([
    ...OWN_LISTS.map((name) => getDocs(query(collection(db, name), where("uid", "==", uid)))),
    ...["toUid", "fromUid"].map((k) => getDocs(query(collection(db, "messages"), where(k, "==", uid)))),
  ]);
  const refs = OWN_RECORDS.map((name) => doc(db, name, uid));
  for (const d of found.flatMap((s) => s.docs)) {
    refs.push(d.ref);
    // Files are kept in parts beside their record. The record says how many, so nothing is downloaded to delete it.
    const x = d.data();
    if (d.ref.parent.id === "submissions") for (const f of x.files || []) for (let i = 0; i < f.parts; i++) refs.push(doc(db, "submissionFiles", `${d.id}_${f.slot}_${i}`));
    if (d.ref.parent.id === "certificates") for (const slot of ["pdf", "jpeg"]) for (let i = 0; i < (x[slot]?.parts || 0); i++) refs.push(doc(db, "certificateFiles", `${d.id}_${slot}${i}`));
  }
  refs.push(doc(db, "roles", uid), doc(db, "users", uid));
  for (let i = 0; i < refs.length; i += 200) {
    const batch = writeBatch(db);
    refs.slice(i, i + 200).forEach((r) => batch.delete(r));
    await batch.commit();
  }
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

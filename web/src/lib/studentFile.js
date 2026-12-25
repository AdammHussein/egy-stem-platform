import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { isEnrollmentActive, toMillis } from "./data";
import { loadStudentBook } from "./gradebook";
import { taskState } from "../../../shared/logic/mentor.js";
import { quizEnds, quizPoints, quizRight, quizState } from "../../../shared/logic/quizImport.js";
import { scoringOf } from "../../../shared/logic/score.js";

const rows = (q) => getDocs(q).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
/** One record, or null when it isn't there or isn't for this person to see. */
const one = (path) => getDoc(doc(db, path)).then((s) => (s.exists() ? { id: s.id, ...s.data() } : null), () => null);

/**
 * Where a student stands in a quiz: "done" (handed in or time over), "doing", "missed" (closed, never taken), "open" or "soon".
 * right and points only when the answer key is given, which mentors who don't correct can't read.
 */
export function quizResult(quiz, attempt, { key = null, points = null, now = Date.now() } = {}) {
  const times = { openAt: toMillis(quiz.openAt) || null, dueAt: toMillis(quiz.dueAt) || null };
  if (!attempt) return { state: { closed: "missed" }[quizState(times, now)] || quizState(times, now) };
  const ends = quizEnds({ startedAt: toMillis(attempt.startedAt), durationMin: quiz.durationMin, dueAt: times.dueAt });
  if (!attempt.submittedAt && !(ends && now > ends)) return { state: "doing" };
  const right = key ? quizRight(attempt.answers, key) : null;
  return { state: "done", at: toMillis(attempt.submittedAt) || ends, right, count: quiz.count, points: key && points && quiz.slot ? quizPoints(right, key.length, points) : null, max: points };
}

/** A student's published quizzes in one course. keys: course staff and mentors who correct see the marks, others only who took it. */
export async function loadQuizzes(uid, courseId, { keys = false, points = null } = {}) {
  const [quizzes, tries] = await Promise.all([
    rows(query(collection(db, "quizzes"), where("courseId", "==", courseId), where("published", "==", true))),
    rows(query(collection(db, "quizAttempts"), where("courseId", "==", courseId), where("uid", "==", uid))),
  ]);
  const list = await Promise.all(quizzes.map(async (quiz) => {
    const attempt = tries.find((a) => a.quizId === quiz.id);
    const key = keys && attempt ? (await one(`quizKeys/${quiz.id}`))?.answers : null;
    return { id: quiz.id, title: quiz.title, slot: quiz.slot, dueAt: toMillis(quiz.dueAt) || null, ...quizResult(quiz, attempt, { key, points }) };
  }));
  return list.sort((a, b) => (a.slot || 99) - (b.slot || 99));
}

async function loadCourse(uid, course) {
  const inCourse = (name) => rows(query(collection(db, name), where("courseId", "==", course.id), where("uid", "==", uid)));
  const [book, tasks, submissions, grades, quizzes] = await Promise.all([
    loadStudentBook(course.id, uid), rows(query(collection(db, "tasks"), where("courseId", "==", course.id))), inCourse("submissions"), inCourse("grades"),
    loadQuizzes(uid, course.id, { keys: true, points: scoringOf(course).quizPoints }),
  ]);
  const now = Date.now();
  return {
    course, book, quizzes, submittedIds: submissions.map((x) => x.taskId),
    tasks: tasks.map((x) => {
      const s = submissions.find((y) => y.taskId === x.id);
      const g = grades.find((y) => y.taskId === x.id);
      const facts = { dueAt: toMillis(x.dueAt), submittedAt: toMillis(s?.submittedAt) || null };
      return { id: x.id, title: x.title, ...facts, grade: g, state: taskState({ ...facts, now, grade: g && { published: g.published, updatedAt: toMillis(g.updatedAt) } }) };
    }).sort((a, b) => a.dueAt - b.dueAt),
  };
}

/** Everything course staff may know about one student. courses: the ones this person runs. */
export async function loadStudentFile(uid, courses, isAdmin) {
  const [user, code, enrollments, info, contact, phones, consent, requests] = await Promise.all([
    one(`users/${uid}`), one(`studentIds/${uid}`), Promise.all(courses.map((c) => one(`enrollments/${uid}_${c.id}`))),
    isAdmin ? one(`studentInfo/${uid}`) : null, isAdmin ? one(`contacts/${uid}`) : null, isAdmin ? [] : Promise.all(courses.map((c) => one(`phones/${uid}_${c.id}`))),
    isAdmin ? one(`consents/${uid}`) : null, isAdmin ? rows(query(collection(db, "enrollmentRequests"), where("uid", "==", uid))) : [],
  ]);
  if (!user) return null;
  const mine = courses.filter((c, i) => isEnrollmentActive(enrollments[i]));
  return {
    uid, name: info?.nameEn || user.name, nameAr: info?.nameAr || "", locale: user.locale, ageGroup: user.ageGroup, code: code?.code || "", info, consent, requests,
    parent: info?.parentPhone ? { name: info.parentName, phone: info.parentPhone } : consent?.parentPhone ? { name: consent.parentName, phone: consent.parentPhone } : null,
    whatsapp: contact?.whatsapp || phones.find(Boolean)?.whatsapp || null, joined: user.createdAt, courses: await Promise.all(mine.map((c) => loadCourse(uid, c))),
  };
}

/** Finds students by the start of their English name, or by ID. */
export async function findStudents(text) {
  const q = text.trim().replace(/\s+/g, " ");
  if (/\d/.test(q)) {
    const hits = await rows(query(collection(db, "studentIds"), where("code", "==", q.toUpperCase()), limit(1)));
    return Promise.all(hits.map(async (h) => ({ uid: h.id, code: h.code, name: (await one(`users/${h.id}`))?.name || h.code })));
  }
  const start = q.replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase()); // names are kept as "Mariam Ahmed"
  const hits = await rows(query(collection(db, "users"), where("name", ">=", start), where("name", "<", `${start}\uf8ff`), orderBy("name"), limit(8)));
  return hits.map((h) => ({ uid: h.id, name: h.name }));
}

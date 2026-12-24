import { addDoc, collection, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { AI_URL, auth, db } from "../firebase/config";
import { answerFromRecords, hideNames, recordsForAi, showNames } from "../../../shared/logic/mentor.js";
import { answerQuestion } from "../../../shared/logic/assistant.js";
import { heuristicSuggestion } from "../../../shared/logic/grading.js";

async function callWorker(path, body) {
  const r = await fetch(`${AI_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40_000),
  });
  if (r.ok) return r.json();
  const { error } = await r.json().catch(() => ({}));
  throw Object.assign(new Error(`assistant HTTP ${r.status}`), { reason: error });
}

/**
 * Asks the free AI Worker. When it's off, busy or out of its daily free allowance, answers from the
 * course notes instead (also after a student's daily AI questions are used up): a search that runs here in the browser, so it's free and never runs out.
 */
export async function askAssistant({ courseId, courseTitle, question, history, locale, ageGroup, buddy }) {
  if (AI_URL) {
    try {
      return await callWorker("/ask", { courseId, question, history, locale });
    } catch (err) {
      if (err.reason === "minute") throw Object.assign(err, { code: "unavailable" }); // asking too fast
      // Anything else: fall through to notes mode.
    }
  }
  const uid = auth.currentUser.uid;
  const snap = await getDocs(query(collection(db, "courseMaterials"), where("courseId", "==", courseId)));
  const materials = snap.docs.map((d) => ({ id: d.id, title: d.data().title, text: d.data().text }));
  const { flag, ...a } = await answerQuestion({ raw: question, locale, ageGroup, buddy, courseTitle, materials });

  // Same records the Worker writes, so instructors see every conversation. The rules refuse the log
  // (and so the answer) without an active enrollment and, under 18, a parent's consent.
  await addDoc(collection(db, "aiLogs"), {
    uid, courseId, question: a.question, answer: a.answer, locale, grounded: a.grounded, flagged: a.flagged,
    sources: a.sources, provider: a.provider, createdAt: serverTimestamp(),
  });
  if (flag) {
    await addDoc(collection(db, "aiFlags"), {
      uid, courseId, question: a.question, reason: flag.reason, urgent: flag.urgent, status: "open", createdAt: serverTimestamp(),
    });
  }
  return a;
}

/** A mentor's question. Facts come from the records already on the page; only advice and wording go to the AI, without names. */
export async function askForMentor({ question, history, students, locale }) {
  const known = answerFromRecords(question, students, locale);
  if (known) return known;
  if (!AI_URL || !students.length) return null;
  const r = await callWorker("/mentor", {
    courseId: students[0].courseId, locale, question: hideNames(question, students), records: recordsForAi(students, Date.now()),
    history: history.map((m) => ({ role: m.role, text: hideNames(m.text, students) })),
  });
  return showNames(r.answer, students);
}

/** Instructor: a score suggestion for one submission, saved as pending. It is never a grade by itself. */
export async function suggestGrade({ task, submission }) {
  let s = null;
  if (AI_URL) s = await callWorker("/suggest", { taskId: task.id, uid: submission.uid }).catch(() => null);
  if (!s) s = { ...heuristicSuggestion(task, submission), provider: "keywords" };
  await addDoc(collection(db, "aiSuggestions"), {
    submissionId: `${task.id}_${submission.uid}`,
    taskId: task.id,
    uid: submission.uid,
    courseId: task.courseId,
    score: s.score,
    maxScore: task.maxScore,
    feedback: s.feedback.slice(0, 3000),
    provider: s.provider,
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

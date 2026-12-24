import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { auth, db } from "../../firebase/config";

/**
 * Writes grades/{taskId}_{uid} as the signed-in instructor. When approving an AI suggestion,
 * the same batch marks it approved. The AI never writes grades itself.
 * asMentor: a draft by the student's mentor, which an instructor publishes later (the rules allow nothing else).
 * hasSubmission: also locks (or unlocks) the student's submission. notify: tell the student it's ready.
 */
export async function saveGrade({ task, uid, score, bonus, feedback, published, suggestion, hasSubmission, notify, asMentor }) {
  const me = auth.currentUser.uid;
  const batch = writeBatch(db);
  batch.set(
    doc(db, "grades", `${task.id}_${uid}`),
    {
      uid,
      taskId: task.id,
      courseId: task.courseId,
      taskTitle: task.title.slice(0, 140),
      score: Number(score),
      maxScore: task.maxScore,
      ...(bonus === undefined ? {} : { bonus: Math.min(Math.max(Number(bonus) || 0, 0), task.bonus || 0) }),
      feedback: (feedback || "").slice(0, 3000),
      published: !!published,
      gradedBy: me,
      source: asMentor ? "mentor" : suggestion ? "ai-approved" : "instructor",
      ...(suggestion ? { suggestionId: suggestion.id } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  if (suggestion) {
    batch.update(doc(db, "aiSuggestions", suggestion.id), { status: "approved", reviewedBy: me, reviewedAt: serverTimestamp() });
  }
  if (hasSubmission) batch.update(doc(db, "submissions", `${task.id}_${uid}`), { status: published ? "graded" : "submitted" });
  if (published && notify) {
    batch.set(doc(collection(db, "notifications")), {
      uid,
      type: "grade",
      courseId: task.courseId,
      taskId: task.id,
      title: { en: `Your grade is ready: ${task.title}`, ar: `درجتك ظهرت: ${task.title}` },
      createdAt: serverTimestamp(),
      readAt: null,
    });
  }
  await batch.commit();
}

export async function rejectSuggestion(suggestion) {
  const batch = writeBatch(db);
  batch.update(doc(db, "aiSuggestions", suggestion.id), { status: "rejected", reviewedBy: auth.currentUser.uid, reviewedAt: serverTimestamp() });
  await batch.commit();
}

import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { auth, db } from "../../firebase/config";

/**
 * Writes grades/{taskId}_{uid} as the signed-in instructor. When approving an AI suggestion,
 * the same batch marks it approved. The AI never writes grades itself.
 */
export async function saveGrade({ task, uid, score, feedback, published, suggestion }) {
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
      feedback: (feedback || "").slice(0, 3000),
      published: !!published,
      gradedBy: me,
      source: suggestion ? "ai-approved" : "instructor",
      ...(suggestion ? { suggestionId: suggestion.id } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  if (suggestion) {
    batch.update(doc(db, "aiSuggestions", suggestion.id), { status: "approved", reviewedBy: me, reviewedAt: serverTimestamp() });
  }
  await batch.commit();
}

export async function rejectSuggestion(suggestion) {
  const batch = writeBatch(db);
  batch.update(doc(db, "aiSuggestions", suggestion.id), { status: "rejected", reviewedBy: auth.currentUser.uid, reviewedAt: serverTimestamp() });
  await batch.commit();
}

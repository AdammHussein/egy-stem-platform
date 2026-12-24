import { collection, doc, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useLive } from "./useFirestore";

/** Must this lecture's page wait for a quiz? { loading, quizId }: quizId is the quiz still to pass, or null. Staff never wait. */
export function useGate(session, enrolled) {
  const { user, isStaff } = useAuth();
  const id = enrolled && !isStaff && user && session?.needsQuiz ? `${session.needsQuiz}_${user.uid}` : null;
  const pass = useLive(id ? doc(db, "quizPasses", id) : null, id ? `pass-${id}` : null);
  return { loading: Boolean(id) && pass.loading, quizId: id && !pass.data ? session.needsQuiz : null };
}

/** The same for a whole course: locked(session) says whether it still waits. */
export function useLocks(courseId, active) {
  const { user, isStaff } = useAuth();
  const on = Boolean(active && user && !isStaff);
  const passes = useLive(on ? query(collection(db, "quizPasses"), where("uid", "==", user.uid), where("courseId", "==", courseId)) : null, on ? `passes-${user.uid}-${courseId}` : null);
  const done = new Set((passes.data || []).map((p) => p.quizId));
  return (s) => on && Boolean(s.needsQuiz) && !done.has(s.needsQuiz);
}

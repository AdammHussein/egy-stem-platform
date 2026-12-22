import { collection, doc, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useLive } from "./useFirestore";
import { isEnrollmentActive } from "./data";

export const STATUS_TONE = { graded: "ok", submitted: "info", late: "warn", notSubmitted: "" };

/**
 * Everything a student page needs about one course. Data the student can't access is not requested.
 * Pass a falsy courseId while it's still unknown: nothing is subscribed until it's set. (Subscribing
 * to a placeholder id that the rules deny, then swapping it, can crash the Firestore SDK.)
 */
export function useCourseData(courseId) {
  const { user, isStaff } = useAuth();
  const uid = courseId ? user?.uid : null;
  const course = useLive(courseId ? doc(db, "courses", courseId) : null, courseId ? `course-${courseId}` : null);
  const sessions = useLive(
    courseId ? query(collection(db, "sessions"), where("courseId", "==", courseId), orderBy("order")) : null,
    courseId ? `sessions-${courseId}` : null
  );
  const enr = useLive(
    uid ? query(collection(db, "enrollments"), where("uid", "==", uid), where("courseId", "==", courseId)) : null,
    uid ? `enr-${uid}-${courseId}` : null
  );
  const enrolled = isEnrollmentActive(enr.data?.[0]);
  const canSee = Boolean(courseId) && (enrolled || isStaff);
  const k = (name) => (canSee && uid ? `${name}-${uid}-${courseId}` : null);

  const progress = useLive(
    canSee && uid ? query(collection(db, "progress"), where("uid", "==", uid), where("courseId", "==", courseId)) : null,
    k("progress")
  );
  const tasks = useLive(canSee ? query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")) : null, k("tasks"));
  const subs = useLive(
    canSee && uid ? query(collection(db, "submissions"), where("uid", "==", uid), where("courseId", "==", courseId)) : null,
    k("subs")
  );
  const grades = useLive(
    canSee && uid
      ? query(collection(db, "grades"), where("uid", "==", uid), where("courseId", "==", courseId), where("published", "==", true))
      : null,
    k("grades")
  );
  return { course, sessions, enr, enrolled, canSee, progress, tasks, subs, grades };
}

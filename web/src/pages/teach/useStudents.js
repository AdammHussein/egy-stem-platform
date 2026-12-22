import { useEffect, useState } from "react";
import { collection, doc, getDoc, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import { useLive } from "../../lib/useFirestore";
import { isEnrollmentActive } from "../../lib/data";

/** Active students of a course with display names (staff can read users/{uid}). */
export function useStudents(courseId) {
  const enr = useLive(query(collection(db, "enrollments"), where("courseId", "==", courseId)), `t-enr-${courseId}`);
  const [names, setNames] = useState({});
  const active = (enr.data || []).filter((e) => isEnrollmentActive(e));
  const uids = active.map((e) => e.uid).sort().join(",");

  useEffect(() => {
    if (!uids) return;
    let cancelled = false;
    Promise.all(uids.split(",").map((u) => getDoc(doc(db, "users", u)).catch(() => null))).then((snaps) => {
      if (cancelled) return;
      const m = {};
      snaps.forEach((s, i) => {
        m[uids.split(",")[i]] = s?.exists() ? s.data().name : uids.split(",")[i].slice(0, 6);
      });
      setNames(m);
    });
    return () => {
      cancelled = true;
    };
  }, [uids]);

  return { loading: enr.loading, students: active.map((e) => ({ uid: e.uid, name: names[e.uid] || "…", enrollment: e })), names };
}

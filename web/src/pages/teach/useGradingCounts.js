import { useEffect, useState } from "react";
import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";

const count = (name, ...filters) => getCountFromServer(query(collection(db, name), ...filters)).then((s) => s.data().count);

/**
 * What waits for the instructor in each task: { [taskId]: { toGrade, toPublish } }. Counted by the database, which
 * costs one read per count, not one per student. Read when the course opens, and after `refresh`.
 */
export function useGradingCounts(courseId, taskIds, on) {
  const [counts, setCounts] = useState({});
  const [again, setAgain] = useState(0);
  const key = on ? taskIds.join(",") : "";
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const here = where("courseId", "==", courseId);
    Promise.all(key.split(",").map(async (id) => {
      const task = where("taskId", "==", id);
      const [waiting, toPublish] = await Promise.all([count("submissions", here, task, where("status", "==", "submitted")), count("grades", here, task, where("published", "==", false))]);
      return [id, { toGrade: Math.max(0, waiting - toPublish), toPublish }];
    })).then((rows) => live && setCounts(Object.fromEntries(rows)), () => {});
    return () => { live = false; };
  }, [courseId, key, again]);
  const total = Object.values(counts).reduce((n, c) => n + c.toGrade + c.toPublish, 0);
  return { counts, total, refresh: () => setAgain((n) => n + 1) };
}

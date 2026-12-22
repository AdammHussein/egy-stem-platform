import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { earnedBadges } from "../../../shared/logic/badges.js";

const none = { earned: [], points: 0 };

/** The student's own badges and points, worked out from their own records. courseIds: null while loading. */
export function useMyBadges(uid, courseIds) {
  const [state, setState] = useState(none);
  const key = courseIds ? courseIds.join(",") : null;

  useEffect(() => {
    if (key === null) return undefined;
    let stopped = false;
    const list = (name, ...filters) => getDocs(query(collection(db, name), ...filters)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
    const course = async (courseId) => {
      const [sessions, tasks] = await Promise.all([list("sessions", where("courseId", "==", courseId)), list("tasks", where("courseId", "==", courseId))]);
      return { courseId, videoIds: sessions.map((s) => s.videoId).filter(Boolean), taskIds: tasks.map((t) => t.id) };
    };
    const mine = where("uid", "==", uid);
    Promise.all([
      list("submissions", mine),
      list("grades", mine, where("published", "==", true)),
      list("progress", mine),
      getDoc(doc(db, "activity", uid)),
      Promise.all((key ? key.split(",") : []).map(course)),
    ])
      .then(([submissions, grades, progress, activity, courses]) => {
        if (!stopped) setState(earnedBadges({ submissions, grades, progress, days: activity.data()?.days || [], courses }));
      })
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, [uid, key]);

  return state;
}

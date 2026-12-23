import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { BADGES, earnedBadges } from "../../../shared/logic/badges.js";
import { noteProgress, react } from "./zaki";

const none = { earned: [], points: 0 };

const list = (name, ...filters) => getDocs(query(collection(db, name), ...filters)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));

async function courseContents(courseId) {
  const [sessions, tasks] = await Promise.all([list("sessions", where("courseId", "==", courseId)), list("tasks", where("courseId", "==", courseId))]);
  return { courseId, videoIds: sessions.map((s) => s.videoId).filter(Boolean), taskIds: tasks.map((t) => t.id) };
}

/** Works out a student's badges, and has Zaki celebrate the ones they haven't seen yet. */
export async function checkBadges(uid, courseIds) {
  const mine = where("uid", "==", uid);
  const [submissions, grades, progress, activity, courses] = await Promise.all([
    list("submissions", mine),
    list("grades", mine, where("published", "==", true)),
    list("progress", mine),
    getDoc(doc(db, "activity", uid)),
    Promise.all(courseIds.map(courseContents)),
  ]);
  const result = earnedBadges({ submissions, grades, progress, days: activity.data()?.days || [], courses });
  for (const b of noteProgress(uid, { badges: result.earned }).newBadges) react("badge", { n: BADGES[b.id].points, badge: BADGES[b.id].title });
  return result;
}

/** The student's own badges and points, worked out from their own records. courseIds: null while loading. */
export function useMyBadges(uid, courseIds) {
  const [state, setState] = useState(none);
  const key = courseIds ? courseIds.join(",") : null;

  useEffect(() => {
    if (key === null) return undefined;
    let stopped = false;
    checkBadges(uid, key ? key.split(",") : [])
      .then((r) => !stopped && setState(r))
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, [uid, key]);

  return state;
}

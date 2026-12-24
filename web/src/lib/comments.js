import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { toMillis } from "./data";

/** "5 min. ago", in the page's language. */
export function ago(at, now, locale) {
  const sec = Math.min(0, Math.round(((at || now) - now) / 1000));
  const [n, unit] = sec > -60 ? [0, "minute"] : sec > -3600 ? [sec / 60, "minute"] : sec > -86400 ? [sec / 3600, "hour"] : [sec / 86400, "day"];
  return new Intl.RelativeTimeFormat(locale === "ar" ? "ar-EG" : "en", { numeric: "auto", style: "short" }).format(Math.trunc(n), unit);
}

/** Staff: onNew(comment) runs for each comment that arrives on their lectures while the site is open. */
export function useNewComments(onNew) {
  const { user, isAdmin, isStaff } = useAuth();
  const uid = isStaff ? user?.uid : null;
  const [callback] = useState(() => ({ fn: null }));
  useEffect(() => {
    callback.fn = onNew;
  });
  useEffect(() => {
    if (!uid) return undefined;
    const stops = {};
    const listen = (key, ...filter) => {
      let first = true;
      stops[key] ??= onSnapshot(query(collection(db, "comments"), ...filter, orderBy("createdAt", "desc"), limit(3)), (snap) => {
        if (!first) for (const c of snap.docChanges()) if (c.type === "added" && c.doc.data().uid !== uid && toMillis(c.doc.data().createdAt) > started) callback.fn?.({ id: c.doc.id, ...c.doc.data() });
        first = false;
      }, () => {});
    };
    const started = Date.now() - 60_000; // deleting one brings an older one back into the last few: that isn't new
    if (isAdmin) listen("all");
    else {
      stops.courses = onSnapshot(query(collection(db, "courses"), where("instructorIds", "array-contains", uid)), (snap) => {
        for (const d of snap.docs) listen(`c-${d.id}`, where("courseId", "==", d.id));
      }, () => {});
    }
    return () => Object.values(stops).forEach((stop) => stop());
  }, [uid, isAdmin, callback]);
}

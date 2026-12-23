import { useEffect, useState } from "react";
import { collection, doc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useLive } from "./useFirestore";
import { toMillis } from "./data";

/** "5 min. ago", in the page's language. */
export function ago(at, now, locale) {
  const sec = Math.min(0, Math.round(((at || now) - now) / 1000));
  const [n, unit] = sec > -60 ? [0, "minute"] : sec > -3600 ? [sec / 60, "minute"] : sec > -86400 ? [sec / 3600, "hour"] : [sec / 86400, "day"];
  return new Intl.RelativeTimeFormat(locale === "ar" ? "ar-EG" : "en", { numeric: "auto", style: "short" }).format(Math.trunc(n), unit);
}

/**
 * Staff: the newest comments on every lecture they are responsible for, live.
 * onNew(comment) runs for each one that arrives while the site is open.
 */
export function useStaffComments(max, onNew) {
  const { user, isAdmin, isStaff } = useAuth();
  const uid = isStaff ? user?.uid : null;
  const [lists, setLists] = useState({});
  const [callback] = useState(() => ({ fn: null }));
  useEffect(() => {
    callback.fn = onNew;
  });
  const seen = useLive(uid ? doc(db, "staffSeen", uid) : null, uid ? `staff-seen-${uid}` : null);

  useEffect(() => {
    if (!uid) return undefined;
    const stops = {};
    const listen = (key, q) => {
      let first = true;
      stops[key] ??= onSnapshot(q, (snap) => {
        if (!first) for (const c of snap.docChanges()) if (c.type === "added" && c.doc.data().uid !== uid) callback.fn?.({ id: c.doc.id, ...c.doc.data() });
        first = false;
        setLists((x) => ({ ...x, [key]: snap.docs.map((d) => ({ id: d.id, ...d.data() })) }));
      }, () => {});
    };
    if (isAdmin) listen("all", query(collection(db, "comments"), orderBy("createdAt", "desc"), limit(max)));
    else {
      stops.courses = onSnapshot(query(collection(db, "courses"), where("instructorIds", "array-contains", uid)), (snap) => {
        for (const d of snap.docs) listen(`c-${d.id}`, query(collection(db, "comments"), where("courseId", "==", d.id), orderBy("createdAt", "desc"), limit(max)));
      }, () => {});
    }
    return () => {
      Object.values(stops).forEach((stop) => stop());
      setLists({});
    };
  }, [uid, isAdmin, max, callback]);

  const at = (c) => toMillis(c.createdAt) || Date.now();
  const list = Object.values(lists).flat().sort((a, b) => at(b) - at(a)).slice(0, max);
  const since = toMillis(seen.data?.commentsAt);
  return { list, loading: !Object.keys(lists).length, fresh: seen.loading ? 0 : list.filter((c) => c.uid !== uid && at(c) > since).length, since };
}

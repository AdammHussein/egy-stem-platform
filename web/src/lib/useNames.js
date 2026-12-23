import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase/config";

/** users/{uid} documents for these people, by uid. */
export function useNames(uids) {
  const [names, setNames] = useState({});
  const key = [...new Set(uids)].sort().join(",");
  useEffect(() => {
    if (!key) return;
    Promise.all(key.split(",").map((u) => getDoc(doc(db, "users", u)).catch(() => null))).then((snaps) => {
      const m = {};
      key.split(",").forEach((u, i) => (m[u] = snaps[i]?.exists() ? snaps[i].data() : null));
      setNames(m);
    });
  }, [key]);
  return names;
}

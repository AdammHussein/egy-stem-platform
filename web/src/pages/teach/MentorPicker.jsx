/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState } from "react";
import { collection, doc, getDoc, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import { errorMessage, setMentor } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { useToast } from "../../components/ui";

/** Everyone with the mentor role, for the list in each row. */
export function useMentors() {
  const roles = useLive(query(collection(db, "roles"), where("role", "==", "mentor")), "t-mentors");
  const [names, setNames] = useState({});
  const ids = (roles.data || []).filter((r) => !r.disabled).map((r) => r.id).sort().join(",");
  useEffect(() => {
    if (!ids) return;
    Promise.all(ids.split(",").map((u) => getDoc(doc(db, "users", u)).catch(() => null)))
      .then((snaps) => setNames(Object.fromEntries(ids.split(",").map((u, i) => [u, snaps[i]?.data()?.name || u.slice(0, 6)]))));
  }, [ids]);
  return ids ? ids.split(",").map((uid) => ({ uid, name: names[uid] || "…" })) : [];
}

export function MentorPicker({ uid, name, courseId, mentors, empty = "—" }) {
  const { t } = useI18n();
  const toast = useToast();
  const saved = useLive(doc(db, "mentoring", uid), `mentoring-${uid}`);
  const current = saved.data?.mentors?.[courseId] || "";
  const choose = async (e) => {
    try {
      await setMentor({ uid, courseId, mentorUid: e.target.value });
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };
  return (
    <select className="select" style={{ minWidth: 130 }} aria-label={`${t("admin.mentor")}: ${name}`} value={mentors.some((m) => m.uid === current) ? current : ""} onChange={choose} disabled={saved.loading}>
      <option value="">{empty}</option>
      {mentors.map((m) => <option key={m.uid} value={m.uid}>{m.name}</option>)}
    </select>
  );
}

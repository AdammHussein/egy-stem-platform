import { useState } from "react";
import { collection, query, where } from "firebase/firestore";
import { db } from "../firebase/config";
import { addFollowUp, deleteFollowUp, errorMessage } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { toMillis } from "../lib/data";
import { useLive } from "../lib/useFirestore";
import { useNow } from "../lib/useNow";
import { fromDay, toDay } from "../../../shared/logic/outreach.js";
import { Button, Field, Pill, Skeleton, useToast } from "./ui";

const KINDS = ["parentCall", "parentChat", "student", "other"];

/** Notes about following one student up in one course. Their mentor, the course's instructors and admins read and add them; students never see them. */
export default function FollowUps({ uid, courseId }) {
  const { t, fmtDate } = useI18n();
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const notes = useLive(query(collection(db, "followUps"), where("courseId", "==", courseId), where("uid", "==", uid)), `follow-${courseId}-${uid}`);
  const today = toDay(useNow(60_000));
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await addFollowUp({ uid, courseId, ...f, text: f.text.trim() });
      setF(null);
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
    setBusy(false);
  };
  const remove = (n) => window.confirm(t("follow.sure")) && deleteFollowUp(n.id).catch((err) => toast(errorMessage(err, t)));
  const list = [...(notes.data || [])].sort((a, b) => b.day.localeCompare(a.day) || toMillis(b.createdAt) - toMillis(a.createdAt));
  return (
    <section className="stack" style={{ gap: 10 }} aria-label={t("follow.title")}>
      <div className="row-between"><h3 className="small">{t("follow.title")}</h3>{!f && <Button size="sm" variant="secondary" onClick={() => setF({ kind: "parentCall", day: today, text: "" })}>{t("follow.add")}</Button>}</div>
      {f && (
        <form className="stack report-draft" style={{ gap: 12 }} onSubmit={save}>
          <div className="follow-fields">
            <Field label={t("follow.what")}><select className="select" value={f.kind} onChange={set("kind")}>{KINDS.map((k) => <option key={k} value={k}>{t(`follow.${k}`)}</option>)}</select></Field>
            <Field label={t("follow.day")}><input className="input" type="date" required max={today} value={f.day} onChange={set("day")} /></Field>
          </div>
          <Field label={t("follow.text")}><textarea className="textarea" dir="auto" rows={3} required minLength={2} maxLength={500} value={f.text} onChange={set("text")} /></Field>
          <p className="tiny muted">{t("follow.who")}</p>
          <div className="row"><Button type="submit" size="sm" loading={busy}>{t("common.save")}</Button><Button size="sm" variant="ghost" onClick={() => setF(null)}>{t("common.cancel")}</Button></div>
        </form>
      )}
      {notes.loading ? <Skeleton h={48} /> : list.length === 0 ? !f && <p className="small muted">{t("follow.none")}</p> : (
        <ul className="mentor-tasks">
          {list.map((n) => (
            <li key={n.id} className="row-between">
              <span className="stack" style={{ gap: 4 }}>
                <span className="row"><Pill icon={false} tone={n.kind.startsWith("parent") ? "info" : ""}>{t(`follow.${n.kind}`)}</Pill><span className="tiny muted">{fmtDate(new Date(fromDay(n.day)), { dateStyle: "medium" })} · <bdi>{n.name}</bdi></span></span>
                <span dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{n.text}</span>
              </span>
              {(isAdmin || n.by === user.uid) && <Button size="sm" variant="ghost" onClick={() => remove(n)}>{t("teach.delete")}</Button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

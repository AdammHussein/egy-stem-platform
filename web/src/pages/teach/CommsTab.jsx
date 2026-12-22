import { useState } from "react";
import { addDoc, collection, deleteDoc, doc, orderBy, query, serverTimestamp, where } from "firebase/firestore";
import { Megaphone, Trash2 } from "lucide-react";
import { auth, db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { toMillis } from "../../lib/data";
import { Button, Empty, Field, useToast } from "../../components/ui";
import { useStudents } from "./useStudents";

export function AnnouncementForm({ courseId }) {
  const { t } = useI18n();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const post = async (e) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setBusy(true);
    try {
      await addDoc(collection(db, "announcements"), {
        courseId: courseId || null,
        title: title.trim().slice(0, 140),
        body: body.trim().slice(0, 5000),
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      });
      setTitle("");
      setBody("");
      toast(t("teach.sent"));
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="panel stack" onSubmit={post}>
      <h3>{courseId ? t("teach.announce") : t("admin.announcements")}</h3>
      <Field label={t("teach.title_")}>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required />
      </Field>
      <Field label={t("teach.body")}>
        <textarea className="textarea" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} required />
      </Field>
      <div><Button type="submit" loading={busy}><Megaphone aria-hidden="true" />{t("teach.sendMessage")}</Button></div>
    </form>
  );
}

export function AnnouncementList({ courseId }) {
  const { t, fmtDate } = useI18n();
  const list = useLive(
    query(collection(db, "announcements"), where("courseId", "==", courseId || null), orderBy("createdAt", "desc")),
    `ann-${courseId || "global"}`
  );
  if ((list.data || []).length === 0) return <Empty icon={Megaphone}>{t("course.noAnnouncements")}</Empty>;
  return (
    <ul className="panel flush list">
      {list.data.map((a) => (
        <li key={a.id} className="row-between" style={{ alignItems: "flex-start" }}>
          <div>
            <strong>{a.title}</strong>
            <p dir="auto" className="small" style={{ whiteSpace: "pre-wrap" }}>{a.body}</p>
            <span className="tiny muted">{fmtDate(a.createdAt)}</span>
          </div>
          <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${a.title}`} onClick={() => window.confirm(`${t("teach.delete")}?`) && deleteDoc(doc(db, "announcements", a.id))}>
            <Trash2 aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function DirectMessage({ courseId }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const { students, names } = useStudents(courseId);
  const sent = useLive(
    query(collection(db, "messages"), where("fromUid", "==", auth.currentUser.uid), where("courseId", "==", courseId)),
    `t-sent-${courseId}`
  );
  const [to, setTo] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    const targets = to === "*" ? students.map((s) => s.uid) : [to];
    if (!targets.length || !targets[0]) return;
    setBusy(true);
    try {
      await Promise.all(
        targets.map((uid) =>
          addDoc(collection(db, "messages"), {
            toUid: uid, fromUid: auth.currentUser.uid, courseId, body: body.trim().slice(0, 3000), createdAt: serverTimestamp(), readAt: null,
          })
        )
      );
      setBody("");
      toast(t("teach.sent"));
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <form className="panel stack" onSubmit={send}>
        <h3>{t("teach.message")}</h3>
        <Field label={t("teach.to")}>
          <select className="select" value={to} onChange={(e) => setTo(e.target.value)} required>
            <option value="">—</option>
            <option value="*">{t("admin.global")} ({students.length})</option>
            {students.map((s) => <option key={s.uid} value={s.uid}>{s.name}</option>)}
          </select>
        </Field>
        <Field label={t("teach.body")}>
          <textarea className="textarea" value={body} onChange={(e) => setBody(e.target.value)} maxLength={3000} required />
        </Field>
        <div><Button type="submit" loading={busy}>{t("teach.sendMessage")}</Button></div>
      </form>
      {(sent.data || []).length > 0 && (
        <ul className="panel flush list">
          {[...sent.data].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)).slice(0, 20).map((m) => (
            <li key={m.id}>
              <div className="row-between tiny muted">
                <strong style={{ color: "var(--text)" }}>{names[m.toUid] || m.toUid.slice(0, 6)}</strong>
                <span>{fmtDate(m.createdAt)} {m.readAt ? "✓✓" : "✓"}</span>
              </div>
              <p dir="auto" className="small" style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CommsTab({ courseId }) {
  return (
    <div className="dash-grid">
      <div className="stack">
        <AnnouncementForm courseId={courseId} />
        <AnnouncementList courseId={courseId} />
      </div>
      <DirectMessage courseId={courseId} />
    </div>
  );
}

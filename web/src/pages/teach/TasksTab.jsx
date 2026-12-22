import { useState } from "react";
import { Timestamp, addDoc, collection, deleteDoc, doc, orderBy, query, updateDoc, where } from "firebase/firestore";
import { ClipboardList, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { fromLocalInput, toLocalInput, toMillis } from "../../lib/data";
import { useNow } from "../../lib/useNow";
import { Button, Empty, Field, Notice, Pill, useToast } from "../../components/ui";

function TaskForm({ courseId, initial, sessions, onClose }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState({
    title: initial?.title || "",
    description: initial?.description || "",
    dueAt: toLocalInput(initial?.dueAt),
    maxScore: initial?.maxScore || 10,
    links: (initial?.links || []).join("\n"),
    sessionId: initial?.sessionId || "",
    rubric: initial?.rubric || "",
    aiSuggest: !!initial?.aiSuggest,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setError("");
    const links = f.links.split("\n").map((l) => l.trim()).filter(Boolean);
    if (links.some((l) => !/^https:\/\/\S+$/.test(l))) return setError(t("task.badLink"));
    if (!f.title.trim() || !(Number(f.maxScore) > 0)) return setError(t("common.required"));
    setBusy(true);
    const data = {
      courseId,
      title: f.title.trim().slice(0, 140),
      description: f.description.slice(0, 5000),
      dueAt: Timestamp.fromDate(fromLocalInput(f.dueAt)),
      maxScore: Number(f.maxScore),
      links: links.slice(0, 10),
      sessionId: f.sessionId || null,
      rubric: f.rubric.slice(0, 3000),
      aiSuggest: f.aiSuggest,
    };
    try {
      if (initial) await updateDoc(doc(db, "tasks", initial.id), data);
      else await addDoc(collection(db, "tasks"), data);
      onClose();
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel stack" onSubmit={save} noValidate>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="form-grid">
        <Field label={t("teach.title_")} className="full">
          <input className="input" value={f.title} onChange={set("title")} maxLength={140} required />
        </Field>
        <Field label={t("teach.dueAt")} hint="Cairo time">
          <input className="input" type="datetime-local" value={f.dueAt} onChange={set("dueAt")} required />
        </Field>
        <Field label={t("teach.maxScore")}>
          <input className="input num" type="number" min="1" max="1000" value={f.maxScore} onChange={set("maxScore")} required />
        </Field>
        <Field label={t("teach.session")}>
          <select className="select" value={f.sessionId} onChange={set("sessionId")}>
            <option value="">{t("teach.anySession")}</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{s.order}. {s.title}</option>)}
          </select>
        </Field>
        <Field label={t("teach.description")} className="full">
          <textarea className="textarea" value={f.description} onChange={set("description")} maxLength={5000} />
        </Field>
        <Field label={t("teach.links")} className="full">
          <textarea className="textarea" dir="ltr" style={{ minHeight: 70 }} value={f.links} onChange={set("links")} />
        </Field>
        <Field label={t("teach.rubric")} className="full">
          <textarea className="textarea" style={{ minHeight: 70 }} value={f.rubric} onChange={set("rubric")} maxLength={3000} />
        </Field>
        <label className="check small full">
          <input type="checkbox" checked={f.aiSuggest} onChange={set("aiSuggest")} />
          <span>{t("teach.aiSuggest")}</span>
        </label>
      </div>
      <div className="row">
        <Button type="submit" loading={busy}>{t("teach.save")}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>{t("teach.cancel")}</Button>
      </div>
    </form>
  );
}

export default function TasksTab({ courseId }) {
  const { t, fmtDate } = useI18n();
  const now = useNow();
  const tasks = useLive(query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")), `tasks-${courseId}`);
  const sessions = useLive(query(collection(db, "sessions"), where("courseId", "==", courseId), orderBy("order")), `sessions-${courseId}`);
  const [editing, setEditing] = useState(null);

  const remove = async (task) => {
    if (!window.confirm(`${t("teach.delete")}: ${task.title}?`)) return;
    await deleteDoc(doc(db, "tasks", task.id));
  };

  return (
    <div className="stack">
      {editing ? (
        <TaskForm courseId={courseId} initial={editing === "new" ? null : editing} sessions={sessions.data || []} onClose={() => setEditing(null)} />
      ) : (
        <div><Button onClick={() => setEditing("new")}><Plus aria-hidden="true" />{t("teach.newTask")}</Button></div>
      )}
      <div className="panel flush">
        {(tasks.data || []).length === 0 ? (
          <Empty icon={ClipboardList}>{t("course.noTasks")}</Empty>
        ) : (
          (tasks.data || []).map((task) => (
            <div key={task.id} className="task-row">
              <div>
                <strong>{task.title}</strong>
                <div className="row tiny muted">
                  <span>{t("course.due", { date: fmtDate(task.dueAt) })}</span>
                  <span className="num">{t("task.maxScore", { n: task.maxScore })}</span>
                  {toMillis(task.dueAt) < now && <Pill tone="warn" icon={false}>{t("status.late")}</Pill>}
                  {task.aiSuggest && <Pill tone="info" icon={false}><Sparkles aria-hidden="true" />AI</Pill>}
                </div>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <button type="button" className="icon-btn" aria-label={`${t("teach.edit")}: ${task.title}`} onClick={() => setEditing(task)}><Pencil aria-hidden="true" /></button>
                <button type="button" className="icon-btn" aria-label={`${t("teach.delete")}: ${task.title}`} onClick={() => remove(task)}><Trash2 aria-hidden="true" /></button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

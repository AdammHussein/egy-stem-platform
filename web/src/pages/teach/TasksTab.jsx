import { useState } from "react";
import { Timestamp, addDoc, collection, doc, orderBy, query, updateDoc, where } from "firebase/firestore";
import { ClipboardList, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { fromLocalInput, toLocalInput, toMillis } from "../../lib/data";
import { useNow } from "../../lib/useNow";
import { newsId, postNews } from "../../lib/news";
import { moveToTrash } from "../../lib/trash";
import { errorMessage } from "../../firebase/api";
import { scoringOf, taskSlots } from "../../../../shared/logic/score.js";
import { Button, Empty, Field, Notice, Pill, useToast } from "../../components/ui";

/** `points`: what each of the course's tasks is worth. `slot`: which of them this one is, 0 for none. */
function TaskForm({ courseId, initial, sessions, points, slot, onClose }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState({
    title: initial?.title || "",
    description: initial?.description || "",
    dueAt: toLocalInput(initial?.dueAt),
    maxScore: initial?.maxScore || points[slot - 1] || 10,
    slot,
    bonus: initial?.bonus || 0,
    links: (initial?.links || []).join("\n"),
    sessionId: initial?.sessionId || "",
    rubric: initial?.rubric || "",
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
      slot: Number(f.slot),
      bonus: Math.min(100, Math.max(0, Number(f.bonus) || 0)),
      links: links.slice(0, 10),
      sessionId: f.sessionId || null,
      rubric: f.rubric.slice(0, 3000),
    };
    try {
      if (initial) await updateDoc(doc(db, "tasks", initial.id), data);
      else {
        const ref = await addDoc(collection(db, "tasks"), data);
        postNews({ courseId, kind: "task", refId: ref.id, title: data.title, at: data.dueAt.toMillis(), points: data.maxScore });
      }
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
        <Field label={t("task.slot")} hint={t(Number(f.slot) ? "task.slotHint" : "task.slotNone")}>
          <select
            className="select" value={f.slot}
            onChange={(e) => setF((x) => ({ ...x, slot: e.target.value, ...(!initial && points[e.target.value - 1] ? { maxScore: points[e.target.value - 1] } : {}) }))}
          >
            {points.map((p, i) => <option key={i} value={i + 1}>{t("task.slotN", { n: i + 1, p })}</option>)}
            <option value={0}>{t("task.extra")}</option>
          </select>
        </Field>
        <Field label={t("teach.dueAt")} hint="Cairo time">
          <input className="input" type="datetime-local" value={f.dueAt} onChange={set("dueAt")} required />
        </Field>
        <Field label={t("teach.maxScore")}>
          <input className="input num" type="number" min="1" max="1000" value={f.maxScore} onChange={set("maxScore")} required />
        </Field>
        <Field label={t("teach.bonus")}>
          <input className="input num" type="number" min="0" max="100" step="0.5" value={f.bonus} onChange={set("bonus")} />
        </Field>
        <Field label={t("teach.session")} hint={t("lecture.belongs")}>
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
      </div>
      <div className="row">
        <Button type="submit" loading={busy}>{t("teach.save")}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>{t("teach.cancel")}</Button>
      </div>
    </form>
  );
}

export default function TasksTab({ courseId, course }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const now = useNow();
  const tasks = useLive(query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")), `tasks-${courseId}`);
  const sessions = useLive(query(collection(db, "sessions"), where("courseId", "==", courseId), orderBy("order")), `sessions-${courseId}`);
  const [editing, setEditing] = useState(null);
  const points = scoringOf(course).tasks;
  const slots = taskSlots(tasks.data || [], points.length);
  const taken = new Set(Object.values(slots));
  const free = points.findIndex((_, i) => !taken.has(i));
  const slotOf = (task) => (task.id in slots ? slots[task.id] + 1 : 0);

  const remove = async (task) => {
    if (!window.confirm(`${t("teach.delete")}: ${task.title}?`)) return;
    try {
      await moveToTrash({ kind: "task", title: task.title, courseId, paths: [`tasks/${task.id}`], news: [newsId("task", task.id)] });
      toast(t("bin.moved"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };

  return (
    <div className="stack">
      {editing ? (
        <TaskForm courseId={courseId} initial={editing === "new" ? null : editing} sessions={sessions.data || []} points={points} slot={editing === "new" ? free + 1 : slotOf(editing)} onClose={() => setEditing(null)} />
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
                  <span>{slotOf(task) ? t("task.slotN", { n: slotOf(task), p: points[slotOf(task) - 1] }) : t("task.extra")}</span>
                  <span>{t("course.due", { date: fmtDate(task.dueAt) })}</span>
                  <span className="num">{t("task.maxScore", { n: task.maxScore })}</span>
                  {toMillis(task.dueAt) < now && <Pill tone="warn" icon={false}>{t("status.late")}</Pill>}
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

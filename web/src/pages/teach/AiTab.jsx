import { useState } from "react";
import { isGeneral } from "../../../../shared/logic/assistant.js";
import { collection, doc, limit, orderBy, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { Check, Flag, MessagesSquare, Sparkles, X } from "lucide-react";
import { auth, db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { Button, Empty, Field, Notice, Pill, useToast } from "../../components/ui";
import { useStudents } from "./useStudents";
import { rejectSuggestion, saveGrade } from "./grading";
import { SubmittedFiles } from "../../components/TaskFiles";
import { isFilesOnly } from "../../../../shared/logic/grading.js";

/** Waits for the student's work, so a suggestion made without reading their files never fills in a score. */
function Suggestion({ s, ...rest }) {
  const sub = useLive(doc(db, "submissions", `${s.taskId}_${s.uid}`), `t-sub-${s.taskId}_${s.uid}`);
  return sub.loading ? null : <SuggestionCard s={s} submission={sub.data} {...rest} />;
}

function SuggestionCard({ s, submission, task, name }) {
  const { t } = useI18n();
  const toast = useToast();
  const unread = isFilesOnly(submission);
  const [score, setScore] = useState(unread ? "" : s.score ?? "");
  // The keyword check's text is a note for the instructor, so it never becomes the student's feedback.
  const isNote = s.provider === "keywords";
  const [feedback, setFeedback] = useState(isNote || unread ? "" : s.feedback || "");
  const [busy, setBusy] = useState(null);

  const approve = async (publish) => {
    const n = Number(score);
    if (score === "" || !(n >= 0 && n <= s.maxScore)) return toast(`0 – ${s.maxScore}`);
    setBusy(publish ? "pub" : "ok");
    try {
      await saveGrade({ task: task || { id: s.taskId, courseId: s.courseId, title: s.taskId, maxScore: s.maxScore }, uid: s.uid, score: n, feedback, published: publish, suggestion: s, hasSubmission: true, notify: true });
      toast(t("admin.done"));
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(null);
    }
  };
  const reject = async () => {
    setBusy("rej");
    try {
      await rejectSuggestion(s);
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className="stack" style={{ gap: 10 }}>
      <div className="row-between">
        <strong>{name} · {task?.title || s.taskId}</strong>
        <Pill tone="info" icon={false}><Sparkles aria-hidden="true" />{s.provider}</Pill>
      </div>
      {isNote && !unread && <p dir="auto" className="small muted">{s.feedback}</p>}
      <SubmittedFiles submission={submission} />
      {submission?.files?.length > 0 && <p className="small muted">{t("teach.aiNoFiles")}</p>}
      <div className="form-grid" style={{ gridTemplateColumns: "140px 1fr" }}>
        <Field label={`${t("teach.score_")} / ${s.maxScore}`}>
          <input className="input num" type="number" min="0" max={s.maxScore} step="0.5" value={score} onChange={(e) => setScore(e.target.value)} />
        </Field>
        <Field label={t("teach.feedback")}>
          <textarea className="textarea" style={{ minHeight: 70 }} value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={3000} />
        </Field>
      </div>
      <div className="row">
        <Button size="sm" onClick={() => approve(true)} loading={busy === "pub"}><Check aria-hidden="true" />{t("teach.approvePublish")}</Button>
        <Button size="sm" variant="secondary" onClick={() => approve(false)} loading={busy === "ok"}>{t("teach.approve")}</Button>
        <Button size="sm" variant="ghost" onClick={reject} loading={busy === "rej"}><X aria-hidden="true" />{t("teach.reject")}</Button>
      </div>
    </li>
  );
}

export default function AiTab({ courseId }) {
  const { t, fmtDate } = useI18n();
  const { names } = useStudents(courseId);
  const tasks = useLive(query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")), `tasks-${courseId}`);
  const pending = useLive(
    query(collection(db, "aiSuggestions"), where("courseId", "==", courseId), where("status", "==", "pending"), orderBy("createdAt", "desc")),
    `t-sugg-all-${courseId}`
  );
  const flags = useLive(
    query(collection(db, "aiFlags"), where("courseId", "==", courseId), where("status", "==", "open"), orderBy("createdAt", "desc")),
    `t-flags-${courseId}`
  );
  const logs = useLive(query(collection(db, "aiLogs"), where("courseId", "==", courseId), orderBy("createdAt", "desc"), limit(30)), `t-logs-${courseId}`);
  const taskBy = Object.fromEntries((tasks.data || []).map((x) => [x.id, x]));

  const resolve = (f) =>
    updateDoc(doc(db, "aiFlags", f.id), { status: "resolved", resolvedBy: auth.currentUser.uid, resolvedAt: serverTimestamp() }).catch(() => {});

  return (
    <div className="stack-lg">
      <section className="stack">
        <h2>{t("teach.queue")}</h2>
        <Notice>{t("teach.aiNever")}</Notice>
        {(pending.data || []).length === 0 ? (
          <Empty icon={Sparkles}>{t("teach.queueEmpty")}</Empty>
        ) : (
          <ul className="panel list">
            {pending.data.map((s) => <Suggestion key={s.id} s={s} task={taskBy[s.taskId]} name={names[s.uid] || s.uid.slice(0, 6)} />)}
          </ul>
        )}
      </section>

      <section className="stack">
        <h2>{t("teach.flags")}</h2>
        {(flags.data || []).length === 0 ? (
          <Empty icon={Flag}>{t("teach.flagsEmpty")}</Empty>
        ) : (
          <ul className="panel flush list">
            {flags.data.map((f) => (
              <li key={f.id} className="row-between">
                <div className="stack" style={{ gap: 4 }}>
                  <div className="row">
                    <strong>{names[f.uid] || f.uid.slice(0, 6)}</strong>
                    {f.urgent && <Pill tone="bad">{t("teach.urgent")}</Pill>}
                    <span className="tiny muted">{f.reason} · {fmtDate(f.createdAt)}</span>
                  </div>
                  <p className="small" style={{ whiteSpace: "pre-wrap" }}>{f.question}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => resolve(f)}>{t("teach.resolve")}</Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="stack">
        <h2>{t("teach.logs")}</h2>
        {(logs.data || []).length === 0 ? (
          <Empty icon={MessagesSquare}>—</Empty>
        ) : (
          <ul className="panel flush list">
            {logs.data.map((l) => (
              <li key={l.id} className="stack" style={{ gap: 6 }}>
                <div className="row tiny muted">
                  <strong style={{ color: "var(--text)" }}>{names[l.uid] || l.uid.slice(0, 6)}</strong>
                  <span>{fmtDate(l.createdAt)}</span>
                  {l.flagged && <Pill tone="warn">flag</Pill>}
                  {l.grounded ? <Pill tone="ok">{t("ai.fromCourse")}</Pill> : isGeneral(l) && <Pill>{t("ai.general")}</Pill>}
                </div>
                <p className="small"><strong>Q:</strong> {l.question}</p>
                <p className="small muted" style={{ whiteSpace: "pre-wrap" }}><strong>A:</strong> {l.answer}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

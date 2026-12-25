import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { collection, orderBy, query, where } from "firebase/firestore";
import { ClipboardCheck, ExternalLink, Sparkles } from "lucide-react";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { toMillis } from "../../lib/data";
import { Button, Empty, Field, Pill, useToast } from "../../components/ui";
import { SubmittedFiles } from "../../components/TaskFiles";
import { useStudents } from "./useStudents";
import { saveGrade } from "./grading";
import { suggestGrade } from "../../lib/assistant";
import { isFilesOnly } from "../../../../shared/logic/grading.js";

/** asMentor: saves a draft only. onSaved: called after each save. */
export function GradeForm({ task, uid, submission, grade, suggestion, asMentor = false, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [score, setScore] = useState(grade?.score ?? "");
  const [bonus, setBonus] = useState(grade?.bonus || "");
  const [feedback, setFeedback] = useState(grade?.feedback ?? "");
  const [published, setPublished] = useState(grade?.published ?? false);
  const [fromAi, setFromAi] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setScore(grade?.score ?? "");
    setBonus(grade?.bonus || "");
    setFeedback(grade?.feedback ?? "");
    setPublished(grade?.published ?? false);
  }, [grade?.score, grade?.bonus, grade?.feedback, grade?.published]);

  const useSuggestion = () => {
    setScore(suggestion.score ?? "");
    if (suggestion.provider !== "keywords") setFeedback(suggestion.feedback || ""); // that text is a note for the instructor
    setFromAi(suggestion);
  };

  const save = async (e) => {
    e.preventDefault();
    const n = Number(score);
    if (score === "" || !(n >= 0 && n <= task.maxScore)) return toast(`0 – ${task.maxScore}`);
    setBusy(true);
    try {
      await saveGrade({ task, uid, score: n, bonus, feedback, published, suggestion: fromAi, hasSubmission: !!submission && !asMentor, notify: !grade?.published, asMentor });
      setFromAi(null);
      toast(t("dash.saved"));
      onSaved?.();
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  const resubmitted = grade && submission && toMillis(submission.submittedAt) > toMillis(grade.updatedAt);

  return (
    <form className="stack" onSubmit={save} style={{ gap: 12 }}>
      {submission ? (
        <div className="stack" style={{ gap: 6 }}>
          {submission.link && (
            <a className="link row" style={{ display: "inline-flex", gap: 6 }} href={submission.link} target="_blank" rel="noreferrer noopener">
              <ExternalLink aria-hidden="true" width={16} /><span dir="ltr">{submission.link}</span>
            </a>
          )}
          {submission.text && <p dir="auto" className="small" style={{ whiteSpace: "pre-wrap", background: "var(--surface-2)", padding: 12, borderRadius: 8 }}>{submission.text}</p>}
          <SubmittedFiles submission={submission} />
          {resubmitted && <Pill tone="warn">{t("teach.resubmittedAfter")}</Pill>}
        </div>
      ) : (
        <p className="small muted">{t("teach.notSubmitted")}</p>
      )}
      {suggestion && (
        <div className="notice">
          <Sparkles aria-hidden="true" />
          <div className="grow small">
            <strong>{t("teach.aiSuggestion")}: <span className="num">{suggestion.score ?? "–"}/{task.maxScore}</span></strong>
            <p dir="auto" style={{ whiteSpace: "pre-wrap" }}>{suggestion.feedback}</p>
            {submission?.files?.length > 0 && <p>{t("teach.aiNoFiles")}</p>}
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={useSuggestion}>{t("teach.useSuggestion")}</Button>
        </div>
      )}
      <div className="form-grid" style={{ gridTemplateColumns: "140px 1fr" }}>
        <Field label={`${t("teach.score_")} / ${task.maxScore}`}>
          <input className="input num" type="number" min="0" max={task.maxScore} step="0.5" value={score} onChange={(e) => setScore(e.target.value)} required />
        </Field>
        {task.bonus > 0 && (
          <Field label={`${t("teach.bonus")} / ${task.bonus}`}>
            <input className="input num" type="number" min="0" max={task.bonus} step="0.5" value={bonus} onChange={(e) => setBonus(e.target.value)} />
          </Field>
        )}
        <Field label={t("teach.feedback")} className={task.bonus > 0 ? "full" : ""}>
          <textarea className="textarea" style={{ minHeight: 70 }} value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={3000} />
        </Field>
      </div>
      <div className="row-between">
        {asMentor ? <span className="small muted">{t("mentor.draftNote")}</span> : (
          <label className="check small">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
            <span>{t("teach.publish")}</span>
          </label>
        )}
        <Button type="submit" size="sm" loading={busy}>{t("teach.saveGrade")}</Button>
      </div>
    </form>
  );
}

export default function GradingTab({ courseId, grading }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const tasks = useLive(query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")), `tasks-${courseId}`);
  const [params] = useSearchParams(); // a link from the dashboard opens one student's work
  const [taskId, setTaskId] = useState(params.get("task") || "");
  const { students } = useStudents(courseId);
  const subs = useLive(
    taskId ? query(collection(db, "submissions"), where("courseId", "==", courseId), where("taskId", "==", taskId)) : null,
    taskId ? `t-subs-${taskId}` : null
  );
  const grades = useLive(
    taskId ? query(collection(db, "grades"), where("courseId", "==", courseId), where("taskId", "==", taskId)) : null,
    taskId ? `t-grades-${taskId}` : null
  );
  const sugg = useLive(
    taskId ? query(collection(db, "aiSuggestions"), where("courseId", "==", courseId), where("taskId", "==", taskId), where("status", "==", "pending")) : null,
    taskId ? `t-sugg-${taskId}` : null
  );
  const [open, setOpen] = useState(params.get("student"));

  const task = (tasks.data || []).find((x) => x.id === taskId);
  const subBy = Object.fromEntries((subs.data || []).map((s) => [s.uid, s]));
  const gradeBy = Object.fromEntries((grades.data || []).map((g) => [g.uid, g]));
  const suggBy = Object.fromEntries((sugg.data || []).map((s) => [s.uid, s]));
  const rows = students
    .map((s) => ({ ...s, sub: subBy[s.uid], grade: gradeBy[s.uid] }))
    .sort((a, b) => (b.sub && !b.grade ? 1 : 0) - (a.sub && !a.grade ? 1 : 0));

  // Coming from the dashboard: bring that student's work into view, once.
  const linked = params.get("student");
  const isThere = rows.some((x) => x.uid === linked);
  useEffect(() => {
    if (isThere) document.getElementById(`g-${linked}`)?.scrollIntoView({ block: "start" });
  }, [isThere, linked]);

  const suggestionFor = (r) => (isFilesOnly(r.sub) ? undefined : suggBy[r.uid]);
  const ungraded = rows.filter((r) => r.sub && !r.grade);
  const waiting = ungraded.filter((r) => !suggBy[r.uid] && !isFilesOnly(r.sub));
  const byHand = ungraded.filter((r) => isFilesOnly(r.sub)).length;
  const askForScores = async () => {
    setAsking(true);
    try {
      for (const r of waiting) await suggestGrade({ task, submission: r.sub });
      toast(t("admin.done"));
    } catch {
      toast(t("err.generic"));
    } finally {
      setAsking(false);
    }
  };

  const drafts = rows.filter((r) => r.grade && !r.grade.published && r.sub && toMillis(r.sub.submittedAt) <= toMillis(r.grade.updatedAt));
  const publishAll = async () => {
    if (!window.confirm(t("teach.publishAllSure", { n: drafts.length }))) return;
    setPublishing(true);
    try {
      for (const { uid, grade: g } of drafts) await saveGrade({ task, uid, score: g.score, bonus: g.bonus, feedback: g.feedback, published: true, hasSubmission: true, notify: true });
      toast(t("admin.done"));
      grading.refresh();
    } catch {
      toast(t("err.generic"));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="stack">
      <Field label={t("teach.allTasks")}>
        <select className="select" style={{ maxWidth: 480 }} value={taskId} onChange={(e) => { setTaskId(e.target.value); setOpen(null); }}>
          <option value="">—</option>
          {(tasks.data || []).map((x) => {
            const c = grading.counts[x.id];
            const waits = [c?.toGrade > 0 && t("teach.nToGrade", { n: c.toGrade }), c?.toPublish > 0 && t("teach.nToPublish", { n: c.toPublish })].filter(Boolean).join(t("common.comma"));
            return <option key={x.id} value={x.id}>{waits ? `${x.title} (${waits})` : x.title}</option>;
          })}
        </select>
      </Field>
      {task && waiting.length > 0 && (
        <div className="row">
          <Button size="sm" variant="secondary" loading={asking} onClick={askForScores}>
            {!asking && <Sparkles aria-hidden="true" />}
            {t("teach.suggestScores", { n: waiting.length })}
          </Button>
          <span className="small muted">{t("teach.suggestHint")}</span>
        </div>
      )}
      {task && drafts.length > 0 && <div><Button size="sm" loading={publishing} onClick={publishAll}>{t("teach.publishAll", { n: drafts.length })}</Button></div>}
      {task && byHand > 0 && <p className="small muted">{t("teach.aiByHand", { n: byHand })}</p>}
      {!task ? (
        <Empty icon={ClipboardCheck}>{t("teach.allTasks")}</Empty>
      ) : (
        <ul className="panel flush list">
          {rows.map(({ uid, name, sub, grade }) => (
            <li key={uid} id={`g-${uid}`} style={{ scrollMarginBlockStart: 100 }}>
              <button
                type="button"
                className="row-between"
                style={{ width: "100%", background: "none", border: 0, cursor: "pointer", textAlign: "start" }}
                aria-expanded={open === uid}
                onClick={() => setOpen(open === uid ? null : uid)}
              >
                <span className="stack" style={{ gap: 2 }}>
                  <strong>{name}</strong>
                  {sub && <span className="tiny muted">{fmtDate(sub.submittedAt)}</span>}
                </span>
                <span className="row">
                  {suggestionFor({ uid, sub }) && <Pill tone="info" icon={false}><Sparkles aria-hidden="true" />AI</Pill>}
                  {sub?.late && <Pill tone="warn">{t("status.late")}</Pill>}
                  {grade ? (
                    <Pill tone={grade.published ? "ok" : ""}>
                      <span className="num">{grade.score}/{grade.maxScore}</span> · {grade.published ? t("teach.published") : t(grade.source === "mentor" ? "teach.byMentor" : "teach.draft")}
                    </Pill>
                  ) : sub ? (
                    <Pill tone="info">{t("status.submitted")}</Pill>
                  ) : (
                    <Pill>{t("status.notSubmitted")}</Pill>
                  )}
                </span>
              </button>
              {open === uid && (
                <div style={{ paddingBlockStart: 14 }}>
                  <GradeForm task={task} uid={uid} submission={sub} grade={grade} suggestion={suggestionFor({ uid, sub })} onSaved={grading.refresh} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

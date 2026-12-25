import { useState } from "react";
import { Download, Minus, Plus, RefreshCw, Users } from "lucide-react";
import { errorMessage, saveCourseScores, saveScoring } from "../../firebase/api";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { bookRows, loadCourseBook } from "../../lib/gradebook";
import { downloadXlsx } from "../../lib/xlsx";
import { finalSheets, loadStudentRecords } from "../../lib/records";
import { MAX_QUIZZES, MAX_TASKS, MAX_WORKSHOPS, maxScore, scoringOf, taskSlots } from "../../../../shared/logic/score.js";
import { Button, Empty, Field, Notice, Pill, Skeleton, useToast } from "../../components/ui";
import ModeSelect from "../../components/ModeSelect";
import { useBook } from "./useBook";

const FIELDS = ["sessionCount", "sessionPoints", "recordingPct", "quizCount", "quizPoints", "workshop", "workshopCount", "project", "projectBonus"];
const LIMITS = { quizCount: MAX_QUIZZES, workshopCount: MAX_WORKSHOPS, recordingPct: 100 };

function ScoringForm({ courseId, course, tasks }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState(() => scoringOf(course));
  const [busy, setBusy] = useState(false);
  const s = scoringOf({ scoring: f });
  const titles = {};
  for (const [id, i] of Object.entries(taskSlots(tasks, f.tasks.length))) titles[i] = tasks.find((x) => x.id === id).title;
  const resize = (n) => setF((x) => ({ ...x, tasks: Array.from({ length: Math.min(MAX_TASKS, Math.max(0, Math.round(Number(n) || 0))) }, (_, i) => x.tasks[i] ?? x.tasks.at(-1) ?? 10) }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveScoring(courseId, s);
      setF(s);
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="panel">
      <summary><strong>{t("score.split")}</strong> <span className="muted num">{t("score.outOf", { n: maxScore(s) })}</span></summary>
      <form className="stack" style={{ paddingBlockStart: 16 }} onSubmit={save}>
        <div className="form-grid scoring">
          {FIELDS.map((k) => (
            <Field key={k} label={t(`score.f.${k}`)}>
              <input className="input num" type="number" min="0" max={LIMITS[k] || 1000} step={/Count$/.test(k) ? 1 : 0.5} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required />
            </Field>
          ))}
        </div>
        <fieldset className="stack task-points">
          <legend>{t("score.tasks")} <span className="muted num">{t("score.outOf", { n: s.tasks.reduce((a, b) => a + b, 0) })}</span></legend>
          <div className="row">
            <Button type="button" size="sm" variant="secondary" disabled={!f.tasks.length} onClick={() => resize(f.tasks.length - 1)} aria-label={t("score.fewer")}><Minus aria-hidden="true" /></Button>
            <span className="num" aria-live="polite">{t("score.taskCount", { n: f.tasks.length })}</span>
            <Button type="button" size="sm" variant="secondary" disabled={f.tasks.length >= MAX_TASKS} onClick={() => resize(f.tasks.length + 1)} aria-label={t("score.more")}><Plus aria-hidden="true" /></Button>
          </div>
          <div className="form-grid scoring">
            {f.tasks.map((p, i) => (
              <Field key={i} label={t("score.task", { n: i + 1 })} hint={titles[i] || t("score.noTask")}>
                <input className="input num" type="number" min="0" max="1000" step="0.5" value={p} onChange={(e) => setF({ ...f, tasks: f.tasks.map((x, j) => (j === i ? e.target.value : x)) })} required />
              </Field>
            ))}
          </div>
        </fieldset>
        <p className="small muted num">{t("score.maxes", { n: maxScore(s) })}</p>
        <div><Button type="submit" loading={busy}>{t("common.save")}</Button></div>
      </form>
    </details>
  );
}

const blank = (n) => (n === null || n === undefined ? "" : n);
const value = (v, max) => (v === "" ? null : Math.min(Math.max(Number(v) || 0, 0), max));

function ScoreRow({ row, s, courseId, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const m = row.manual;
  const [f, setF] = useState({
    mode: row.mode, tasks: s.tasks.map((_, i) => blank(m?.tasks?.[i])), days: m?.workshopDays?.length ? m.workshopDays : null, project: blank(m?.project), projectBonus: blank(m?.projectBonus),
    quizzes: Array.from({ length: s.quizCount }, (_, i) => blank(m?.quizzes?.[i])), published: m?.published === true,
  });
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const change = (next) => {
    setF({ ...f, ...next });
    setDirty(true);
  };
  const save = async () => {
    setBusy(true);
    const data = {
      uid: row.uid, courseId, inWorkshop: f.mode === "full", tasks: f.tasks.map((x, i) => value(x, s.tasks[i])),
      workshopDays: f.days || [], workshop: f.days ? null : m?.workshop ?? null, // a mark typed before days were counted
      quizzes: f.quizzes.map((q) => value(q, s.quizPoints)), project: value(f.project, s.project), projectBonus: value(f.projectBonus, s.projectBonus),
      published: f.published,
    };
    try {
      await saveCourseScores(data, f.mode === row.enrollment.mode ? null : f.mode);
      onSaved(data, f.mode);
      setDirty(false);
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  const box = (label, v, max, set, auto) => (
    <input className="input num" type="number" min="0" max={max} step="0.5" placeholder={auto ?? ""} aria-label={`${row.name}: ${label}`} value={v} onChange={(e) => set(e.target.value)} />
  );
  const { parts, tasks, total, max, bonus } = row.score;
  const came = (i) => f.days?.[i] === true;
  const toggle = (i) => change({ days: Array.from({ length: s.workshopCount }, (_, j) => (j === i ? !came(j) : came(j))) });
  return (
    <tr>
      <th scope="row" dir="auto">{row.name}</th>
      <td><ModeSelect name={row.name} value={f.mode} onChange={(mode) => change({ mode })} /></td>
      <td className="num">{parts.sessions.got}</td>
      {f.tasks.map((x, i) => (
        <td key={`t${i}`}>{box(t("score.task", { n: i + 1 }), x, s.tasks[i], (v) => change({ tasks: f.tasks.map((y, j) => (j === i ? v : y)) }), tasks[i]?.auto)}</td>
      ))}
      <td>
        {f.mode === "online" && <Pill tone="ok">{s.workshop}</Pill>}
        {f.mode === "full" && (
          <span className="days">
            {Array.from({ length: s.workshopCount }, (_, i) => (
              <button key={i} type="button" aria-pressed={came(i)} aria-label={`${row.name}: ${t("score.workshopDay", { n: i + 1 })}`} onClick={() => toggle(i)}>{s.workshopCount === 1 ? t("score.came") : i + 1}</button>
            ))}
            <span className="tiny muted num" dir="ltr">{f.days ? Math.round((s.workshop * f.days.slice(0, s.workshopCount).filter(Boolean).length / s.workshopCount) * 100) / 100 : parts.workshop.got}/{s.workshop}</span>
          </span>
        )}
      </td>
      {f.quizzes.map((q, i) => (
        <td key={i}>{box(t("score.quiz", { n: i + 1 }), q, s.quizPoints, (v) => change({ quizzes: f.quizzes.map((x, j) => (j === i ? v : x)) }))}</td>
      ))}
      <td>{box(t("score.project"), f.project, s.project, (project) => change({ project }))}</td>
      <td>{box(t("score.projectBonus"), f.projectBonus, s.projectBonus, (projectBonus) => change({ projectBonus }))}</td>
      <td className="num"><strong dir="ltr">{total} / {max}</strong>{bonus > 0 && <div className="tiny muted">{t("score.withBonus", { n: bonus })}</div>}</td>
      <td><input type="checkbox" aria-label={`${row.name}: ${t("teach.publish")}`} checked={f.published} disabled={!f.mode && !f.published} title={f.mode ? undefined : t("score.modeFirst")} onChange={(e) => change({ published: e.target.checked })} /></td>
      <td className="stick-end"><Button size="sm" variant={dirty ? "primary" : "secondary"} disabled={!dirty} loading={busy} onClick={save}>{t("common.save")}</Button></td>
    </tr>
  );
}

export default function ScoresTab({ courseId, course }) {
  const { t, L, locale } = useI18n();
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { book, busy, refresh, change } = useBook(courseId);
  const [saving, setSaving] = useState(false);
  const s = scoringOf(course);
  if (!book) return <Skeleton h={240} />;
  const rows = bookRows(book, course);

  const download = async () => {
    setSaving(true);
    try {
      const [{ records }, all] = await Promise.all([loadStudentRecords(), loadCourseBook(courseId, { ended: true })]);
      downloadXlsx(`${courseId}-final.xlsx`, finalSheets({ rows: bookRows(all, course), records, scoring: s, sessions: all.sessions, t, locale }));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack">
      <ScoringForm key={JSON.stringify(course.scoring || {})} courseId={courseId} course={course} tasks={book.tasks} />
      {rows.some((r) => !r.mode) && <Notice tone="warn">{t("score.modeMissing", { n: rows.filter((r) => !r.mode).length })}</Notice>}
      <div className="row-between">
        <p className="small muted" style={{ maxWidth: "70ch" }}>{t("score.how")}</p>
        <div className="row">
          <Button variant="secondary" size="sm" onClick={refresh} loading={busy}>{!busy && <RefreshCw aria-hidden="true" />}{t("att.refresh")}</Button>
          {isAdmin && rows.length > 0 && (
            <Button size="sm" onClick={download} loading={saving}>{!saving && <Download aria-hidden="true" />}{t("final.download")}</Button>
          )}
        </div>
      </div>
      {rows.length === 0 ? <Empty icon={Users}>{t("teach.noStudents")}</Empty> : (
        <div className="table-wrap" aria-label={L(course.title)}>
          <table className="table book">
            <thead>
              <tr>
                <th scope="col">{t("auth.name")}</th>
                <th scope="col">{t("score.mode")}</th>
                <th scope="col">{t("score.sessions")} <span className="num" dir="ltr">/{s.sessionCount * s.sessionPoints}</span></th>
                {s.tasks.map((p, i) => <th key={`t${i}`} scope="col">{t("score.task", { n: i + 1 })} <span className="num" dir="ltr">/{p}</span></th>)}
                <th scope="col">{t("score.workshop")} <span className="num" dir="ltr">/{s.workshop}</span></th>
                {Array.from({ length: s.quizCount }, (_, i) => <th key={i} scope="col">{t("score.quiz", { n: i + 1 })} <span className="num" dir="ltr">/{s.quizPoints}</span></th>)}
                <th scope="col">{t("score.project")} <span className="num" dir="ltr">/{s.project}</span></th>
                <th scope="col">{t("score.projectBonus")} <span className="num" dir="ltr">/{s.projectBonus}</span></th>
                <th scope="col">{t("score.total")}</th>
                <th scope="col">{t("score.publish")}</th>
                <th className="stick-end"><span className="sr-only">{t("common.save")}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <ScoreRow
                  key={`${r.uid}-${s.quizCount}-${s.tasks.length}-${s.workshopCount}`} row={r} s={s} courseId={courseId}
                  onSaved={(d, mode) => {
                    change("manual", (list) => [...list.filter((x) => x.uid !== d.uid), d]);
                    change("students", (list) => list.map((x) => (x.uid === d.uid && mode ? { ...x, enrollment: { ...x.enrollment, mode } } : x)));
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

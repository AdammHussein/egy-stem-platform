import { useState } from "react";
import { Download, RefreshCw, Users } from "lucide-react";
import { errorMessage, saveCourseScores, saveScoring } from "../../firebase/api";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { bookRows } from "../../lib/gradebook";
import { downloadXlsx } from "../../lib/xlsx";
import { loadStudentRecords, scoreSheets } from "../../lib/records";
import { MAX_QUIZZES, maxScore, scoringOf } from "../../../../shared/logic/score.js";
import { Button, Empty, Field, Skeleton, useToast } from "../../components/ui";
import { useBook } from "./useBook";

const FIELDS = ["sessionCount", "sessionPoints", "recordingPct", "taskCount", "taskPoints", "workshop", "quizCount", "quizPoints", "project", "projectBonus"];
const LIMITS = { quizCount: MAX_QUIZZES, recordingPct: 100 };

function ScoringForm({ courseId, course }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState(() => scoringOf(course));
  const [busy, setBusy] = useState(false);
  const s = scoringOf({ scoring: f });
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
      <summary><strong>{t("score.split")}</strong> <span className="muted num">{t("score.outOf", { n: maxScore(s, true) })}</span></summary>
      <form className="stack" style={{ paddingBlockStart: 16 }} onSubmit={save}>
        <div className="form-grid scoring">
          {FIELDS.map((k) => (
            <Field key={k} label={t(`score.f.${k}`)}>
              <input className="input num" type="number" min="0" max={LIMITS[k] || 1000} step={/Count$/.test(k) ? 1 : 0.5} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required />
            </Field>
          ))}
        </div>
        <p className="small muted num">{t("score.maxes", { with: maxScore(s, true), without: maxScore(s, false) })}</p>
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
    inWorkshop: m?.inWorkshop === true, workshop: blank(m?.workshop), project: blank(m?.project), projectBonus: blank(m?.projectBonus),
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
      uid: row.uid, courseId, inWorkshop: f.inWorkshop, workshop: f.inWorkshop ? value(f.workshop, s.workshop) : null,
      quizzes: f.quizzes.map((q) => value(q, s.quizPoints)), project: value(f.project, s.project), projectBonus: value(f.projectBonus, s.projectBonus),
      published: f.published,
    };
    try {
      await saveCourseScores(data);
      onSaved(data);
      setDirty(false);
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  const box = (label, v, max, set) => (
    <input className="input num" type="number" min="0" max={max} step="0.5" aria-label={`${row.name}: ${label}`} value={v} onChange={(e) => set(e.target.value)} />
  );
  const { parts, total, max, bonus } = row.score;
  return (
    <tr>
      <th scope="row" dir="auto">{row.name}</th>
      <td className="num">{parts.sessions.got}</td>
      <td className="num">{parts.tasks.got}</td>
      <td>
        <span className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
          <input type="checkbox" aria-label={`${row.name}: ${t("score.inWorkshop")}`} checked={f.inWorkshop} onChange={(e) => change({ inWorkshop: e.target.checked })} />
          {f.inWorkshop && box(t("score.workshop"), f.workshop, s.workshop, (workshop) => change({ workshop }))}
        </span>
      </td>
      {f.quizzes.map((q, i) => (
        <td key={i}>{box(t("score.quiz", { n: i + 1 }), q, s.quizPoints, (v) => change({ quizzes: f.quizzes.map((x, j) => (j === i ? v : x)) }))}</td>
      ))}
      <td>{box(t("score.project"), f.project, s.project, (project) => change({ project }))}</td>
      <td>{box(t("score.projectBonus"), f.projectBonus, s.projectBonus, (projectBonus) => change({ projectBonus }))}</td>
      <td className="num"><strong dir="ltr">{total} / {max}</strong>{bonus > 0 && <div className="tiny muted">{t("score.withBonus", { n: bonus })}</div>}</td>
      <td><input type="checkbox" aria-label={`${row.name}: ${t("teach.publish")}`} checked={f.published} onChange={(e) => change({ published: e.target.checked })} /></td>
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
      const { records } = await loadStudentRecords();
      const sheets = scoreSheets({ rows, records, scoring: s, sessions: book.sessions, t, rtl: locale === "ar" });
      downloadXlsx(`${courseId}-scores.xlsx`, sheets);
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack">
      <ScoringForm key={JSON.stringify(course.scoring || {})} courseId={courseId} course={course} />
      <div className="row-between">
        <p className="small muted" style={{ maxWidth: "70ch" }}>{t("score.how")}</p>
        <div className="row">
          <Button variant="secondary" size="sm" onClick={refresh} loading={busy}>{!busy && <RefreshCw aria-hidden="true" />}{t("att.refresh")}</Button>
          {isAdmin && rows.length > 0 && (
            <Button size="sm" onClick={download} loading={saving}>{!saving && <Download aria-hidden="true" />}{t("score.download")}</Button>
          )}
        </div>
      </div>
      {rows.length === 0 ? <Empty icon={Users}>{t("teach.noStudents")}</Empty> : (
        <div className="table-wrap" aria-label={L(course.title)}>
          <table className="table book">
            <thead>
              <tr>
                <th scope="col">{t("auth.name")}</th>
                <th scope="col">{t("score.sessions")} <span className="num" dir="ltr">/{s.sessionCount * s.sessionPoints}</span></th>
                <th scope="col">{t("score.tasks")} <span className="num" dir="ltr">/{s.taskCount * s.taskPoints}</span></th>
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
                <ScoreRow key={`${r.uid}-${s.quizCount}`} row={r} s={s} courseId={courseId} onSaved={(d) => change("manual", (list) => [...list.filter((x) => x.uid !== d.uid), d])} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

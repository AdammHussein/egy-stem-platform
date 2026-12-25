import { useState } from "react";
import { deleteDoc, doc } from "firebase/firestore";
import { RotateCcw } from "lucide-react";
import { db } from "../firebase/config";
import { errorMessage, saveAttendanceMark, saveCourseScores } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { scoringOf } from "../../../shared/logic/score.js";
import { Button, Field, Notice, useToast } from "./ui";

/** A mentor corrects one student's attendance: the same choices the instructor has. */
export function MentorAttendance({ s, onSaved }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const mark = (sessionId) => async (e) => {
    try {
      await saveAttendanceMark({ uid: s.uid, sessionId, courseId: s.courseId, status: e.target.value });
      onSaved();
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };
  return (
    <ul className="mentor-tasks">
      {s.book.cells.map((c, i) => (
        <li key={c.session.id} className="row-between">
          <span className="stack" style={{ gap: 2 }}>
            <strong><bdi>{i + 1}. {c.session.title}</bdi></strong>
            <span className="tiny muted">{c.session.liveAt ? fmtDate(c.session.liveAt) : t("att.notLive")}{c.minutes !== null && <> · <span className="num">{t("att.liveMin", { n: c.minutes, of: c.durationMin })}</span></>}</span>
          </span>
          <select className="select att" data-status={c.status} style={{ width: "auto" }} aria-label={`${s.name}: ${c.session.title}`} value={c.mark || ""} onChange={mark(c.session.id)}>
            <option value="">{t(`att.${c.auto}`)}</option>
            {["present", "partial", "recording", "absent"].map((x) => <option key={x} value={x}>{t(`att.${x}`)} ({t("att.byHand")})</option>)}
          </select>
        </li>
      ))}
    </ul>
  );
}

const text = (v) => (v === null || v === undefined ? "" : String(v));
const mark = (v, max) => (v === "" ? null : Math.min(Math.max(Number(v) || 0, 0), max));

/** Quiz, project and workshop marks, as a draft. The instructor publishes them, and then only the instructor changes them. */
export function MentorScores({ s, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const sc = scoringOf(s.book.course);
  const m = s.scores;
  const taken = Object.fromEntries(s.quizzes.filter((q) => q.slot && q.state === "done").map((q) => [q.slot, q]));
  const [f, setF] = useState(() => ({
    quizzes: Array.from({ length: sc.quizCount }, (_, i) => text(m?.quizzes?.[i])), project: text(m?.project), projectBonus: text(m?.projectBonus),
    days: Array.from({ length: sc.workshopCount }, (_, i) => m?.workshopDays?.[i] === true),
  }));
  const [busy, setBusy] = useState(false);
  if (m?.published) return <Notice>{t("mentor.scoresPublished")}</Notice>;
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      toast(t("dash.saved"));
      onSaved();
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  const save = (e) => {
    e.preventDefault();
    const dayed = f.days.some(Boolean) || m?.workshopDays?.length > 0;
    run(() => saveCourseScores({
      uid: s.uid, courseId: s.courseId, inWorkshop: m?.inWorkshop ?? s.book.mode === "full", workshop: dayed ? null : m?.workshop ?? null, workshopDays: dayed ? f.days : [], tasks: m?.tasks || [],
      quizzes: f.quizzes.map((q) => mark(q, sc.quizPoints)), project: mark(f.project, sc.project), projectBonus: mark(f.projectBonus, sc.projectBonus), published: false,
    }));
  };
  const box = (label, v, max, set, hint) => (
    <Field key={label} label={<>{label} <span className="muted num" dir="ltr">/{max}</span></>} hint={hint}><input className="input num" type="number" min="0" max={max} step="0.5" value={v} onChange={(e) => set(e.target.value)} /></Field>
  );
  return (
    <form className="stack" onSubmit={save}>
      <div className="form-grid scoring">
        {f.quizzes.map((q, i) => box(t("score.quiz", { n: i + 1 }), q, sc.quizPoints, (v) => setF({ ...f, quizzes: f.quizzes.map((x, j) => (j === i ? v : x)) }), taken[i + 1]?.points !== null && taken[i + 1]?.points !== undefined ? t("mentor.quizGot", { n: taken[i + 1].points }) : null))}
        {box(t("score.project"), f.project, sc.project, (project) => setF({ ...f, project }))}
        {box(t("score.projectBonus"), f.projectBonus, sc.projectBonus, (projectBonus) => setF({ ...f, projectBonus }))}
      </div>
      {s.book.mode === "full" && (
        <div className="row days">
          <span className="small">{t("score.workshop")}</span>
          {f.days.map((on, i) => <button key={i} type="button" aria-pressed={on} aria-label={t("score.workshopDay", { n: i + 1 })} onClick={() => setF({ ...f, days: f.days.map((x, j) => (j === i ? !x : x)) })}>{sc.workshopCount === 1 ? t("score.came") : i + 1}</button>)}
        </div>
      )}
      <p className="small muted">{t("mentor.scoresHow")}</p>
      <div className="row">
        <Button type="submit" size="sm" loading={busy}>{t("common.save")}</Button>
        {s.quizzes.filter((q) => q.state === "done" || q.state === "doing").map((q) => (
          <Button key={q.id} type="button" size="sm" variant="ghost" disabled={busy} onClick={() => window.confirm(t("quiz.againAsk", { name: s.name })) && run(() => deleteDoc(doc(db, "quizAttempts", `${q.id}_${s.uid}`)))}><RotateCcw aria-hidden="true" />{t("quiz.again")}: <bdi>{q.title}</bdi></Button>
        ))}
      </div>
    </form>
  );
}

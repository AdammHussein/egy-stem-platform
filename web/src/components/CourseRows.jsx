import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { useI18n } from "../i18n/I18nProvider";
import { STATUS_TONE } from "../lib/course";
import { safeLinks } from "../lib/links";
import { taskStatus, toMillis } from "../lib/data";
import { quizState } from "../../../shared/logic/quizImport.js";
import { Pill } from "./ui";

/** One task, with how it stands for this student. */
export function TaskRow({ task, submission, grade }) {
  const { t, fmtDate } = useI18n();
  const status = taskStatus(task, submission, grade);
  return (
    <Link to={`/tasks/${task.id}`} className="task-row">
      <div>
        <h3 style={{ fontSize: "1rem" }}>{task.title}</h3>
        <span className="tiny muted">{t("course.due", { date: fmtDate(task.dueAt) })}</span>
      </div>
      <div className="row">
        {grade && <strong className="num">{grade.score}/{grade.maxScore}</strong>}
        <Pill tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Pill>
      </div>
    </Link>
  );
}

export function QuizRow({ quiz: q, attempt, now }) {
  const { t, fmtDate } = useI18n();
  const status = attempt?.submittedAt ? "done" : attempt ? "doing" : quizState({ openAt: toMillis(q.openAt), dueAt: toMillis(q.dueAt) }, now);
  return (
    <Link to={`/quiz/${q.id}`} className="task-row">
      <div>
        <h3 style={{ fontSize: "1rem" }}>{q.title}</h3>
        <span className="tiny muted num">{t("quiz.count", { n: q.count })}{q.durationMin ? ` · ${t("common.minutes", { n: q.durationMin })}` : ""}{q.dueAt ? ` · ${t("quiz.until", { date: fmtDate(q.dueAt) })}` : ""}</span>
      </div>
      <Pill tone={{ done: "ok", doing: "warn", open: "info" }[status] || ""}>{t(`quiz.is.${status}`)}</Pill>
    </Link>
  );
}

/** The websites and programs a course uses. Nothing shows when there are none. */
export function CourseLinks({ course }) {
  const { t } = useI18n();
  const list = safeLinks(course?.links);
  if (!list.length) return null;
  return (
    <section className="panel" aria-labelledby="links-h">
      <div className="panel-title"><h2 id="links-h" style={{ fontSize: "1.0625rem" }}>{t("links.title")}</h2></div>
      <ul className="course-links">
        {list.map((l) => (
          <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer"><span><strong dir="auto">{l.title}</strong>{l.note && <small dir="auto">{l.note}</small>}</span><ExternalLink aria-hidden="true" /></a></li>
        ))}
      </ul>
    </section>
  );
}

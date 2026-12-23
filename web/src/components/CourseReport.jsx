/* eslint-disable react-refresh/only-export-components */
import { useI18n } from "../i18n/I18nProvider";
import { Pill, Progress } from "./ui";

export const STATUS_TONES = { present: "ok", watched: "ok", partial: "info", recording: "info", absent: "bad", pending: "" };

/** One student's score by part, and their attendance session by session. */
export default function CourseReport({ book, showGrades = true, showAttendance = true }) {
  const { t } = useI18n();
  const { parts, tasks, bonus } = book.score;
  return (
    <div className="report">
      {showGrades && <dl className="report-parts">
        {Object.entries(parts).filter(([id]) => showAttendance || id !== "sessions").map(([id, p]) => (
          <div key={id}>
            <dt>{t(`score.${id}`)}</dt>
            <dd className="num" dir="ltr">{p.got} / {p.max}</dd>
            <Progress value={p.max ? (p.got / p.max) * 100 : 0} label={t(`score.${id}`)} />
            {id === "workshop" && book.mode && <dd className="small muted">{t(`feed.${book.mode}`)}</dd>}
          </div>
        ))}
        {bonus > 0 && <div><dt>{t("score.bonus")}</dt><dd className="num" dir="ltr">+{bonus}</dd></div>}
      </dl>}
      {showGrades && tasks.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <h3 className="small">{t("score.tasks")}</h3>
          <ol className="report-sessions">
            {tasks.map((x, i) => (
              <li key={i}>
                <span>{t("score.task", { n: i + 1 })}</span>
                <span className="num" dir="ltr">{x.got ?? "–"} / {x.max}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {showAttendance && book.cells.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <h3 className="small">{t("att.title")}</h3>
          <ol className="report-sessions">
            {book.cells.map((c, i) => (
              <li key={c.session.id}>
                <span dir="auto">{i + 1}. {c.session.title}</span>
                <Pill tone={STATUS_TONES[c.status]} icon={false}>{t(`att.${c.status}`)}</Pill>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function Total({ score }) {
  const { t } = useI18n();
  return <p className="grade-total num" dir="ltr"><span className="sr-only">{t("score.total")}: </span>{score.total} <small>/ {score.max}</small></p>;
}

/** The course total as one long row of lamps. */
export function TotalMeter({ score }) {
  const { t } = useI18n();
  return <div className="meter"><Progress value={score.max ? (score.total / score.max) * 100 : 0} label={t("score.total")} /></div>;
}

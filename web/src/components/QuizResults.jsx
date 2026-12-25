import { useI18n } from "../i18n/I18nProvider";
import { Pill } from "./ui";

const TONES = { done: "ok", doing: "warn", open: "info", missed: "bad", soon: "" };

/** A student's quizzes, one line each: taken or not, and the marks where the viewer may see them. */
export default function QuizResults({ quizzes }) {
  const { t, fmtDate } = useI18n();
  if (!quizzes.length) return <p className="small muted">{t("board.noQuizzes")}</p>;
  return (
    <ul className="mentor-tasks">
      {quizzes.map((q) => (
        <li key={q.id} className="row-between">
          <span className="stack" style={{ gap: 2 }}>
            <strong><bdi>{q.title}</bdi></strong>
            <span className="row"><Pill tone={TONES[q.state]} icon={false}>{t(`board.quiz.${q.state}`)}</Pill>{q.at > 0 && <span className="tiny muted">{fmtDate(new Date(q.at))}</span>}{q.state === "open" && q.dueAt && <span className="tiny muted">{t("quiz.until", { date: fmtDate(new Date(q.dueAt)) })}</span>}</span>
          </span>
          {q.right !== null && q.right !== undefined && <span className="num" dir="ltr">{q.right} / {q.count}</span>}
        </li>
      ))}
    </ul>
  );
}

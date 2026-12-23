import { useI18n } from "../i18n/I18nProvider";
import { answerText } from "../lib/answerText";
import { questionsOf } from "../../../shared/logic/team.js";

/** An application read back: its fields, then the committee's questions with their answers. */
export default function Answers({ x, details = true }) {
  const { t, L } = useI18n();
  const say = answerText(t);
  const facts = details ? [["name", x.name], ["email", x.email], ["whatsapp", x.whatsapp], ["school", x.school], ["grade", say.grade(x)], ["enrolled", [say.word(x.enrolled), say.levels(x)].filter(Boolean).join(t("common.comma"))]] : [];
  const link = (v) => (/^https:\/\//i.test(v) ? <a className="link" dir="ltr" href={v} target="_blank" rel="noreferrer">{v}</a> : v);
  return (
    <dl className="answers">
      {facts.map(([k, v]) => <div key={k} className="fact"><dt>{t(`join.${k}`)}</dt><dd dir="auto">{v || "—"}</dd></div>)}
      {questionsOf(x.committee).map((q) => <div key={q.key}><dt>{L(q.label)}</dt><dd dir="auto">{q.kind === "choice" ? say.word(x.answers?.[q.key]) : link(x.answers?.[q.key] || "—")}</dd></div>)}
      {x.about && <div><dt>{t("join.about")}</dt><dd dir="auto">{x.about}</dd></div>}
    </dl>
  );
}

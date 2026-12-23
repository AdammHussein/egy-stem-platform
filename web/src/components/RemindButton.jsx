import { MessageCircle } from "lucide-react";
import { logSend } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { missingTasks, reminderText, whatsappText } from "../../../shared/logic/outreach.js";

/** Opens the staff member's own WhatsApp with the student's missing tasks already written. They press send. */
export default function RemindButton({ student, courseId, courseTitle, tasks, submittedIds, now }) {
  const { t } = useI18n();
  const open = missingTasks({ tasks, submittedIds, now });
  if (!student.whatsapp) return <span className="tiny muted">{t("out.noNumber")}</span>;
  if (!open.length) return <span className="tiny muted">{t("out.nothingMissing")}</span>;
  const locale = student.locale === "en" ? "en" : "ar";
  const text = reminderText({
    name: student.name, course: courseTitle?.[locale] || courseTitle?.ar || courseTitle?.en || courseId, tasks: open, locale,
    url: `${window.location.origin}${import.meta.env.BASE_URL}courses/${courseId}`,
  });
  return (
    <a
      className="btn secondary sm" href={whatsappText(student.whatsapp, text)} target="_blank" rel="noreferrer"
      aria-label={`${t("out.remind")}: ${student.name}`}
      onClick={() => logSend({ uid: student.uid, channel: "whatsapp", title: "Task reminder", status: "opened", courseId }).catch(() => {})}
    >
      <MessageCircle aria-hidden="true" />{t("out.remind")} <span className="num">({open.length})</span>
    </a>
  );
}

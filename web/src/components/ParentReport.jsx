import { useState } from "react";
import { Copy, FileText, MessageCircle } from "lucide-react";
import { logSend } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { parentReport, reportFacts } from "../../../shared/logic/parentReport.js";
import { whatsappText } from "../../../shared/logic/outreach.js";
import { Button, useToast } from "./ui";

/**
 * A report for the parent, written from the records, to read and change before it opens in the staff member's own WhatsApp.
 * parent: { name, phone }, which only admins have. Everyone else picks the parent in WhatsApp.
 */
export default function ParentReport({ student, parent, courseId, courseTitle, cells, tasks, quizzes, score }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [draft, setDraft] = useState(null); // { locale, text }
  if (!can("messages")) return null;
  const write = (locale) => setDraft({
    locale,
    text: parentReport({
      name: (locale === "ar" && student.nameAr) || student.name, parent: parent?.name, locale, now: Date.now(),
      course: courseTitle?.[locale] || courseTitle?.ar || courseTitle?.en || courseId, facts: reportFacts({ cells, tasks, quizzes, score }),
    }),
  });
  const link = draft && (parent?.phone ? whatsappText(parent.phone, draft.text) : `https://wa.me/?text=${encodeURIComponent(draft.text)}`);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div><Button size="sm" variant="secondary" aria-expanded={Boolean(draft)} onClick={() => (draft ? setDraft(null) : write("ar"))}><FileText aria-hidden="true" />{t(draft ? "files.close" : "report.button")}</Button></div>
      {draft && (
        <div className="stack report-draft" style={{ gap: 12 }}>
          <div className="days" role="group" aria-label={t("report.language")}>
            {[["ar", "العربية"], ["en", "English"]].map(([k, label]) => <button key={k} type="button" aria-pressed={draft.locale === k} onClick={() => write(k)}>{label}</button>)}
          </div>
          <textarea className="textarea" rows={14} dir={draft.locale === "ar" ? "rtl" : "ltr"} aria-label={t("report.button")} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
          <p className="small muted">{parent?.phone ? <>{t("report.goesTo")} <bdi>{parent.name}</bdi> <span dir="ltr">{parent.phone}</span></> : t("report.pick")}</p>
          <div className="row">
            <a className="btn primary sm" href={link} target="_blank" rel="noreferrer" onClick={() => logSend({ uid: student.uid, channel: "whatsapp", title: "Parent report", status: "opened", courseId }).catch(() => {})}><MessageCircle aria-hidden="true" />{t("out.openWhatsapp")}</a>
            <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(draft.text).then(() => toast(t("out.copied")), () => toast(t("err.generic")))}><Copy aria-hidden="true" />{t("report.copy")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

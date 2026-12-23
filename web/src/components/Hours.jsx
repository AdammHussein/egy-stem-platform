import { useI18n } from "../i18n/I18nProvider";
import { toTime } from "../../../shared/logic/staff.js";

/** "Sat, Sun · 16:00 – 20:00" */
export default function Hours({ hours }) {
  const { t } = useI18n();
  if (!hours) return <span className="muted">{t("staff.anyTime")}</span>;
  const days = hours.days.length === 7 ? t("staff.everyDay") : [6, 7, 1, 2, 3, 4, 5].filter((d) => hours.days.includes(d)).map((d) => t(`day.${d}`)).join(t("common.comma"));
  return <span>{days} · <span className="num" dir="ltr" style={{ whiteSpace: "nowrap" }}>{toTime(hours.from)} – {toTime(hours.to)}</span></span>;
}

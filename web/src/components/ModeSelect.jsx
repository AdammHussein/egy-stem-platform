import { useI18n } from "../i18n/I18nProvider";
import { MODES } from "../../../shared/logic/score.js";

/** Online, or the full course with the workshop. Empty until someone chooses. */
export default function ModeSelect({ value, onChange, name, disabled }) {
  const { t } = useI18n();
  return (
    <select className="select mode-select" value={value || ""} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label={name ? `${name}: ${t("score.mode")}` : t("score.mode")}>
      {!value && <option value="" disabled>{t("score.modePick")}</option>}
      {MODES.map((m) => <option key={m} value={m}>{t(`feed.${m}`)}</option>)}
    </select>
  );
}

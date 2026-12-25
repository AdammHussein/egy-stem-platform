import { useI18n } from "../i18n/I18nProvider";
import { BUDDIES } from "../lib/buddy";
import Zaki from "./Zaki";

/** Boy with Zaki, or girl with Farida. */
export default function BuddyPicker({ value, onChange }) {
  const { t } = useI18n();
  return (
    <div className="buddies" role="radiogroup" aria-label={t("buddy.title")}>
      {BUDDIES.map((id) => (
        <label key={id} className="buddy">
          <input type="radio" name="buddy" className="sr-only" checked={value === id} onChange={() => onChange(id)} />
          {/* Always her usual look here, whatever was chosen on this device before */}
          <Zaki who={id} look="buns-brown" outfit="stem" mood={value === id ? "happy" : "idle"} />
          <strong>{t(`buddy.${id}`)}</strong>
          <span className="tiny muted">{t(`buddy.${id}With`)}</span>
        </label>
      ))}
    </div>
  );
}

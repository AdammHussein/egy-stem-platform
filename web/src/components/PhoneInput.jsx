import { useMemo, useState } from "react";
import { useI18n } from "../i18n/I18nProvider";
import { COUNTRIES, digits, readPhone, writePhone } from "../../../shared/logic/contact.js";

const ARAB = 22; // the first ones in COUNTRIES
const NAMES = { ar: { PS: "فلسطين" }, en: { PS: "Palestine" } };

/** A country with its code, and a box that takes digits only. `value` is the whole number, like +201001234567. */
export default function PhoneInput({ value, onChange, label, invalid }) {
  const { t, locale } = useI18n();
  const [p, setP] = useState(() => readPhone(value));
  const groups = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    const list = COUNTRIES.map(([id, dial]) => ({ id, dial, name: NAMES[locale]?.[id] || names.of(id) }));
    return [list.slice(0, ARAB), list.slice(ARAB).sort((a, b) => a.name.localeCompare(b.name, locale))];
  }, [locale]);
  const set = (next) => { setP(next); onChange(writePhone(next.country, next.number)); };
  const option = (c) => <option key={c.id} value={c.id}>{`${c.name} \u200e+${c.dial}`}</option>;
  return (
    <span className="phone">
      <select className="select" aria-label={`${label}: ${t("phone.country")}`} value={p.country} onChange={(e) => set({ ...p, country: e.target.value })}>
        {groups[0].map(option)}
        <optgroup label={t("phone.others")}>{groups[1].map(option)}</optgroup>
      </select>
      <input
        className="input num" dir="ltr" type="tel" inputMode="numeric" autoComplete="off" maxLength={18} aria-label={label} aria-invalid={Boolean(invalid)}
        placeholder={p.country === "EG" ? "1001234567" : ""} value={p.number} onChange={(e) => set({ ...p, number: digits(e.target.value) })}
      />
    </span>
  );
}

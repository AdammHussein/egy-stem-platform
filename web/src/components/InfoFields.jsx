import { useI18n } from "../i18n/I18nProvider";
import { GOVERNORATES } from "../lib/governorates";
import { emailText } from "../../../shared/logic/contact.js";
import PhoneInput from "./PhoneInput";
import { Field } from "./ui";

/** A student's details, as the student or an admin fills them in. `set(key)` returns the change handler. */
export default function InfoFields({ f, set, errors, parent }) {
  const { t, locale } = useI18n();
  const text = (k, props) => (
    <Field label={t(`info.${k}`)} error={errors[k]} className={props?.full ? "full" : ""}>
      <input className="input" maxLength={props?.max || 120} dir={props?.dir} type={props?.type || "text"} autoComplete={props?.auto || "off"} value={f[k]} onChange={(e) => set(k)(k === "email" ? { target: { value: emailText(e.target.value) } } : e)} aria-invalid={Boolean(errors[k])} />
    </Field>
  );
  const phone = (k) => (
    <Field label={t(`info.${k}`)} error={errors[k]}>
      <PhoneInput label={t(`info.${k}`)} value={f[k]} invalid={errors[k]} onChange={(v) => set(k)({ target: { value: v } })} />
    </Field>
  );
  return (
    <>
      <div className="form-grid">
        {text("nameAr", { dir: "rtl" })}
        {text("nameEn", { dir: "ltr" })}
        {text("email", { dir: "ltr", type: "email", auto: "email" })}
        {phone("whatsapp")}
        <Field label={t("info.governorate")} error={errors.governorate}>
          <select className="select" value={f.governorate} onChange={set("governorate")} aria-invalid={Boolean(errors.governorate)}>
            <option value="">—</option>
            {GOVERNORATES.map(([en, ar]) => <option key={en} value={en}>{locale === "ar" ? ar : en}</option>)}
          </select>
        </Field>
        {text("gradeLevel", { max: 60 })}
        {text("school", { full: true })}
      </div>
      <h2 style={{ fontSize: "1.0625rem" }}>{t(parent ? "info.parent" : "info.parentOptional")}</h2>
      <div className="form-grid">
        {text("parentName", { max: 80 })}
        {phone("parentPhone")}
        <Field label={t("consent.relation")} error={errors.relation}>
          <select className="select" value={f.relation} onChange={set("relation")} aria-invalid={Boolean(errors.relation)}>
            <option value="">—</option>
            {["mother", "father", "guardian"].map((r) => <option key={r} value={r}>{t(`consent.${r}`)}</option>)}
          </select>
        </Field>
      </div>
    </>
  );
}

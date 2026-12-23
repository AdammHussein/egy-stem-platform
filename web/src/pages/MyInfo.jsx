import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc } from "firebase/firestore";
import { db } from "../firebase/config";
import { errorMessage, saveMyInfo } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { GOVERNORATES } from "../lib/governorates";
import { Button, Field, Notice, PageSkeleton, useToast } from "../components/ui";

const PHONE = /^[+0-9 ]{8,20}$/;

/** The student's details for the admin's records. Guardian details are required under 18. */
export default function MyInfo() {
  const { user, profile } = useAuth();
  const info = useLive(doc(db, "studentInfo", user.uid), `info-${user.uid}`);
  const contact = useLive(doc(db, "contacts", user.uid), `contact-${user.uid}`);
  const consent = useLive(doc(db, "consents", user.uid), `consent-${user.uid}`);
  const id = useLive(doc(db, "studentIds", user.uid), `code-${user.uid}`);
  if (info.loading || contact.loading || consent.loading || !profile) return <PageSkeleton />;
  return <InfoForm user={user} code={id.data?.code} adult={profile.ageGroup === "18+"} saved={{ ...consent.data, ...info.data, whatsapp: contact.data?.whatsapp }} />;
}

function InfoForm({ user, code, adult, saved }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [f, setF] = useState(() => Object.fromEntries(
    ["nameAr", "nameEn", "email", "whatsapp", "governorate", "school", "gradeLevel", "parentName", "parentPhone", "relation"]
      .map((k) => [k, saved[k] || (k === "email" ? user.email : "") || ""])
  ));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const check = () => {
    const bad = {};
    const need = ["nameAr", "nameEn", "email", "whatsapp", "governorate", "school", "gradeLevel", ...(adult ? [] : ["parentName", "parentPhone", "relation"])];
    for (const k of need) if (!f[k].trim()) bad[k] = t("common.required");
    if (!bad.nameAr && !(/[\u0600-\u06ff]/.test(f.nameAr) && f.nameAr.trim().length >= 3)) bad.nameAr = t("info.badNameAr");
    if (!bad.nameEn && !/^[A-Za-z][A-Za-z .'-]{2,}$/.test(f.nameEn.trim())) bad.nameEn = t("info.badNameEn");
    if (!bad.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) bad.email = t("info.badEmail");
    for (const k of ["whatsapp", "parentPhone"]) if (!bad[k] && f[k].trim() && !PHONE.test(f[k].trim())) bad[k] = t("info.badPhone");
    if (!bad.school && f.school.trim().length < 2) bad.school = t("common.required");
    return bad;
  };

  const submit = async (e) => {
    e.preventDefault();
    const bad = check();
    setErrors(bad);
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      await saveMyInfo(user.uid, f);
      toast(t("dash.saved"));
      navigate("/learn");
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const text = (k, props) => (
    <Field label={t(`info.${k}`)} error={errors[k]} className={props?.full ? "full" : ""}>
      <input className="input" maxLength={props?.max || 120} dir={props?.dir} type={props?.type || "text"} autoComplete={props?.auto || "off"} value={f[k]} onChange={set(k)} aria-invalid={Boolean(errors[k])} />
    </Field>
  );

  return (
    <div className="auth-page">
      <form className="auth-card" style={{ maxWidth: 640 }} onSubmit={submit} noValidate>
        <h1>{t("info.title")}</h1>
        {code && <p>{t("info.code")}: <strong className="num" dir="ltr">{code}</strong></p>}
        <p className="small muted">{t("info.who")}</p>
        {Object.keys(errors).length > 0 && <Notice tone="bad">{t("info.fix")}</Notice>}
        <div className="form-grid">
          {text("nameAr", { dir: "rtl" })}
          {text("nameEn", { dir: "ltr" })}
          {text("email", { dir: "ltr", type: "email", auto: "email" })}
          {text("whatsapp", { dir: "ltr", type: "tel", max: 20, auto: "tel" })}
          <Field label={t("info.governorate")} error={errors.governorate}>
            <select className="select" value={f.governorate} onChange={set("governorate")} aria-invalid={Boolean(errors.governorate)}>
              <option value="">—</option>
              {GOVERNORATES.map(([en, ar]) => <option key={en} value={en}>{locale === "ar" ? ar : en}</option>)}
            </select>
          </Field>
          {text("gradeLevel", { max: 60 })}
          {text("school", { full: true })}
        </div>
        <h2 style={{ fontSize: "1.0625rem" }}>{t(adult ? "info.parentOptional" : "info.parent")}</h2>
        <div className="form-grid">
          {text("parentName", { max: 80 })}
          {text("parentPhone", { dir: "ltr", type: "tel", max: 20 })}
          <Field label={t("consent.relation")} error={errors.relation}>
            <select className="select" value={f.relation} onChange={set("relation")} aria-invalid={Boolean(errors.relation)}>
              <option value="">—</option>
              {["mother", "father", "guardian"].map((r) => <option key={r} value={r}>{t(`consent.${r}`)}</option>)}
            </select>
          </Field>
        </div>
        <Button type="submit" block loading={busy}>{t("common.save")}</Button>
      </form>
    </div>
  );
}

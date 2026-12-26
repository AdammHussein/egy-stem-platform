import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword, deleteUser, updateProfile } from "firebase/auth";
import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { setBuddy } from "../lib/buddy";
import { emailOk, emailText, phoneOk } from "../../../shared/logic/contact.js";
import AuthCard from "../components/AuthCard";
import BuddyPicker from "../components/BuddyPicker";
import PhoneInput from "../components/PhoneInput";
import { Button, Field, Notice } from "../components/ui";

/** Firebase's own refusals, and the box each one belongs under. */
const FIELD_OF = { "auth/email-already-in-use": "email", "auth/invalid-email": "email", "auth/weak-password": "password" };

function Register() {
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", ageGroup: "", buddy: "", locale });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); // what belongs to no box, such as no internet
  const [errors, setErrors] = useState({});
  const page = useRef(null);
  const put = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((x) => ({ ...x, [k]: "" }));
  };
  const set = (k) => (e) => put(k, e.target.value);
  const refuse = (bad) => {
    setErrors(bad);
    requestAnimationFrame(() => page.current?.querySelector('[data-bad="true"] input, [aria-invalid="true"]')?.focus());
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    const bad = {};
    if (!form.buddy) bad.buddy = t("auth.pickBuddy");
    if (!form.name.trim()) bad.name = t("common.required");
    if (!emailOk(form.email)) bad.email = t(form.email ? "info.badEmail" : "common.required");
    if (!phoneOk(form.phone)) bad.phone = t(form.phone ? "info.badPhone" : "common.required");
    if (form.password.length < 8) bad.password = t(form.password ? "err.auth/weak-password" : "common.required");
    if (!form.ageGroup) bad.ageGroup = t("common.required");
    if (Object.keys(bad).length) return refuse(bad);
    setErrors({});
    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password);
      try {
        // Name, age group, language, the chosen helper and the WhatsApp number. The rest is asked for on /my-info. No role/enrollment: the server controls those.
        const batch = writeBatch(db);
        batch.set(doc(db, "users", cred.user.uid), {
          name: form.name.trim().slice(0, 80),
          locale: form.locale,
          ageGroup: form.ageGroup,
          buddy: form.buddy,
          leaderboardOptIn: false,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, "contacts", cred.user.uid), { whatsapp: form.phone, updatedAt: serverTimestamp() });
        await batch.commit();
        await updateProfile(cred.user, { displayName: form.name.trim().slice(0, 80) });
      } catch (err) {
        await deleteUser(cred.user).catch(() => {});
        throw err;
      }
      setLocale(form.locale);
      navigate(form.ageGroup === "18+" ? "/my-info" : "/consent", { replace: true });
    } catch (err) {
      const known = t(`err.${err.code}`);
      const msg = known === `err.${err.code}` ? t("err.generic") : known;
      const field = FIELD_OF[err.code];
      if (field) refuse({ [field]: field === "email" && known !== msg ? t("info.badEmail") : msg });
      else setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page" ref={page}>
      <AuthCard onSubmit={handleRegister}>
        <h1>{t("auth.registerTitle")}</h1>
        <div className="field" data-bad={Boolean(errors.buddy)}>
          <BuddyPicker value={form.buddy} onChange={(buddy) => { setBuddy(buddy); put("buddy", buddy); }} />
          {errors.buddy && <small className="err" role="alert">{errors.buddy}</small>}
        </div>
        <Field label={t("auth.name")} error={errors.name}>
          <input className="input" autoComplete="name" maxLength={80} aria-invalid={Boolean(errors.name)} required value={form.name} onChange={set("name")} />
        </Field>
        <Field label={t("auth.email")} error={errors.email}>
          <input className="input" type="email" dir="ltr" autoComplete="email" aria-invalid={Boolean(errors.email)} required value={form.email} onChange={(e) => put("email", emailText(e.target.value))} />
        </Field>
        <Field label={t("info.whatsapp")} error={errors.phone}>
          <PhoneInput label={t("info.whatsapp")} value={form.phone} invalid={errors.phone} onChange={(v) => put("phone", v)} />
        </Field>
        <Field label={t("auth.password")} hint={t("auth.passwordHint")} error={errors.password}>
          <input className="input" type="password" dir="ltr" autoComplete="new-password" minLength={8} aria-invalid={Boolean(errors.password)} required value={form.password} onChange={set("password")} />
        </Field>
        <div className="form-grid">
          <Field label={t("auth.ageGroup")} error={errors.ageGroup}>
            <select className="select" required aria-invalid={Boolean(errors.ageGroup)} value={form.ageGroup} onChange={set("ageGroup")}>
              <option value="" disabled>—</option>
              <option value="8-12">{t("auth.age8")}</option>
              <option value="13-17">{t("auth.age13")}</option>
              <option value="18+">{t("auth.age18")}</option>
            </select>
          </Field>
          <Field label={t("auth.language")}>
            <select className="select" value={form.locale} onChange={set("locale")}>
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </Field>
        </div>
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" block loading={busy}>{t("auth.register")}</Button>
        <p className="small muted">{t("auth.agree")} <Link className="link" to="/privacy" target="_blank">{t("footer.privacy")}</Link></p>
        <p className="foot">
          {t("auth.haveAccount")} <Link to="/login">{t("nav.login")}</Link>
        </p>
      </AuthCard>
    </div>
  );
}

export default Register;

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword, deleteUser, updateProfile } from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { setBuddy } from "../lib/buddy";
import { emailOk, emailText } from "../../../shared/logic/contact.js";
import AuthCard from "../components/AuthCard";
import BuddyPicker from "../components/BuddyPicker";
import { Button, Field, Notice } from "../components/ui";

function Register() {
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", ageGroup: "", buddy: "", locale });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim() || !form.ageGroup || !form.buddy) return setError(t("common.required"));
    if (!emailOk(form.email)) return setError(t("info.badEmail"));
    if (form.password.length < 8) return setError(t("err.auth/weak-password"));
    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password);
      try {
        // Name, age group, language and the chosen helper. The rest is asked for on /my-info. No role/enrollment: the server controls those.
        await setDoc(doc(db, "users", cred.user.uid), {
          name: form.name.trim().slice(0, 80),
          locale: form.locale,
          ageGroup: form.ageGroup,
          buddy: form.buddy,
          leaderboardOptIn: false,
          createdAt: serverTimestamp(),
        });
        await updateProfile(cred.user, { displayName: form.name.trim().slice(0, 80) });
      } catch (err) {
        await deleteUser(cred.user).catch(() => {});
        throw err;
      }
      setLocale(form.locale);
      navigate(form.ageGroup === "18+" ? "/my-info" : "/consent", { replace: true });
    } catch (err) {
      const msg = t(`err.${err.code}`);
      setError(msg === `err.${err.code}` ? t("err.generic") : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthCard onSubmit={handleRegister}>
        <h1>{t("auth.registerTitle")}</h1>
        {error && <Notice tone="bad">{error}</Notice>}
        <BuddyPicker value={form.buddy} onChange={(buddy) => { setBuddy(buddy); setForm((f) => ({ ...f, buddy })); }} />
        <Field label={t("auth.name")}>
          <input className="input" autoComplete="name" maxLength={80} required value={form.name} onChange={set("name")} />
        </Field>
        <Field label={t("auth.email")}>
          <input className="input" type="email" dir="ltr" autoComplete="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: emailText(e.target.value) }))} />
        </Field>
        <Field label={t("auth.password")} hint={t("auth.passwordHint")}>
          <input className="input" type="password" dir="ltr" autoComplete="new-password" minLength={8} required value={form.password} onChange={set("password")} />
        </Field>
        <div className="form-grid">
          <Field label={t("auth.ageGroup")}>
            <select className="select" required value={form.ageGroup} onChange={set("ageGroup")}>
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
        <p className="tiny muted">{t("auth.privacy")}</p>
        <Button type="submit" block loading={busy}>{t("auth.register")}</Button>
        <p className="foot">
          {t("auth.haveAccount")} <Link to="/login">{t("nav.login")}</Link>
        </p>
      </AuthCard>
    </div>
  );
}

export default Register;

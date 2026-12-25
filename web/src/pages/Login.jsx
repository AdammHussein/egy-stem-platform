import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { requestPasswordLink } from "../lib/passwordLink";
import AuthCard from "../components/AuthCard";
import { Button, Field, Notice } from "../components/ui";

/** intro: shown in the Windows player, which stays on its page after signing in and has no sign-up link. */
export function LoginForm({ intro }) {
  const { t, locale } = useI18n();
  const { ended } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || ""); // filled in after choosing a new password
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!intro) navigate(location.state?.from || "/learn", { replace: true });
    } catch (err) {
      setError(t(`err.${err.code}`) === `err.${err.code}` ? t("err.generic") : t(`err.${err.code}`));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setInfo("");
    if (!email) return setError(t("auth.email") + ": " + t("common.required"));
    setError("");
    try {
      await requestPasswordLink(email, locale);
      setInfo(t("auth.resetSent"));
    } catch (err) {
      setError(t(`err.${err.code}`));
    }
  };

  return (
    <AuthCard onSubmit={handleLogin}>
        <h1>{t("auth.loginTitle")}</h1>
        {intro && <p className="small muted">{intro}</p>}
        {ended && !error && <Notice tone="warn">{t({ removed: "del.youGone", moved: "device.youMoved" }[ended] || "device.youOut")}</Notice>}
        {error && <Notice tone="bad">{error}</Notice>}
        {info && <Notice tone="ok">{info}</Notice>}
        <Field label={t("auth.email")}>
          <input className="input" type="email" dir="ltr" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={t("auth.password")}>
          <input className="input" type="password" dir="ltr" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" block loading={busy}>{t("auth.login")}</Button>
        <button type="button" className="btn ghost sm" onClick={handleReset}>{t("auth.forgot")}</button>
        {!intro && (
          <p className="foot">
            {t("auth.noAccount")} <Link to="/register">{t("nav.register")}</Link>
          </p>
        )}
    </AuthCard>
  );
}

function Login() {
  return <div className="auth-page"><LoginForm /></div>;
}

export default Login;

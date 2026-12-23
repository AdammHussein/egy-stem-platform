import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { auth } from "../firebase/config";
import { hasChosenLocale, useI18n } from "../i18n/I18nProvider";
import { requestPasswordLink } from "../lib/passwordLink";
import AuthCard from "../components/AuthCard";
import { Button, Field, Notice, Skeleton } from "../components/ui";

const DEAD = ["auth/expired-action-code", "auth/invalid-action-code", "auth/user-not-found", "auth/user-disabled"];

/** Where the button in the "change your password" email leads. Firebase checks the one-time code and saves the new password. */
export default function ResetPassword() {
  const { t, locale, setLocale } = useI18n();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const code = params.get("oobCode") || "";
  const mode = params.get("mode") || "resetPassword";
  const lang = params.get("lang");
  const [step, setStep] = useState(code ? "checking" : "dead"); // checking | form | done | dead | offline
  const [email, setEmail] = useState("");
  const [f, setF] = useState({ password: "", again: "" });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const say = (err) => {
    const msg = t(`err.${err.code}`);
    return msg === `err.${err.code}` ? t("err.generic") : msg;
  };

  useEffect(() => {
    // Firebase sends every kind of account email to this address: the others go on to its own page.
    if (code && mode !== "resetPassword") return void window.location.replace(`https://${auth.app.options.authDomain}/__/auth/action${search}`);
    if ((lang === "ar" || lang === "en") && !hasChosenLocale()) setLocale(lang); // opened on a new device: the language they asked in
    if (!code) return undefined;
    let gone = false;
    verifyPasswordResetCode(auth, code).then(
      (address) => { if (!gone) { setEmail(address); setStep("form"); } },
      (err) => { if (!gone) setStep(DEAD.includes(err.code) ? "dead" : "offline"); },
    );
    return () => { gone = true; };
  }, [code, mode, lang, search, setLocale]);

  const save = async (e) => {
    e.preventDefault();
    const bad = {};
    if (f.password.length < 8) bad.password = t("err.auth/weak-password");
    else if (f.password !== f.again) bad.again = t("reset.different");
    setErrors(bad);
    setError("");
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      await confirmPasswordReset(auth, code, f.password);
      setF({ password: "", again: "" });
      setStep("done");
    } catch (err) {
      if (DEAD.includes(err.code)) setStep("dead");
      else setError(say(err));
    } finally {
      setBusy(false);
    }
  };
  const again = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError(`${t("auth.email")}: ${t("common.required")}`);
    setBusy(true);
    try {
      await requestPasswordLink(email, locale);
      setSent(true);
    } catch (err) {
      setError(say(err));
    } finally {
      setBusy(false);
    }
  };
  const password = (k, label, hint) => (
    <Field label={t(label)} hint={hint} error={errors[k]}>
      <input
        className="input" type={show ? "text" : "password"} dir="ltr" autoComplete="new-password" required minLength={8}
        aria-invalid={Boolean(errors[k])} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))}
      />
    </Field>
  );

  return (
    <div className="auth-page">
      <AuthCard onSubmit={step === "form" ? save : step === "dead" ? again : (e) => e.preventDefault()}>
        {step === "checking" && <Skeleton h={220} />}
        {step === "form" && (
          <>
            <h1>{t("reset.title")}</h1>
            <p className="small muted">{t("reset.account")} <bdi>{email}</bdi></p>
            <input type="email" className="sr-only" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
            {error && <Notice tone="bad">{error}</Notice>}
            {password("password", "reset.new", t("auth.passwordHint"))}
            {password("again", "reset.again")}
            <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />{t("reset.show")}</label>
            <Button type="submit" block loading={busy}>{t("reset.save")}</Button>
          </>
        )}
        {step === "done" && (
          <>
            <h1>{t("reset.done")}</h1>
            <Notice tone="ok">{t("reset.doneText")}</Notice>
            <Link className="btn primary block" to="/login" state={{ email }}>{t("auth.login")}</Link>
          </>
        )}
        {step === "dead" && (
          <>
            <h1>{t("reset.dead")}</h1>
            <p className="small muted">{t("reset.deadText")}</p>
            {error && <Notice tone="bad">{error}</Notice>}
            {sent ? <Notice tone="ok">{t("auth.resetSent")}</Notice> : (
              <>
                <Field label={t("auth.email")}><input className="input" type="email" dir="ltr" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
                <Button type="submit" block loading={busy}>{t("reset.newLink")}</Button>
              </>
            )}
          </>
        )}
        {step === "offline" && (
          <>
            <h1>{t("reset.title")}</h1>
            <Notice tone="bad">{t("err.auth/network-request-failed")}</Notice>
            <Button type="button" block onClick={() => window.location.reload()}>{t("reset.retry")}</Button>
          </>
        )}
      </AuthCard>
    </div>
  );
}

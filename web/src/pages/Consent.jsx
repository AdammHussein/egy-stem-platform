import { useState } from "react";
import { Link } from "react-router-dom";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { WHATSAPP_URL } from "../lib/data";
import { Button, Field, Notice, PageSkeleton } from "../components/ui";

/** Parent/guardian consent for students under 18. An admin confirms it by phone/WhatsApp. */
function Consent() {
  const { t } = useI18n();
  const { user } = useAuth();
  const consent = useLive(doc(db, "consents", user.uid), `consent-${user.uid}`);
  const [form, setForm] = useState({ parentName: "", parentPhone: "", relation: "mother", agreed: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  if (consent.loading) return <PageSkeleton />;
  const status = consent.data?.status;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.parentName.trim() || !/^[+0-9 ]{6,20}$/.test(form.parentPhone.trim()) || !form.agreed) {
      return setError(t("common.required"));
    }
    setBusy(true);
    try {
      await setDoc(doc(db, "consents", user.uid), {
        parentName: form.parentName.trim().slice(0, 80),
        parentPhone: form.parentPhone.trim(),
        relation: form.relation,
        agreed: true,
        status: "pending",
        createdAt: serverTimestamp(),
      });
    } catch {
      setError(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ maxWidth: 520 }}>
        <h1>{t("consent.title")}</h1>
        {status === "verified" && <Notice tone="ok">{t("consent.verified")}</Notice>}
        {status === "pending" && <Notice>{t("consent.pending")}</Notice>}
        {status === "rejected" && (
          <Notice tone="bad" action={<a className="btn secondary sm" href={WHATSAPP_URL} target="_blank" rel="noreferrer">WhatsApp</a>}>
            {t("consent.rejected")}
          </Notice>
        )}
        {status ? (
          <Link className="btn primary" to="/learn">{t("nav.myLearning")}</Link>
        ) : (
          <form className="stack" onSubmit={submit} noValidate>
            <p className="muted">{t("consent.lead")}</p>
            {error && <Notice tone="bad">{error}</Notice>}
            <Field label={t("consent.parentName")}>
              <input className="input" maxLength={80} value={form.parentName} onChange={set("parentName")} required />
            </Field>
            <div className="form-grid">
              <Field label={t("consent.parentPhone")}>
                <input className="input" type="tel" dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={form.parentPhone} onChange={set("parentPhone")} required />
              </Field>
              <Field label={t("consent.relation")}>
                <select className="select" value={form.relation} onChange={set("relation")}>
                  <option value="mother">{t("consent.mother")}</option>
                  <option value="father">{t("consent.father")}</option>
                  <option value="guardian">{t("consent.guardian")}</option>
                </select>
              </Field>
            </div>
            <label className="check small">
              <input type="checkbox" checked={form.agreed} onChange={set("agreed")} required />
              <span>{t("consent.agree")}</span>
            </label>
            <Button type="submit" loading={busy}>{t("consent.submit")}</Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default Consent;

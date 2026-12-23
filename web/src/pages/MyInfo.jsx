import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { doc } from "firebase/firestore";
import { db } from "../firebase/config";
import { errorMessage, saveMyInfo } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { infoProblems, infoValues } from "../lib/studentInfo";
import InfoFields from "../components/InfoFields";
import { Button, Notice, PageSkeleton, useToast } from "../components/ui";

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
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const need = useLocation().state?.need;
  const [f, setF] = useState(() => infoValues({ email: user.email, ...saved }));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const bad = infoProblems(f, { parent: !adult }, t);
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

  return (
    <div className="auth-page">
      <form className="auth-card" style={{ maxWidth: 640 }} onSubmit={submit} noValidate>
        <h1>{t("info.title")}</h1>
        {code && <p>{t("info.code")}: <strong className="num" dir="ltr">{code}</strong></p>}
        {need && <Notice tone="warn">{t("info.needParent")}</Notice>}
        <p className="small muted">{t("info.who")}</p>
        {Object.keys(errors).length > 0 && <Notice tone="bad">{t("info.fix")}</Notice>}
        <InfoFields f={f} set={set} errors={errors} parent={!adult} />
        <Button type="submit" block loading={busy}>{t("common.save")}</Button>
      </form>
    </div>
  );
}

import { useState } from "react";
import { doc } from "firebase/firestore";
import { db } from "../firebase/config";
import { errorMessage, saveApplication } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { Button, Field, Notice, PageSkeleton, useToast } from "../components/ui";
import { TeamPerks } from "../components/NextSteps";
import Zaki from "../components/Zaki";

// The questions of the EGY STEM Recruitment form. To add one: a line here, its label in strings.js
// ("join.<key>"), and the key in firestore.rules (applications).
const QUESTIONS = [
  { key: "name", max: 120 },
  { key: "email", max: 120, type: "email", dir: "ltr", hint: "join.emailHint" },
  { key: "whatsapp", max: 20, type: "tel", dir: "ltr" },
  { key: "school", max: 120 },
  { key: "grade", max: 60 },
];
const CHECK = { email: [/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "info.badEmail"], whatsapp: [/^[+0-9 ]{8,20}$/, "info.badPhone"] };

/** Students apply to join the EGY STEM team. What the site already knows is filled in. */
export default function JoinTeam() {
  const { user, profile } = useAuth();
  const info = useLive(doc(db, "studentInfo", user.uid), `info-${user.uid}`);
  const contact = useLive(doc(db, "contacts", user.uid), `contact-${user.uid}`);
  const mine = useLive(doc(db, "applications", user.uid), `apply-${user.uid}`);
  if (info.loading || contact.loading || mine.loading || !profile) return <PageSkeleton />;
  const known = {
    name: info.data?.nameEn || info.data?.nameAr || profile.name, email: info.data?.email || user.email,
    whatsapp: contact.data?.whatsapp, school: info.data?.school, grade: info.data?.gradeLevel, about: "",
  };
  return <JoinForm uid={user.uid} saved={mine.data} known={known} />;
}

function JoinForm({ uid, saved, known }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState(() => Object.fromEntries([...QUESTIONS.map((q) => q.key), "about"].map((k) => [k, (saved || known)[k] || ""])));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const bad = {};
    for (const { key } of QUESTIONS) {
      const v = f[key].trim();
      if (v.length < 2 && !(key === "grade" && v)) bad[key] = t("common.required");
      else if (CHECK[key] && !CHECK[key][0].test(v)) bad[key] = t(CHECK[key][1]);
    }
    setErrors(bad);
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      await saveApplication(uid, f);
      window.scrollTo({ top: 0 });
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container page">
      <div className="ask-grid">
        <aside className="ask-side board">
          <Zaki mood={saved ? "celebrate" : "hello"} className="ask-bot" />
          <h1>{t("join.title")}</h1>
          <p>{t("join.lead")}</p>
          <TeamPerks />
        </aside>
        <form className="panel stack ask-form" onSubmit={submit} noValidate>
          {saved && <Notice tone="ok">{t("join.sent")}</Notice>}
          <div className="form-grid">
            {QUESTIONS.map(({ key, max, type = "text", dir = "auto", hint }) => (
              <Field key={key} label={t(`join.${key}`)} hint={hint && t(hint)} error={errors[key]}>
                <input className="input" type={type} dir={dir} maxLength={max} value={f[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} />
              </Field>
            ))}
            <Field label={t("join.about")} className="full">
              <textarea className="textarea" dir="auto" maxLength={2000} value={f.about} onChange={set("about")} />
            </Field>
          </div>
          <p className="small muted">{t("join.who")}</p>
          <div><Button type="submit" loading={busy}>{t(saved ? "join.update" : "join.send")}</Button></div>
        </form>
      </div>
    </div>
  );
}

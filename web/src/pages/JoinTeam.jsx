import { useEffect, useRef, useState } from "react";
import { doc } from "firebase/firestore";
import { db } from "../firebase/config";
import { errorMessage, saveApplication } from "../firebase/api";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { Button, Field, Nodes, Notice, PageSkeleton, useToast } from "../components/ui";
import { TeamPerks } from "../components/NextSteps";
import PhoneInput from "../components/PhoneInput";
import Answers from "../components/Answers";
import Zaki from "../components/Zaki";
import { COMMITTEES, GRADES, LEVELS, answerErrors, committeeOf, detailErrors, isSchoolEmail, toApplication } from "../../../shared/logic/team.js";
import { cleanPhone, emailText } from "../../../shared/logic/contact.js";

/** Joining the EGY STEM team: a committee, your details, then that committee's own questions. */
export default function JoinTeam() {
  const { user, profile } = useAuth();
  const info = useLive(doc(db, "studentInfo", user.uid), `info-${user.uid}`);
  const contact = useLive(doc(db, "contacts", user.uid), `contact-${user.uid}`);
  const mine = useLive(doc(db, "applications", user.uid), `apply-${user.uid}`);
  const [editing, setEditing] = useState(false);
  if (info.loading || contact.loading || mine.loading || !profile) return <PageSkeleton />;
  const saved = mine.data;
  if (saved?.committee && !editing) return <Sent saved={saved} onEdit={() => setEditing(true)} />;

  const known = { name: info.data?.nameEn || info.data?.nameAr || profile.name, whatsapp: contact.data?.whatsapp, school: info.data?.school, ...saved };
  const grade = String(saved?.grade || info.data?.gradeLevel || "").match(/1[0-2]/)?.[0] || "";
  const start = {
    name: known.name || "", whatsapp: cleanPhone(known.whatsapp), school: known.school || "", grade,
    email: [saved?.email, info.data?.email, user.email].find((e) => e && !isSchoolEmail(e)) || "",
    enrolled: saved?.enrolled || "", levels: saved?.levels || [], committee: saved?.committee || "",
    answers: saved?.committee ? { [saved.committee]: saved.answers } : {},
  };
  return <JoinForm uid={user.uid} start={start} onDone={() => { setEditing(false); window.scrollTo({ top: 0 }); }} />;
}

function Side({ mood, title, children }) {
  return (
    <aside className="ask-side board">
      <Zaki mood={mood} className="ask-bot" />
      <h1>{title}</h1>
      {children}
    </aside>
  );
}

function Sent({ saved, onEdit }) {
  const { t, L } = useI18n();
  return (
    <div className="container page">
      <div className="ask-grid">
        <Side mood="celebrate" title={L(committeeOf(saved.committee)?.name)}><p>{t("join.sent")}</p></Side>
        <div className="panel stack ask-form">
          <Answers x={saved} />
          <div><Button variant="secondary" onClick={onEdit}>{t("join.edit")}</Button></div>
        </div>
      </div>
    </div>
  );
}

/** One of a few answers, as buttons. */
function Choice({ label, error, options, value, onChange, children }) {
  return (
    <fieldset className="rate" aria-invalid={Boolean(error)}>
      <legend>{label}</legend>
      <div className="days pick">
        {options.map(([id, text]) => <button key={id} type="button" aria-pressed={[].concat(value).includes(id)} onClick={() => onChange(id)}>{text}</button>)}
      </div>
      {children}
      {error && <small className="err" role="alert">{error}</small>}
    </fieldset>
  );
}

function Question({ q, value, error, onChange }) {
  const { t, L } = useI18n();
  const [other, setOther] = useState(Boolean(q.other && value && !q.options.includes(value)));
  const label = <>{L(q.label)}{!q.required && <span className="muted"> ({t("join.optional")})</span>}</>;
  if (q.kind === "choice") {
    return (
      <Choice
        label={label} error={error} value={other ? "other" : value}
        options={[...q.options.map((o) => [o, t(`zaki.${o}`)]), ...(q.other ? [["other", t("join.other")]] : [])]}
        onChange={(id) => { setOther(id === "other"); onChange(id === "other" ? "" : id); }}
      >
        {other && <input className="input" dir="auto" maxLength={300} value={value} onChange={(e) => onChange(e.target.value)} aria-label={t("join.other")} />}
      </Choice>
    );
  }
  if (q.kind === "link") {
    return (
      <Field label={label} hint={t("join.linkHint")} error={error}>
        <input className="input" type="url" dir="ltr" maxLength={500} placeholder="https://" value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
    );
  }
  return (
    <Field label={label} error={error}>
      <textarea className="textarea" dir="auto" maxLength={2000} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

// Long answers survive a refresh, in this tab only: the next person on the computer doesn't see them.
const draftKey = (uid) => `join:${uid}`;
function readDraft(uid) {
  try {
    return JSON.parse(sessionStorage.getItem(draftKey(uid)));
  } catch {
    return null;
  }
}
function writeDraft(uid, value) {
  try {
    if (value) sessionStorage.setItem(draftKey(uid), JSON.stringify(value));
    else sessionStorage.removeItem(draftKey(uid));
  } catch {
    /* private mode: no draft */
  }
}

function JoinForm({ uid, start, onDone }) {
  const { t, L } = useI18n();
  const toast = useToast();
  const [{ step, ...f }, setF] = useState(() => ({ step: 0, ...start, ...readDraft(uid) }));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const top = useRef(null);
  const moved = useRef(false);
  useEffect(() => writeDraft(uid, { step, ...f }));
  useEffect(() => {
    if (moved.current) top.current?.focus();
    moved.current = true;
  }, [step]);

  const committee = committeeOf(f.committee);
  const answers = f.answers[f.committee] || {};
  const page = step > 1 ? committee?.pages[step - 2] : null;
  const steps = [t("join.committee"), t("join.details"), ...[0, 1].map((i) => t("join.questions", { n: i + 1 }))];
  const last = step === steps.length - 1;
  const fixed = (k) => setErrors((x) => ({ ...x, [k]: undefined }));
  const set = (k, v) => {
    fixed(k);
    setF((x) => ({ ...x, [k]: v }));
  };
  const answer = (k, v) => {
    fixed(k);
    setF((x) => ({ ...x, answers: { ...x.answers, [x.committee]: { ...x.answers[x.committee], [k]: v } } }));
  };
  const text = (k) => ({ className: "input", dir: "auto", value: f[k], onChange: (e) => set(k, e.target.value), "aria-invalid": Boolean(errors[k]) });
  const err = (k) => errors[k] && t(errors[k]);
  const go = (n) => {
    setErrors({});
    set("step", n);
  };

  const next = async (e) => {
    e.preventDefault();
    const bad = step === 0 ? (committee ? {} : { committee: "join.pick" }) : step === 1 ? detailErrors(f) : answerErrors(page, answers);
    setErrors(bad);
    if (Object.keys(bad).length) return;
    if (!last) return go(step + 1);
    setBusy(true);
    try {
      await saveApplication(uid, toApplication({ ...f, answers }));
      writeDraft(uid, null);
      onDone();
    } catch (error) {
      toast(errorMessage(error, t));
      setBusy(false);
    }
  };

  return (
    <div className="container page">
      <div className="ask-grid">
        {step === 0 || !committee ? (
          <Side mood="hello" title={t("join.title")}><p>{t("join.lead")}</p><TeamPerks /></Side>
        ) : (
          <Side mood={last ? "happy" : "idle"} title={L(committee.name)}>
            <p>{L(committee.about)}</p>
            {committee.areas && <ul className="perks">{committee.areas.map((a) => <li key={a.en}>{L(a)}</li>)}</ul>}
          </Side>
        )}
        <form className="panel stack ask-form" onSubmit={next} noValidate>
          <Nodes label={t("join.step", { n: step + 1, total: steps.length })} items={steps.map((title, i) => ({ title, state: i < step ? "watched" : i === step ? "progress" : "" }))} />
          <h2 ref={top} tabIndex={-1} className="step-title">{steps[step]}</h2>

          {step === 0 && (
            <fieldset className="rate">
              <legend className="sr-only">{t("join.committee")}</legend>
              <div className="committees">
                {COMMITTEES.map((c) => (
                  <label key={c.id}>
                    <input type="radio" name="committee" checked={f.committee === c.id} onChange={() => set("committee", c.id)} />
                    <span><strong>{L(c.name)}</strong><small>{L(c.about)}</small></span>
                  </label>
                ))}
              </div>
              {errors.committee && <Notice tone="bad">{t("join.pickCommittee")}</Notice>}
            </fieldset>
          )}

          {step === 1 && (
            <>
              <div className="form-grid">
                <Field label={t("join.name")} error={err("name")}><input {...text("name")} maxLength={120} /></Field>
                <Field label={t("join.email")} hint={t("join.emailHint")} error={err("email")}><input {...text("email")} onChange={(e) => set("email", emailText(e.target.value))} type="email" dir="ltr" maxLength={120} /></Field>
                <Field label={t("join.whatsapp")} error={err("whatsapp")}><PhoneInput label={t("join.whatsapp")} value={f.whatsapp} invalid={errors.whatsapp} onChange={(v) => set("whatsapp", v)} /></Field>
                <Field label={t("join.school")} error={err("school")}><input {...text("school")} maxLength={120} /></Field>
              </div>
              <Choice label={t("join.grade")} error={err("grade")} value={f.grade} onChange={(v) => set("grade", v)} options={GRADES.map((n) => [n, t("join.gradeN", { n })])} />
              <Choice label={t("join.enrolled")} error={err("enrolled")} value={f.enrolled} onChange={(v) => set("enrolled", v)} options={["yes", "no"].map((v) => [v, t(`zaki.${v}`)])} />
              {f.enrolled === "yes" && (
                <Choice
                  label={<>{t("join.levels")}<span className="muted"> ({t("join.optional")})</span></>} value={f.levels} options={LEVELS.map((n) => [n, t("join.levelN", { n })])}
                  onChange={(n) => set("levels", f.levels.includes(n) ? f.levels.filter((x) => x !== n) : [...f.levels, n])}
                />
              )}
            </>
          )}

          {page?.map((q) => (
            <Question key={`${f.committee}-${q.key}`} q={q} value={answers[q.key] || ""} error={err(q.key)} onChange={(v) => answer(q.key, v)} />
          ))}

          {last && <p className="small muted">{t("join.who")}</p>}
          <div className="row-between">
            {step > 0 ? <Button variant="ghost" onClick={() => go(step - 1)}>{t("common.back")}</Button> : <span />}
            <Button type="submit" loading={busy}>{t(last ? "join.send" : "join.next")}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useI18n } from "../i18n/I18nProvider";
import { CONTACT, POLICY, POLICY_DATE } from "../lib/policy";

function Part({ id, title, sections }) {
  return (
    <section id={id} className="panel policy-part" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      {sections.map((s) => (
        <div key={s.h}>
          <h3>{s.h}</h3>
          {s.p ? <p>{s.p}</p> : <ul>{s.list.map((x) => <li key={x}>{x}</li>)}</ul>}
        </div>
      ))}
    </section>
  );
}

/** What we collect and why, then the terms. Open to everyone. */
export default function Privacy() {
  const { locale, fmtDate } = useI18n();
  const { hash } = useLocation();
  const p = POLICY[locale] || POLICY.ar;
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return (
    <div className="container page policy">
      <div className="page-head">
        <div className="stack" style={{ gap: 8 }}>
          <h1>{p.title}</h1>
          <p>{p.lead}</p>
          <p className="small muted">{p.updated.replace("{date}", fmtDate(new Date(`${POLICY_DATE}T12:00:00`), { dateStyle: "long" }))}</p>
        </div>
      </div>
      <nav className="row" aria-label={p.title}>
        {["privacy", "terms", "contact"].map((id) => <a key={id} className="btn secondary sm" href={`#${id}`}>{p[id]}</a>)}
      </nav>
      <Part id="privacy" title={p.privacy} sections={p.privacySections} />
      <Part id="terms" title={p.terms} sections={p.termsSections} />
      <section id="contact" className="panel policy-part" aria-labelledby="contact-h">
        <h2 id="contact-h">{p.contact}</h2>
        <p>{p.contactLead}</p>
        <p>{p.email}: <a className="link" href={`mailto:${CONTACT.email}`}><bdi dir="ltr">{CONTACT.email}</bdi></a></p>
        <p>{p.phone}: <a className="link" href={`tel:${CONTACT.tel}`}><bdi dir="ltr" className="num">{CONTACT.phone}</bdi></a></p>
      </section>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { collection, deleteDoc, doc, limit, orderBy, query, setDoc } from "firebase/firestore";
import { Copy, FileText, History, Mail, Megaphone, MessageCircle, Send } from "lucide-react";
import mailScript from "../../../../mail/Code.gs?raw";
import mailManifest from "../../../../mail/appsscript.json?raw";
import { auth, db } from "../../firebase/config";
import { errorMessage, logSend, saveTemplate } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { DEMO_MAIL, checkMailer, fillMailScript, sendEmails } from "../../lib/mailer";
import { bookRows, loadCourseBook } from "../../lib/gradebook";
import { loadStudentRecords } from "../../lib/records";
import { useLive } from "../../lib/useFirestore";
import { useNames } from "../../lib/useNames";
import { toMillis } from "../../lib/data";
import { PICTURES, RESET_EMAIL, RESET_PAGE, SITE, pictureCode } from "../../lib/emailTemplates";
import { STARTERS, withStarters } from "../../lib/starterTemplates";
import { Button, Empty, Field, Notice, Pill, Skeleton, Tabs, useToast } from "../../components/ui";
import { certificateGap } from "../../../../shared/logic/certificates.js";
import { AnnouncementForm, AnnouncementList } from "../teach/CommsTab";
import { TYPED_VARS, certificateFacts, cleanEmailHtml, dateVars, fill, fromDay, nextLives, plainText, scoreVars, templateVars, toDay, whatsappText } from "../../../../shared/logic/outreach.js";

const nameOf = (r) => r.nameEn || r.name;
const uses = (tpl, ...names) => names.some((n) => new RegExp(`\\{\\{\\s*${n}\\s*\\}\\}`, "i").test(tpl.subject + tpl.body));
const SCORE_VAR = /^(Max|Ring|(Sessions|Tasks|Quizzes|Workshop|Project)(Pct)?)$/;
/** What is missing, in words: both date variables of a pair read as one thing. */
const missingNames = (list, t) => [...new Set(list.map((k) => (["Start", "StartAr", "Live", "LiveAr", "SCODE", "Course", "Score", ...TYPED_VARS].includes(k) || SCORE_VAR.test(k) ? t(`out.var.${k.replace(/Ar$/, "").replace(SCORE_VAR, "Score")}`) : k)))].join(t("common.comma"));

/** Templates whose picture is "cid:certificate" carry the student's own certificate. */
const hasCertificate = (body) => body.includes("cid:certificate");
const mailError = (err, t) => t({ "not-admin": "err.permission", "old-script": "out.oldScript" }[err.message] || "out.mailDown");

/** The certificate as the preview shows it: the uploaded one (`own`), or one drawn from `facts`. Made again only when it changes. */
function useCertificate(facts, own) {
  const key = !facts ? "" : own ? JSON.stringify({ ...own, updatedAt: toMillis(own.updatedAt) }) : JSON.stringify(facts);
  const [made, setMade] = useState({ key: "", src: "" });
  useEffect(() => {
    if (!key) return undefined;
    let stop = false;
    const make = own
      ? import("../../lib/certificateStore").then((m) => m.certificatePicture(JSON.parse(key)))
      : import("../../lib/certificate").then((m) => m.drawCertificate(JSON.parse(key))).then((c) => c.toDataURL("image/jpeg", 0.8));
    make.then((src) => !stop && setMade({ key, src }), () => {});
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return made.key === key ? made.src : "";
}

/** What the student will get. The frame runs no scripts and can't reach the page. */
function Preview({ channel, subject, body, certificate, own }) {
  const { t } = useI18n();
  const picture = useCertificate(channel === "email" && hasCertificate(body) ? certificate : null, own);
  return (
    <div className="stack" style={{ gap: 8 }}>
      {channel === "email" && <p className="small"><span className="muted">{t("out.subject")}:</span> <strong dir="auto">{subject}</strong></p>}
      {/* Scripts never run in the preview. The local copy also needs same-origin, or browsers block its localhost pictures. */}
      {channel === "email"
        ? <iframe className="mail-preview" title={t("out.preview")} sandbox={DEMO_MAIL ? "allow-same-origin" : ""} srcDoc={`<base target="_blank"><body style="margin:0">${body.replaceAll(`src="${SITE}/`, `src="${location.origin}${import.meta.env.BASE_URL}`).replaceAll("cid:certificate", picture || "data:,")}</body>`} />
        : (
          <div className="wa-preview">
            {/* WhatsApp adds this card itself, from the first link */}
            {body.includes(SITE) && <img src={`${import.meta.env.BASE_URL}mail/share.png`} alt="" width="1200" height="630" />}
            <p dir="auto">{body.split(/\*([^*\n]+)\*/).map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x))}</p>
          </div>
        )}
    </div>
  );
}

function SendTab({ courses, templates, url, goTo }) {
  const { t, L } = useI18n();
  const toast = useToast();
  const [params] = useSearchParams();
  const one = params.get("to");
  const [channel, setChannel] = useState(params.get("by") === "whatsapp" ? "whatsapp" : "email");
  const fits = templates.filter((x) => x.channel === channel);
  const [templateId, setTemplateId] = useState("");
  const [pickedCourse, setCourseId] = useState("");
  const [book, setBook] = useState({ courseId: "", scores: {} });
  const [fresh, setFresh] = useState(false);
  const [startDay, setStartDay] = useState("");
  const [typed, setTyped] = useState({});
  const [now] = useState(Date.now);
  const [testing, setTesting] = useState(false);
  const sessions = useLive(collection(db, "sessions"), "a-all-sessions");
  const [students, setStudents] = useState(null);
  const [picked, setPicked] = useState(one ? [one] : []);
  const [results, setResults] = useState({});
  const [busy, setBusy] = useState(false);
  const log = useLive(query(collection(db, "sendLog"), orderBy("at", "desc"), limit(1000)), "a-sendlog");
  const certificates = useLive(collection(db, "certificates"), "a-certificates");

  // A template with a score or a certificate is about one course, so "all courses" isn't a choice there.
  const tpl = fits.find((x) => x.id === templateId) || fits[0];
  const oneCourse = uses(tpl, "Score", "Max") || hasCertificate(tpl.body);
  const courseId = pickedCourse || (oneCourse ? courses[0]?.id || "" : "");
  const theCourse = courses.find((x) => x.id === courseId);
  const wantBook = oneCourse && Boolean(theCourse) && book.courseId !== courseId;
  useEffect(() => {
    if (!wantBook) return undefined;
    let stop = false;
    loadCourseBook(courseId).then((b) => bookRows(b, theCourse), (err) => { toast(errorMessage(err, t)); return []; })
      .then((rows) => !stop && setBook({ courseId, scores: Object.fromEntries(rows.map((r) => [r.uid, r])) }));
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantBook, courseId]);

  useEffect(() => {
    loadStudentRecords().then((d) => setStudents(d.list.filter((r) => !r.disabled)), (err) => {
      setStudents([]);
      toast(errorMessage(err, t));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!students || sessions.loading || certificates.loading || wantBook) return <Skeleton h={280} />;

  const email = tpl.channel === "email";
  // Once a course has its own certificates, nobody in it gets the site's drawn one by mistake.
  const own = hasCertificate(tpl.body) ? Object.fromEntries((certificates.data || []).filter((c) => c.courseId === courseId).map((c) => [c.uid, c])) : {};
  const usesOwn = Object.keys(own).length > 0;
  const noOwn = (r) => usesOwn && certificateGap(own[r.uid]);
  const titleOf = (id) => {
    const c = courses.find((x) => x.id === id);
    // In the message's language, not the admin's.
    const lang = /[\u0600-\u06ff]/.test(tpl.body) ? "ar" : "en";
    return c ? c.title?.[lang] || L(c.title) : "";
  };
  const lives = nextLives((sessions.data || []).map((s) => ({ courseId: s.courseId, liveAt: toMillis(s.liveAt) })), now);
  const build = (r) => {
    const course = courseId || r.courseIds[0];
    const vars = { ...templateVars(r, titleOf(course)), ...dateVars({ start: fromDay(startDay) || lives[course], live: lives[course], now }), ...(oneCourse ? scoreVars(book.scores[r.uid]) : {}), ...typed };
    const subject = fill(tpl.subject, vars);
    const body = fill(tpl.body, vars, { html: email });
    return { subject: subject.text, body: body.text, missing: [...new Set([...(email ? subject.missing : []), ...body.missing])] };
  };
  const got = new Set((log.data || []).filter((x) => x.channel === tpl.channel && x.title === tpl.name && x.status !== "failed").map((x) => x.uid));
  const address = (r) => (email ? r.email : r.whatsapp);
  const rows = students
    .filter((r) => (!courseId || r.courseIds.includes(courseId)) && (!fresh || !got.has(r.uid) || results[r.uid]))
    .map((r) => ({ r, problem: !address(r) ? t(email ? "out.noEmail" : "out.noNumber") : build(r).missing.length ? t("out.missing", { what: missingNames(build(r).missing, t) }) : noOwn(r) ? t(own[r.uid] ? `cert.no.${noOwn(r)}` : "cert.none") : "" }));
  const ready = rows.filter((x) => !x.problem);
  const chosen = ready.filter((x) => picked.includes(x.r.uid)).map((x) => x.r);
  const sample = chosen[0] || ready[0]?.r || students[0];
  const shown = sample ? build(sample) : { subject: tpl.subject, body: tpl.body };
  const allOn = ready.length > 0 && ready.every((x) => picked.includes(x.r.uid));
  const flip = (uid) => setPicked((p) => (p.includes(uid) ? p.filter((x) => x !== uid) : [...p, uid]));
  const pickChannel = (c) => {
    setChannel(c);
    setTemplateId("");
    setResults({});
  };
  const pickTemplate = (id) => {
    setTemplateId(id);
    setResults({});
  };

  const mailFor = (r, to) => {
    const m = build(r);
    const mail = { to, subject: m.subject, html: m.body, text: plainText(m.body) };
    const c = own[r.uid];
    if (usesOwn && c) {
      return {
        ...mail, html: c.imageUrl ? m.body.replaceAll("cid:certificate", c.imageUrl.replaceAll("&", "&amp;")) : m.body,
        needs: c.imageUrl ? 3 : 2, attach: async () => (await import("../../lib/certificateStore")).certificateAttachment(c),
      };
    }
    return {
      ...mail,
      ...(hasCertificate(m.body) && { attach: async () => (await import("../../lib/certificate")).certificateFiles(certificateFacts(r, theCourse, now)) }),
    };
  };

  // One copy to the admin's own address, to look at before the students get it.
  const sendTest = async () => {
    setTesting(true);
    try {
      let status = "failed";
      await sendEmails(url, [mailFor(sample, auth.currentUser.email)], (_, s) => { status = s; });
      toast(status === "sent" ? t("out.testSent", { to: auth.currentUser.email }) : t(`out.result.${status}`));
    } catch (err) {
      toast(mailError(err, t));
    } finally {
      setTesting(false);
    }
  };

  const send = async () => {
    if (chosen.length > 1 && !window.confirm(t("out.confirm", { n: chosen.length, name: tpl.name }))) return;
    setBusy(true);
    setResults({});
    try {
      const mails = chosen.map((r) => mailFor(r, r.email));
      let sent = 0;
      const given = [];
      await sendEmails(url, mails, (i, status) => {
        const { uid } = chosen[i];
        if (status === "sent") sent++;
        if (status === "sent" && usesOwn) given.push(own[uid]);
        setResults((x) => ({ ...x, [uid]: status }));
        if (!DEMO_MAIL || status === "sent") logSend({ uid, channel: "email", title: tpl.name, status: status === "sent" ? "sent" : "failed", courseId: courseId || null }).catch(() => {});
      });
      setPicked([]);
      toast(t("out.sentCount", { n: sent, all: chosen.length }));
      // Whoever got the certificate by email can now download it from the course page too.
      if (given.length) {
        await (await import("../../lib/certificateStore")).shareCertificates(given, true, theCourse?.title).catch(() => toast(t("cert.notShared")));
      }
    } catch (err) {
      toast(mailError(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="send-grid">
      <div className="stack">
        <div className="days" role="group" aria-label={t("out.channel")}>
          {[["email", Mail], ["whatsapp", MessageCircle]].map(([c, Icon]) => (
            <button key={c} type="button" aria-pressed={channel === c} disabled={busy} onClick={() => pickChannel(c)}><Icon aria-hidden="true" />{t(`out.${c}`)}</button>
          ))}
        </div>
        {email && DEMO_MAIL && <Notice>{t("out.demo")}</Notice>}
        {email && !DEMO_MAIL && !url && <Notice tone="warn" action={<Button size="sm" variant="secondary" onClick={() => goTo("gmail")}>{t("out.connect")}</Button>}>{t("out.notConnected")}</Notice>}
        <div className="form-grid">
          <Field label={t("out.template")}>
            <select className="select" value={tpl.id} onChange={(e) => pickTemplate(e.target.value)}>
              {fits.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
          <Field label={t("admin.courses")}>
            <select className="select" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              {!oneCourse && <option value="">{t("info.allCourses")}</option>}
              {courses.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
            </select>
          </Field>
          {uses(tpl, "Start", "StartAr") && (
            <Field label={t("out.var.Start")} hint={t(startDay ? "out.startTyped" : "out.startAuto")}>
              <input className="input" type="date" value={startDay || toDay(lives[courseId || sample?.courseIds[0]])} onChange={(e) => setStartDay(e.target.value)} />
            </Field>
          )}
          {TYPED_VARS.filter((k) => uses(tpl, k)).map((k) => (
            <Field key={k} label={t(`out.var.${k}`)} hint={t(`out.eg.${k}`)}>
              <input className="input" dir="auto" maxLength={80} value={typed[k] || ""} onChange={(e) => setTyped((x) => ({ ...x, [k]: e.target.value }))} />
            </Field>
          ))}
        </div>
        {hasCertificate(tpl.body) && <Notice>{t(usesOwn ? "cert.using" : "out.certificate")}</Notice>}
        <label className="check"><input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} /><span>{t("out.onlyNew")}</span></label>
        {rows.length === 0 ? <Empty icon={Send}>{t("err.notFound")}</Empty> : (
          <div className="table-wrap">
            <table className="table">
              {email && (
                <thead><tr><th colSpan={3}><label className="check"><input type="checkbox" checked={allOn} disabled={busy} onChange={() => setPicked(allOn ? [] : ready.map((x) => x.r.uid))} /><span>{t("out.all", { n: ready.length })}</span></label></th></tr></thead>
              )}
              <tbody>
                {rows.map(({ r, problem }) => (
                  <tr key={r.uid} className={r.uid === one ? "picked" : undefined}>
                    <td>
                      {email
                        ? <label className="check"><input type="checkbox" checked={!problem && picked.includes(r.uid)} disabled={busy || Boolean(problem)} onChange={() => flip(r.uid)} /><span dir="auto">{nameOf(r)}</span></label>
                        : <span dir="auto">{nameOf(r)}</span>}
                    </td>
                    <td className="small num" dir="ltr">{r.code}</td>
                    <td className="small">
                      {results[r.uid] ? <Pill tone={results[r.uid] === "sent" ? "ok" : "bad"}>{t(`out.result.${results[r.uid]}`)}</Pill>
                        : problem ? <span className="muted">{problem}</span>
                          : !email ? (
                            <a className="btn secondary sm" href={whatsappText(r.whatsapp, build(r).body)} target="_blank" rel="noreferrer" onClick={() => logSend({ uid: r.uid, channel: "whatsapp", title: tpl.name, status: "opened", courseId: courseId || null }).catch(() => {})}>
                              <MessageCircle aria-hidden="true" />{t("out.openWhatsapp")}
                            </a>
                          ) : null}
                      {!results[r.uid] && got.has(r.uid) && <span className="tiny muted"> {t(email ? "out.gotIt" : "out.openedBefore")}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {email && (
          <div className="row">
            <Button loading={busy} disabled={busy || !chosen.length || (!url && !DEMO_MAIL)} onClick={send}><Mail aria-hidden="true" />{t("out.send", { n: chosen.length })}</Button>
            <Button variant="secondary" loading={testing} disabled={busy || testing || !sample || Boolean(noOwn(sample)) || (!url && !DEMO_MAIL)} onClick={sendTest}>{t("out.testMe")}</Button>
          </div>
        )}
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <h3>{t("out.preview")}{sample && <>: <bdi className="small muted">{nameOf(sample)}</bdi></>}</h3>
        <Preview channel={tpl.channel} subject={shown.subject} body={shown.body} certificate={sample && !noOwn(sample) && certificateFacts(sample, theCourse, now)} own={sample && own[sample.uid]} />
      </div>
    </div>
  );
}

const SAMPLE = { Name: "Mariam Ali", NameAr: "مريم علي", SCODE: "EG26-0001", Course: "Arduino", Email: "mariam@example.com", ...scoreVars({ manual: { published: true }, score: { total: 231, max: 250, parts: { sessions: { got: 76, max: 80 }, tasks: { got: 46, max: 50 }, quizzes: { got: 53, max: 60 }, workshop: { got: 30, max: 30 }, project: { got: 26, max: 30 } } } }), NewCourse: "Arduino Level 2", StartsOn: "8 / 1", Discount: "20%", Coupon: "FRIENDS", Until: "31 / 1", ...dateVars({ start: Date.now() + 7 * 86400000, live: Date.now() + 86400000, now: Date.now() }) };
const SAMPLE_CERTIFICATE = certificateFacts({ nameEn: SAMPLE.Name, code: SAMPLE.SCODE }, { title: { en: SAMPLE.Course } }, Date.now());

function TemplatesTab({ templates }) {
  const { t } = useI18n();
  const toast = useToast();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const code = useRef(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  // Puts a ready picture where the cursor is in the code.
  const insert = (p) => {
    const el = code.current;
    const at = el.selectionStart;
    const tag = pictureCode(p.src, p.name);
    setF((x) => ({ ...x, body: x.body.slice(0, at) + tag + x.body.slice(at) }));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at, at + tag.length); });
  };
  const remove = (x) => t(STARTERS.some((s) => s.id === x.id) ? "out.reset" : "teach.delete");
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveTemplate(f.id, { ...f, body: f.channel === "email" ? cleanEmailHtml(f.body) : f.body, subject: f.channel === "email" ? f.subject : "" });
      setF(null);
      toast(t("dash.saved"));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  if (f) {
    const email = f.channel === "email";
    const body = fill(email ? cleanEmailHtml(f.body) : f.body, SAMPLE, { html: email });
    const subject = fill(f.subject, SAMPLE);
    const unknown = [...new Set([...(email ? subject.missing : []), ...body.missing])];
    return (
      <form className="send-grid" onSubmit={save}>
        <div className="stack">
          <div className="form-grid">
            <Field label={t("out.templateName")}><input className="input" required maxLength={80} value={f.name} onChange={set("name")} /></Field>
            <Field label={t("out.channel")}>
              <select className="select" value={f.channel} onChange={set("channel")}>
                <option value="email">{t("out.email")}</option>
                <option value="whatsapp">{t("out.whatsapp")}</option>
              </select>
            </Field>
          </div>
          {email && <Field label={t("out.subject")}><input className="input" dir="auto" required maxLength={200} value={f.subject} onChange={set("subject")} /></Field>}
          <Field label={email ? t("out.html") : t("teach.body")} hint={email ? t("out.htmlHint") : t("out.waHint")}>
            <textarea ref={code} className={`textarea ${email ? "code" : ""}`} dir={email ? "ltr" : "auto"} spellCheck={!email} required maxLength={200000} value={f.body} onChange={set("body")} />
          </Field>
          {email && (
            <div className="stack" style={{ gap: 8 }}>
              <span className="small">{t("out.pictures")}</span>
              <div className="pic-row">{PICTURES.map((p) => <button key={p.id} type="button" title={p.name} aria-label={p.name} onClick={() => insert(p)}><img src={`${import.meta.env.BASE_URL}mail/${p.id}.png`} alt="" loading="lazy" width="120" height="75" /></button>)}</div>
            </div>
          )}
          <p className="small muted">{t("out.vars")} <span dir="ltr">{Object.keys(SAMPLE).map((k) => <code key={k}>{`{{${k}}}`} </code>)}</span></p>
          {unknown.length > 0 && <Notice tone="warn">{t("out.unknown", { what: unknown.join(", ") })}</Notice>}
          <div className="row">
            <Button type="submit" loading={busy}>{t("common.save")}</Button>
            <Button type="button" variant="ghost" onClick={() => setF(null)}>{t("common.cancel")}</Button>
          </div>
        </div>
        <div className="stack" style={{ gap: 8 }}><h3>{t("out.preview")}</h3><Preview channel={f.channel} subject={subject.text} body={body.text} certificate={SAMPLE_CERTIFICATE} /></div>
      </form>
    );
  }
  return (
    <div className="stack">
      <div className="row">
        <Button onClick={() => setF({ name: "", channel: "email", subject: "", body: "" })}>{t("out.addTemplate")}</Button>
      </div>
      <ul className="panel flush list">
          {templates.map((x) => (
            <li key={x.id} className="row-between">
              <span><strong dir="auto">{x.name}</strong> <Pill icon={false}>{t(`out.${x.channel}`)}</Pill></span>
              <span className="row">
                <Button size="sm" variant="secondary" onClick={() => setF(x)}>{t("teach.edit")}</Button>
                {x.saved && <Button size="sm" variant="ghost" onClick={() => window.confirm(`${remove(x)}: ${x.name}?`) && deleteDoc(doc(db, "templates", x.id)).catch((err) => toast(errorMessage(err, t)))}>{remove(x)}</Button>}
              </span>
            </li>
          ))}
      </ul>
    </div>
  );
}

function LogTab() {
  const { t, fmtDate } = useI18n();
  const log = useLive(query(collection(db, "sendLog"), orderBy("at", "desc"), limit(200)), "a-sendlog-200");
  const names = useNames((log.data || []).flatMap((x) => [x.uid, x.by]));
  if (log.loading) return <Skeleton h={240} />;
  if (!log.data?.length) return <Empty icon={History}>{t("out.noLog")}</Empty>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr>{["out.when", "info.name", "out.template", "out.channel", "admin.status", "out.by"].map((k) => <th key={k} scope="col">{t(k)}</th>)}</tr></thead>
        <tbody>
          {log.data.map((x) => (
            <tr key={x.id}>
              <td className="small">{fmtDate(x.at)}</td>
              <td dir="auto">{names[x.uid]?.name || x.uid.slice(0, 6)}</td>
              <td dir="auto">{x.title === "Task reminder" ? t("out.taskReminder") : x.title === "Parent report" ? t("report.title") : x.title}</td>
              <td>{t(`out.${x.channel}`)}</td>
              <td><Pill tone={x.status === "failed" ? "bad" : x.status === "sent" ? "ok" : ""}>{t(`out.status.${x.status}`)}</Pill></td>
              <td dir="auto">{names[x.by]?.name || x.by.slice(0, 6)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The Gmail script sends the "change your password" email. Firebase sends its own when the script can't, and may let its look be set too. */
function PasswordEmail() {
  const { t } = useI18n();
  const toast = useToast();
  const copy = (text) => navigator.clipboard.writeText(text).then(() => toast(t("out.copied")), () => toast(t("err.generic")));
  const copyButton = (text, label) => <div><Button type="button" size="sm" variant="secondary" onClick={() => copy(text)}><Copy aria-hidden="true" />{t(label)}</Button></div>;
  return (
    <section className="stack" aria-labelledby="pw-mail">
      <h2 id="pw-mail">{t("pwmail.title")}</h2>
      <p>{t("pwmail.why")}</p>
      <details><summary>{t("pwmail.firebase")}</summary><ol className="steps">
        <li>{t("pwmail.step1")}<div><a className="btn secondary sm" href={`https://console.firebase.google.com/project/${import.meta.env.VITE_FIREBASE_PROJECT_ID}/authentication/emails`} target="_blank" rel="noreferrer">{t("pwmail.open")}</a></div></li>
        <li>{t("pwmail.step2")}</li>
        <li>{t("pwmail.step3")}{copyButton(RESET_EMAIL.subject, "pwmail.copySubject")}</li>
        <li>{t("pwmail.step4")}{copyButton(RESET_EMAIL.body, "pwmail.copyBody")}</li>
        <li>{t("pwmail.step5")}{copyButton(RESET_PAGE, "pwmail.copyLink")}</li>
        <li>{t("pwmail.step6")}</li>
      </ol></details>
      <iframe className="mail-preview" title={t("pwmail.title")} sandbox="" srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:0">${RESET_EMAIL.body.replaceAll("%EMAIL%", "student@example.com").replaceAll("%LINK%", "#").replaceAll(SITE, window.location.origin + import.meta.env.BASE_URL.replace(/\/$/, ""))}`} />
    </section>
  );
}

function GmailTab({ saved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [url, setUrl] = useState(saved);
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const copy = (text) => navigator.clipboard.writeText(text).then(() => toast(t("out.copied")), () => toast(t("err.generic")));
  const copies = { 2: ["out.copy", () => fillMailScript(mailScript, import.meta.env.VITE_FIREBASE_PROJECT_ID)], 3: ["out.copyManifest", () => mailManifest] };
  const connect = async (e) => {
    e.preventDefault();
    setBusy(true);
    setState(null);
    try {
      await setDoc(doc(db, "mailSettings", "main"), { url: url.trim() });
      const r = url.trim() ? await checkMailer(url.trim()) : null;
      // Visitors who forgot their password use this address, so it is there only while the script can do it.
      await setDoc(doc(db, "publicSettings", "passwordMail"), { url: r?.ok && r.reset ? url.trim() : "" });
      if (r && !r.ok) throw new Error(r.error);
      if (r) setState({ tone: r.reset ? "ok" : "warn", text: `${t("out.connected", { from: r.from, left: r.left })} ${t(r.reset ? "pwmail.on" : r.version >= 4 ? "pwmail.noAccess" : "pwmail.oldScript")}` });
      else toast(t("dash.saved"));
    } catch (err) {
      setState({ tone: "bad", text: err.code ? t("out.badUrl") : t("out.mailDown") });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <p>{t("out.gmailWhy")}</p>
      <ol className="steps">{[1, 2, 3, 4, 5, 6, 7].map((n) => <li key={n}>{t(`out.step${n}`)}{copies[n] && <div><Button type="button" size="sm" variant="secondary" onClick={() => copy(copies[n][1]())}><Copy aria-hidden="true" />{t(copies[n][0])}</Button></div>}</li>)}</ol>
      <p className="small muted">{t("out.update")}</p>
      <form className="stack" onSubmit={connect}>
        <Field label={t("out.url")}><input className="input" dir="ltr" type="url" placeholder="https://script.google.com/macros/s/…/exec" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
        <div><Button type="submit" loading={busy}>{t("out.saveCheck")}</Button></div>
      </form>
      {state && <Notice tone={state.tone}>{state.text}</Notice>}
      <PasswordEmail />
    </div>
  );
}

export default function MessagesPage({ courses }) {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const templates = useLive(query(collection(db, "templates"), orderBy("name")), "a-templates");
  const settings = useLive(doc(db, "mailSettings", "main"), "a-mail");
  const tab = params.get("tab") || "send";
  const goTo = (id) => setParams({ tab: id });
  if (templates.loading || settings.loading) return <Skeleton h={280} />;
  const url = settings.data?.url || "";
  const all = withStarters(templates.data || []);
  const tabs = [
    { id: "send", label: t("out.sendTab"), icon: Send },
    { id: "templates", label: t("out.templates"), icon: FileText },
    { id: "log", label: t("out.log"), icon: History },
    { id: "news", label: t("admin.announcements"), icon: Megaphone },
    { id: "gmail", label: "Gmail", icon: Mail },
  ];
  return (
    <>
      <Tabs tabs={tabs} value={tab} onChange={goTo} label={t("out.title")} />
      {tab === "send" && <SendTab key={params.toString()} courses={courses} templates={all} url={url} goTo={goTo} />}
      {tab === "templates" && <TemplatesTab templates={all} />}
      {tab === "log" && <LogTab />}
      {tab === "news" && <div className="dash-grid"><AnnouncementList courseId={null} /><AnnouncementForm courseId={null} /></div>}
      {tab === "gmail" && <GmailTab saved={url} />}
    </>
  );
}

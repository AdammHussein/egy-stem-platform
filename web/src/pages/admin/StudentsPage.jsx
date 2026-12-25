import { Fragment, useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { collection, deleteDoc, doc, query, where } from "firebase/firestore";
import { Award, ChevronDown, Download, KeyRound, Mail, MessageCircle, Pencil, Users } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage, reviewConsent, sendPasswordLink, setEnrollment, setMode, setRole } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { isEnrollmentActive, toMillis, whatsappLink } from "../../lib/data";
import { governorateName } from "../../lib/governorates";
import { certificateSheet, loadStudentRecords, studentSheet } from "../../lib/records";
import { useLive } from "../../lib/useFirestore";
import { downloadXlsx } from "../../lib/xlsx";
import { Button, Empty, Field, Pill, Skeleton, useToast } from "../../components/ui";
import { MentorPicker, useMentors } from "../teach/MentorPicker";
import ModeSelect from "../../components/ModeSelect";
import DeleteAccount from "../../components/DeleteAccount";
import Devices from "./Devices";
import EditStudent from "./EditStudent";
import { samePhone } from "../../../../shared/logic/contact.js";
import { MODES } from "../../../../shared/logic/score.js";

/** Runs one action at a time, says how it went, then reloads the list. */
function useAction(onDone) {
  const { t } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
      toast(t("admin.done"));
      await onDone();
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };
  return [busy, run];
}

const PAGE = 50;

const Wa = ({ n }) => n ? <a className="link num" dir="ltr" href={whatsappLink(n)} target="_blank" rel="noreferrer">{n}</a> : null;

/** New students asking to join a course, and parents' consents waiting for a call. */
function Waiting({ records, title, reload }) {
  const { t, fmtDate } = useI18n();
  const reqs = useLive(collection(db, "enrollmentRequests"), "a-requests");
  const consents = useLive(query(collection(db, "consents"), where("status", "==", "pending")), "a-consents");
  const [busy, run] = useAction(reload);
  const requests = [...(reqs.data || [])].sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
  const waiting = consents.data || [];
  const [off, setOff] = useState([]); // unticked ones, so new requests start ticked only when "all" was chosen
  const [picking, setPicking] = useState(false);
  const [at, setAt] = useState(0);
  const chosen = picking ? requests.filter((r) => !off.includes(r.id)) : [];
  const acceptAll = (mode) => window.confirm(t("staff.acceptSure", { n: chosen.length, mode: t(`feed.${mode}`) })) && run(`all${mode}`, async () => {
    for (const [i, r] of chosen.entries()) {
      setAt(i + 1);
      await setEnrollment({ uid: r.uid, courseId: r.courseId, active: true, mode });
    }
    setPicking(false);
  }).finally(() => setAt(0));
  const who = (uid) => {
    const r = records[uid];
    return <><strong dir="auto">{r?.nameEn || r?.name || uid.slice(0, 8)}</strong>{r?.ageGroup && <span className="tiny muted num" dir="ltr"> {r.ageGroup}</span>}</>;
  };
  const about = (r) => r && [r.gradeLevel, r.school].filter(Boolean).join(" · ");

  return (
    <section className="stack" style={{ gap: 12 }} aria-labelledby="waiting">
      <h2 id="waiting" className="row" style={{ gap: 8 }}>{t("admin.requests")} {requests.length > 0 && <Pill tone="info" icon={false}><span className="num">{requests.length}</span></Pill>}</h2>
      {requests.length > 1 && (
        <div className="row">
          <label className="check"><input type="checkbox" checked={picking && chosen.length === requests.length} disabled={at > 0} onChange={(e) => { setPicking(e.target.checked); setOff([]); }} /><span>{t("staff.pickAll", { n: requests.length })}</span></label>
          {chosen.length > 0 && MODES.map((mode) => <Button key={mode} size="sm" variant={mode === "full" ? "primary" : "secondary"} disabled={at > 0} loading={busy === `all${mode}`} onClick={() => acceptAll(mode)}>{t(`staff.acceptAll.${mode}`, { n: chosen.length })}</Button>)}
          {at > 0 && <span className="small muted num" role="status">{at} / {chosen.length}</span>}
        </div>
      )}
      {requests.length === 0 ? <p className="small muted">{t("admin.noRequests")}</p> : (
        <ul className="panel flush list">
          {requests.map((r) => (
            <li key={r.id} className="row-between">
              <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
              {requests.length > 1 && <input type="checkbox" aria-label={records[r.uid]?.name || r.uid} disabled={at > 0} checked={picking && !off.includes(r.id)} onChange={(e) => {
                if (!picking) { setPicking(true); setOff(requests.filter((x) => x.id !== r.id).map((x) => x.id)); } else setOff((x) => (e.target.checked ? x.filter((id) => id !== r.id) : [...x, r.id]));
              }} />}
              <div className="stack" style={{ gap: 2 }}>
                <span>{who(r.uid)}</span>
                <span className="small">{title(r.courseId)}</span>
                <span className="tiny muted">{fmtDate(r.createdAt)}{about(records[r.uid]) && ` · ${about(records[r.uid])}`}</span>
                <Wa n={records[r.uid]?.whatsapp} />
              </div>
              </div>
              <div className="row">
                {MODES.map((mode) => (
                  <Button key={mode} size="sm" variant={mode === "full" ? "primary" : "secondary"} loading={busy === r.id + mode} onClick={() => run(r.id + mode, () => setEnrollment({ uid: r.uid, courseId: r.courseId, active: true, mode }))}>{t(`staff.accept.${mode}`)}</Button>
                ))}
                <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => run(r.id, () => deleteDoc(doc(db, "enrollmentRequests", r.id)))}>{t("admin.dismiss")}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {waiting.length > 0 && (
        <>
          <h3>{t("staff.consents")}</h3>
          <ul className="panel flush list">
            {waiting.map((c) => (
              <li key={c.id} className="row-between">
                <div className="stack" style={{ gap: 2 }}>
                  <span>{who(c.id)}</span>
                  <span className="small"><span dir="auto">{c.parentName}</span> · {t(`consent.${c.relation}`)} · <Wa n={c.parentPhone} />{samePhone(c.parentPhone, records[c.id]?.whatsapp) && <> <Pill tone="warn">{t("staff.sameNumber")}</Pill></>}</span>
                </div>
                <div className="row">
                  <Button size="sm" loading={busy === `c${c.id}`} onClick={() => run(`c${c.id}`, () => reviewConsent({ uid: c.id, status: "verified" }))}>{t("admin.verify")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => run(`c${c.id}`, () => reviewConsent({ uid: c.id, status: "rejected" }))}>{t("teach.reject")}</Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Emails a link to choose a new password. Until the student signs in once more, their sign-in address isn't known here, so the admin checks it. */
function PasswordLink({ r }) {
  const { t } = useI18n();
  const toast = useToast();
  const [typed, setTyped] = useState(r.email || "");
  const [busy, setBusy] = useState(false);
  const email = r.loginEmail || typed.trim();
  const send = async (e) => {
    e.preventDefault();
    if (!window.confirm(t("staff.linkConfirm", { email }))) return;
    setBusy(true);
    try {
      await sendPasswordLink({ uid: r.uid, email, locale: r.locale });
      toast(t(r.loginEmail ? "staff.linkSent" : "staff.linkMaybe", { email }));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stack" style={{ gap: 8 }} onSubmit={send}>
      {r.loginEmail
        ? <p className="small">{t("staff.loginEmail")}: <bdi>{r.loginEmail}</bdi></p>
        : <Field label={t("staff.loginEmail")} hint={t("staff.loginUnknown")}><input className="input" type="email" dir="ltr" required value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>}
      <div><Button type="submit" size="sm" variant="secondary" loading={busy}><KeyRound aria-hidden="true" />{t("staff.passwordLink")}</Button></div>
    </form>
  );
}

function Details({ r, enrollments, courses, title, mentors, reload, onEdit }) {
  const { t, L, fmtDate } = useI18n();
  const [busy, run] = useAction(reload);
  const [add, setAdd] = useState({ courseId: "", expires: "", mode: "" });
  const mine = enrollments.filter((e) => e.uid === r.uid);
  const free = courses.filter((c) => !mine.some((e) => e.courseId === c.id && isEnrollmentActive(e)));
  const endOf = (day) => (day ? new Date(`${day}T23:59:59+02:00`).getTime() : null);
  return (
    <div className="sheet-details">
      <section className="stack" style={{ gap: 12 }}>
        <h3>{t("admin.enrollments")}</h3>
        {mine.map((e) => {
          const on = isEnrollmentActive(e);
          return (
            <div key={e.courseId} className="row-between">
              <span>{title(e.courseId)} {e.expiresAt && <span className="tiny muted">{t("staff.until", { date: fmtDate(e.expiresAt, { dateStyle: "medium" }) })}</span>}</span>
              <span className="row">
                {on && <ModeSelect name={r.name} value={e.mode || ""} disabled={busy === `m${e.courseId}`} onChange={(mode) => run(`m${e.courseId}`, () => setMode({ uid: r.uid, courseId: e.courseId, mode }))} />}
                {on && mentors.length > 0 && <MentorPicker uid={r.uid} name={r.name} courseId={e.courseId} mentors={mentors} empty={t("staff.noMentor")} />}
                {!on && <Pill tone="warn">{t("admin.inactive")}</Pill>}
                <Button size="sm" variant="secondary" loading={busy === e.courseId} onClick={() => run(e.courseId, () => setEnrollment({ uid: r.uid, courseId: e.courseId, active: !on, expiresAt: on ? toMillis(e.expiresAt) || null : null }))}>
                  {on ? t("admin.deactivate") : t("admin.activate")}
                </Button>
              </span>
            </div>
          );
        })}
        {free.length > 0 && (
          <div className="row" style={{ alignItems: "flex-end" }}>
            <Field label={t("staff.addCourse")}>
              <select className="select" value={add.courseId} onChange={(e) => setAdd({ ...add, courseId: e.target.value })}>
                <option value="">—</option>
                {free.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
              </select>
            </Field>
            <Field label={t("score.mode")}>
              <ModeSelect value={add.mode} onChange={(mode) => setAdd({ ...add, mode })} />
            </Field>
            <Field label={t("admin.expires")}><input className="input" type="date" value={add.expires} onChange={(e) => setAdd({ ...add, expires: e.target.value })} /></Field>
            <Button size="sm" disabled={!add.courseId || !add.mode} loading={busy === "add"} onClick={() => run("add", () => setEnrollment({ uid: r.uid, courseId: add.courseId, active: true, mode: add.mode, expiresAt: endOf(add.expires) }))}>{t("admin.activate")}</Button>
          </div>
        )}
      </section>
      <section className="stack" style={{ gap: 12 }}>
        <h3>{t("staff.account")}</h3>
        <p className="small muted">{t("info.joined")}: {fmtDate(r.createdAt, { dateStyle: "medium" })}</p>
        <div><Link className="btn primary sm" to={`/student/${r.uid}`}>{t("board.file")}</Link></div>
        <div><Button size="sm" variant="secondary" onClick={onEdit}><Pencil aria-hidden="true" />{t("staff.editInfo")}</Button></div>
        <PasswordLink r={r} />
        <div>
          <Button size="sm" variant={r.disabled ? "secondary" : "danger"} loading={busy === "off"} onClick={() => run("off", () => setRole({ uid: r.uid, role: "student", disabled: !r.disabled }))}>
            {r.disabled ? t("staff.enable") : t("staff.disable")}
          </Button>
        </div>
        <DeleteAccount r={r} onDone={reload} />
      </section>
      <Devices uid={r.uid} />
    </div>
  );
}

const COLUMNS = ["code", "name", "whatsapp", "email", "governorate", "school", "gradeLevel", "parent", "courses"];

export default function StudentsPage({ courses }) {
  const { t, L, locale, fmtDate } = useI18n();
  const toast = useToast();
  const mentors = useMentors();
  const [data, setData] = useState(null);
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const [courseId, setCourseId] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(false);
  const show = (uid, edit = false) => { setOpen(uid); setEditing(edit); };
  const reload = useCallback(async () => {
    try {
      setData(await loadStudentRecords());
    } catch (err) {
      setData((d) => d || { list: [], enrollments: [], records: {} });
      toast(errorMessage(err, t));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => void reload(), [reload]);
  if (!data) return <Skeleton h={320} />;

  const title = (id) => L(courses.find((c) => c.id === id)?.title) || id;
  const needle = q.trim().toLowerCase();
  const found = data.list.filter((r) => (!courseId || (courseId === "-" ? !r.courseIds.length : r.courseIds.includes(courseId)))
    && (!needle || [r.code, r.name, r.nameAr, r.nameEn, r.email, r.whatsapp, r.school].some((v) => String(v || "").toLowerCase().includes(needle))));

  const pages = Math.ceil(found.length / PAGE);
  const here = Math.min(page, Math.max(0, pages - 1));

  return (
    <div className="stack" style={{ gap: 32 }}>
      <Waiting records={data.records} title={title} reload={reload} />
      <section className="stack" style={{ gap: 12 }} aria-labelledby="all-students">
        <h2 id="all-students">{t("staff.allStudents")}</h2>
        <div className="row">
          <label className="sr-only" htmlFor="rec-q">{t("staff.search")}</label>
          <input id="rec-q" type="search" className="input grow" style={{ maxWidth: 340 }} placeholder={t("staff.search")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
          <select className="select" style={{ maxWidth: 260 }} aria-label={t("admin.courses")} value={courseId} onChange={(e) => { setCourseId(e.target.value); setPage(0); }}>
            <option value="">{t("info.allCourses")}</option>
            <option value="-">{t("staff.noCourse")}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
          </select>
          <Button size="sm" variant="secondary" disabled={!found.length} onClick={() => downloadXlsx("egy-stem-students.xlsx", [studentSheet({ list: found, courseTitle: title, t, locale, fmtDate })])}>
            <Download aria-hidden="true" />{t("info.download")}
          </Button>
          <Button size="sm" variant="secondary" disabled={!found.some((r) => r.code)} onClick={() => {
            downloadXlsx("egy-stem-certificates.xlsx", [certificateSheet(found)]);
            const skipped = found.filter((r) => !r.code).length;
            if (skipped) toast(t("cert.skipped", { n: skipped }));
          }}>
            <Award aria-hidden="true" />{t("cert.sheet")}
          </Button>
        </div>
        <p className="small muted num">{t("info.count", { n: found.length, missing: found.filter((r) => !r.complete).length })}</p>
        {found.length === 0 ? <Empty icon={Users}>{t("err.notFound")}</Empty> : (
          <div className="table-wrap">
            <table className="table sheet">
              <thead><tr>{COLUMNS.map((k) => <th key={k} scope="col">{t(`info.${k}`)}</th>)}<th scope="col" className="stick-end"><span className="sr-only">{t("out.title")}</span></th></tr></thead>
              <tbody>
                {found.slice(here * PAGE, (here + 1) * PAGE).map((r) => (
                  <Fragment key={r.uid}>
                    <tr>
                      <td className="num" dir="ltr">{r.code || <span className="muted">—</span>}</td>
                      <th scope="row">
                        <button type="button" className="sheet-name" aria-expanded={open === r.uid} onClick={() => show(open === r.uid ? null : r.uid)}>
                          <span><span dir="auto">{r.nameEn || r.name}</span>{r.nameAr && <small dir="rtl">{r.nameAr}</small>}</span>
                          <ChevronDown aria-hidden="true" />
                        </button>
                        {!r.complete && <Pill tone="warn">{t("info.missing")}</Pill>}
                        {r.disabled && <Pill tone="bad">{t("admin.inactive")}</Pill>}
                      </th>
                      <td><Wa n={r.whatsapp} /></td>
                      <td dir="ltr">{r.email}</td>
                      <td>{governorateName(r.governorate, locale)}</td>
                      <td dir="auto">{r.school}</td>
                      <td dir="auto">{r.gradeLevel}</td>
                      <td>{r.parentName && <><span dir="auto">{r.parentName}</span>{r.relation && ` (${t(`consent.${r.relation}`)})`}<div><Wa n={r.parentPhone} /></div></>}</td>
                      <td className="wrap">{r.courseIds.map(title).join(t("common.comma"))}</td>
                      <td className="stick-end">
                        <span className="row" style={{ flexWrap: "nowrap", gap: 4 }}>
                          <button type="button" className="icon-btn edit-btn" aria-label={`${t("staff.editInfo")}: ${r.name}`} onClick={() => show(r.uid, true)}><Pencil aria-hidden="true" /></button>
                          {r.email && <Link className="icon-btn" to={`/admin/messages?to=${r.uid}&by=email`} aria-label={`${t("out.email")}: ${r.name}`}><Mail aria-hidden="true" /></Link>}
                          {r.whatsapp && <Link className="icon-btn" to={`/admin/messages?to=${r.uid}&by=whatsapp`} aria-label={`${t("out.whatsapp")}: ${r.name}`}><MessageCircle aria-hidden="true" /></Link>}
                        </span>
                      </td>
                    </tr>
                    {open === r.uid && <tr><td colSpan={COLUMNS.length + 1}>
                      {editing
                        ? <EditStudent r={r} onCancel={() => setEditing(false)} onDone={async () => { await reload(); setEditing(false); }} />
                        : <Details r={r} enrollments={data.enrollments} courses={courses} title={title} mentors={mentors} reload={reload} onEdit={() => setEditing(true)} />}
                    </td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav className="row" aria-label={t("staff.allStudents")}>
            <Button size="sm" variant="secondary" disabled={here === 0} onClick={() => setPage(here - 1)}>{t("staff.prev")}</Button>
            <span className="small num">{t("staff.pageOf", { n: here + 1, of: pages })}</span>
            <Button size="sm" variant="secondary" disabled={here === pages - 1} onClick={() => setPage(here + 1)}>{t("staff.next")}</Button>
          </nav>
        )}
      </section>
    </div>
  );
}

import { Fragment, useCallback, useEffect, useState } from "react";
import { collection, doc } from "firebase/firestore";
import { UserPlus } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage, listUsers, saveStaff } from "../../firebase/api";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { whatsappLink } from "../../lib/data";
import PhoneInput from "../../components/PhoneInput";
import { cleanPhone, phoneOk } from "../../../../shared/logic/contact.js";
import { Button, Field, Notice, Pill, Skeleton, Tabs, useToast } from "../../components/ui";
import ApplicationsTab from "./ApplicationsTab";
import Hours from "../../components/Hours";
import { PERMS, can, fromTime, toTime } from "../../../../shared/logic/staff.js";

const WEEK = [6, 7, 1, 2, 3, 4, 5]; // Saturday first
const ROLES = ["mentor", "instructor", "admin"];

/** Starts from the number they signed up with, until a work number is saved. */
function StaffForm(props) {
  const { u } = props;
  const contact = useLive(u.phone ? null : doc(db, "contacts", u.uid), u.phone ? null : `contact-${u.uid}`);
  if (contact.loading) return <Skeleton h={200} />;
  return <StaffFormInner {...props} u={{ ...u, phone: u.phone || contact.data?.whatsapp || "" }} />;
}

function StaffFormInner({ u, courses, onDone, onCancel }) {
  const { t, L } = useI18n();
  const toast = useToast();
  const [f, setF] = useState(() => ({
    role: ROLES.includes(u.role) ? u.role : "mentor", phone: cleanPhone(u.phone), disabled: u.disabled, perms: u.perms,
    courseIds: courses.filter((c) => (c.instructorIds || []).includes(u.uid)).map((c) => c.id),
    timed: Boolean(u.hours), days: u.hours?.days || [6, 7, 1, 2, 3], from: toTime(u.hours?.from ?? 960), to: toTime(u.hours?.to ?? 1200), lock: u.hours?.lock || false,
  }));
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const flip = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const timed = f.timed && f.role !== "admin";
  const badPhone = Boolean(f.phone) && !phoneOk(f.phone);
  const bad = badPhone || timed && (!f.days.length || !f.from || !f.to || f.from === f.to);

  const save = async (role, disabled) => {
    setBusy(true);
    try {
      await saveStaff({
        uid: u.uid, role, disabled, phone: f.phone, courses, courseIds: f.courseIds,
        perms: Object.fromEntries((PERMS[role] || []).map((p) => [p, can(role, f.perms, p)])),
        hours: timed && role !== "student" ? { days: [...f.days].sort(), from: fromTime(f.from), to: fromTime(f.to), lock: f.lock } : null,
      });
      toast(t("admin.done"));
      await onDone();
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack staff-form" onSubmit={(e) => { e.preventDefault(); if (!bad) save(f.role, f.disabled); }}>
      <div className="form-grid">
        <Field label={t("admin.role")}>
          <select className="select" value={f.role} onChange={(e) => set("role", e.target.value)}>
            {ROLES.map((r) => <option key={r} value={r}>{t(`admin.${r}`)}</option>)}
          </select>
        </Field>
        <Field label={t("info.whatsapp")} error={badPhone && f.phone.length > 9 && t("info.badPhone")}><PhoneInput label={t("info.whatsapp")} value={f.phone} onChange={(v) => set("phone", v)} /></Field>
      </div>
      {f.role === "admin" ? <Notice tone="warn">{t("staff.adminAll")}</Notice> : (
        <div className="staff-cols">
          <fieldset>
            <legend>{t("staff.perms")}</legend>
            {PERMS[f.role].map((p) => (
              <label key={p} className="check"><input type="checkbox" checked={can(f.role, f.perms, p)} onChange={(e) => set("perms", { ...f.perms, [p]: e.target.checked })} /><span>{t(`perm.${f.role}.${p}`)}</span></label>
            ))}
          </fieldset>
          <fieldset>
            <legend>{t("staff.hours")}</legend>
            <label className="check"><input type="checkbox" checked={f.timed} onChange={(e) => set("timed", e.target.checked)} /><span>{t("staff.setHours")}</span></label>
            {f.timed && (
              <>
                <div className="days">
                  {WEEK.map((d) => <button key={d} type="button" aria-pressed={f.days.includes(d)} onClick={() => set("days", flip(f.days, d))}>{t(`day.${d}`)}</button>)}
                </div>
                <div className="row">
                  <Field label={t("staff.from")}><input className="input" type="time" required value={f.from} onChange={(e) => set("from", e.target.value)} /></Field>
                  <Field label={t("staff.to")}><input className="input" type="time" required value={f.to} onChange={(e) => set("to", e.target.value)} /></Field>
                </div>
                <label className="check"><input type="checkbox" checked={f.lock} onChange={(e) => set("lock", e.target.checked)} /><span>{t("staff.lock")}</span></label>
                {bad && <small className="err" role="alert">{t("staff.badHours")}</small>}
              </>
            )}
          </fieldset>
          {f.role === "instructor" && (
            <fieldset>
              <legend>{t("nav.courses")}</legend>
              {courses.map((c) => <label key={c.id} className="check"><input type="checkbox" checked={f.courseIds.includes(c.id)} onChange={() => set("courseIds", flip(f.courseIds, c.id))} /><span>{L(c.title)}</span></label>)}
            </fieldset>
          )}
          {f.role === "mentor" && <p className="small muted">{t("staff.mentorStudents")}</p>}
        </div>
      )}
      <div className="row">
        <Button type="submit" loading={busy} disabled={busy || bad}>{t("common.save")}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>{t("common.cancel")}</Button>
        {ROLES.includes(u.role) && (
          <>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => save(f.role, !u.disabled)}>{u.disabled ? t("staff.enable") : t("staff.disable")}</Button>
            <Button type="button" variant="danger" disabled={busy} onClick={() => window.confirm(t("staff.removeAsk", { name: u.name })) && save("student", false)}>{t("staff.remove")}</Button>
          </>
        )}
      </div>
    </form>
  );
}

/** Pick someone who already has an account, then give them a role. */
function AddStaff({ people, courses, onDone, onCancel }) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState(null);
  const needle = q.trim().toLowerCase();
  const found = needle ? people.filter((p) => p.name.toLowerCase().includes(needle)).slice(0, 8) : [];
  return (
    <div className="panel stack">
      <h2>{picked ? picked.name : t("staff.add")}</h2>
      {picked ? <StaffForm u={picked} courses={courses} onDone={onDone} onCancel={onCancel} /> : (
        <>
          <Field label={t("admin.search")} hint={t("staff.addHint")}><input className="input" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} /></Field>
          {found.length > 0 && (
            <ul className="list">
              {found.map((p) => <li key={p.uid} className="row-between"><span dir="auto">{p.name} <span className="tiny muted num" dir="ltr">{p.ageGroup}</span></span><Button size="sm" variant="secondary" onClick={() => setPicked(p)}>{t("staff.choose")}</Button></li>)}
            </ul>
          )}
          {needle && !found.length && <p className="small muted">{t("err.notFound")}</p>}
          <div><Button variant="ghost" onClick={onCancel}>{t("common.cancel")}</Button></div>
        </>
      )}
    </div>
  );
}

export default function StaffPage({ courses }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("staff");
  const asked = useLive(collection(db, "applications"), "a-applications");
  return (
    <>
      <Tabs label={t("staff.title")} value={tab} onChange={setTab} tabs={[{ id: "staff", label: t("staff.title") }, { id: "requests", label: t("join.requests"), count: asked.data?.length }]} />
      {tab === "staff" ? <StaffSheet courses={courses} /> : <ApplicationsTab />}
    </>
  );
}

function StaffSheet({ courses }) {
  const { t, L } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [open, setOpen] = useState(null);
  const mentoring = useLive(collection(db, "mentoring"), "a-mentoring");
  const load = useCallback(async () => {
    try {
      setUsers(await listUsers());
      setOpen(null);
    } catch (err) {
      setUsers((x) => x || []);
      toast(errorMessage(err, t));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => void load(), [load]);
  if (!users) return <Skeleton h={240} />;

  const staff = users.filter((u) => ROLES.includes(u.role)).sort((a, b) => ROLES.indexOf(b.role) - ROLES.indexOf(a.role) || a.name.localeCompare(b.name));
  const work = (u) => {
    if (u.role === "admin") return <span className="muted">{t("staff.everything")}</span>;
    if (u.role === "mentor") return t("staff.studentCount", { n: (mentoring.data || []).filter((m) => m.mentorUids?.includes(u.uid)).length });
    return courses.filter((c) => c.instructorIds?.includes(u.uid)).map((c) => L(c.title)).join(t("common.comma")) || <span className="muted">{t("staff.noCourses")}</span>;
  };
  const access = (u) => {
    const off = PERMS[u.role].filter((p) => !can(u.role, u.perms, p));
    if (!off.length) return t("staff.allOn");
    return <span className="row" style={{ gap: 4 }}>{off.map((p) => <Pill key={p} tone="warn" icon={false}>{t("staff.without", { what: t(`perm.${p}`) })}</Pill>)}</span>;
  };

  return (
    <div className="stack">
      {open === "+" ? <AddStaff people={users.filter((u) => !ROLES.includes(u.role))} courses={courses} onDone={load} onCancel={() => setOpen(null)} /> : (
        <div><Button onClick={() => setOpen("+")}><UserPlus aria-hidden="true" />{t("staff.add")}</Button></div>
      )}
      <div className="table-wrap">
        <table className="table sheet">
          <thead><tr>{["info.name", "admin.role", "info.whatsapp", "staff.work", "staff.hours", "staff.perms", "admin.status"].map((k) => <th key={k} scope="col">{t(k)}</th>)}<th className="stick-end" /></tr></thead>
          <tbody>
            {staff.map((u) => (
              <Fragment key={u.uid}>
                <tr>
                  <th scope="row" dir="auto">{u.name}</th>
                  <td>{t(`admin.${u.role}`)}</td>
                  <td>{u.phone && <a className="link num" dir="ltr" href={whatsappLink(u.phone)} target="_blank" rel="noreferrer">{u.phone}</a>}</td>
                  <td className="wrap">{work(u)}</td>
                  <td className="wrap"><Hours hours={u.hours} />{u.hours?.lock && <div className="tiny muted">{t("staff.locked")}</div>}</td>
                  <td className="wrap">{access(u)}</td>
                  <td>{u.disabled ? <Pill tone="bad">{t("admin.inactive")}</Pill> : <Pill tone="ok">{t("admin.active")}</Pill>}</td>
                  <td className="stick-end">{u.uid === user.uid ? <span className="tiny muted">{t("staff.you")}</span> : <Button size="sm" variant="secondary" aria-label={`${t("teach.edit")}: ${u.name}`} aria-expanded={open === u.uid} onClick={() => setOpen(open === u.uid ? null : u.uid)}>{t("teach.edit")}</Button>}</td>
                </tr>
                {open === u.uid && <tr><td colSpan={8}><StaffForm u={u} courses={courses} onDone={load} onCancel={() => setOpen(null)} /></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import { useState } from "react";
import { Download, KeyRound, MonitorSmartphone, Search, Users } from "lucide-react";
import {
  errorMessage, findUsers, issueLicense, listDevices, resetDevices, setEnrollment, setRole, setUserDisabled,
} from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { Button, Empty, Field, Pill, useToast } from "../../components/ui";

function UserDetail({ u, courses, onChanged }) {
  const { t, L, fmtDate } = useI18n();
  const toast = useToast();
  const [role, setRoleVal] = useState(u.role);
  const [devices, setDevices] = useState(null);
  const [enr, setEnr] = useState({ courseId: "", expires: "" });
  const [lic, setLic] = useState({ courseId: "", deviceId: "", days: 0 });
  const [busy, setBusy] = useState(null);

  const run = async (key, fn, okMsg = t("admin.done")) => {
    setBusy(key);
    try {
      const r = await fn();
      toast(okMsg);
      return r;
    } catch (err) {
      toast(errorMessage(err, t));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const loadDevices = () => run("dev", async () => setDevices(await listDevices({ uid: u.uid })), "");

  const downloadLicense = async () => {
    const r = await run("lic", () => issueLicense({ uid: u.uid, courseId: lic.courseId, deviceId: lic.deviceId.trim(), days: Number(lic.days) || 0 }));
    if (!r) return;
    const blob = new Blob([JSON.stringify(r.license, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = r.fileName;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="stack" style={{ paddingBlockStart: 12 }}>
      <div className="form-grid">
        <div className="panel stack">
          <h4>{t("admin.role")}</h4>
          <div className="row">
            <select className="select" style={{ maxWidth: 200 }} value={role} onChange={(e) => setRoleVal(e.target.value)} aria-label={t("admin.role")}>
              <option value="student">{t("admin.student")}</option>
              <option value="instructor">{t("admin.instructor")}</option>
              <option value="admin">{t("admin.admin")}</option>
            </select>
            <Button size="sm" variant="secondary" disabled={role === u.role} loading={busy === "role"} onClick={() => run("role", () => setRole({ uid: u.uid, role })).then(onChanged)}>
              {t("common.save")}
            </Button>
          </div>
          <Button size="sm" variant={u.disabled ? "secondary" : "danger"} loading={busy === "dis"} onClick={() => run("dis", () => setUserDisabled({ uid: u.uid, disabled: !u.disabled })).then(onChanged)}>
            {u.disabled ? t("admin.enable") : t("admin.disable")}
          </Button>
          <p className="tiny muted" dir="ltr">uid: {u.uid}</p>
        </div>

        <div className="panel stack">
          <h4>{t("admin.enroll")}</h4>
          <Field label={t("admin.courses")}>
            <select className="select" value={enr.courseId} onChange={(e) => setEnr({ ...enr, courseId: e.target.value })}>
              <option value="">—</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
            </select>
          </Field>
          <Field label={t("admin.expires")}>
            <input className="input" type="date" value={enr.expires} onChange={(e) => setEnr({ ...enr, expires: e.target.value })} />
          </Field>
          <div className="row">
            <Button size="sm" disabled={!enr.courseId} loading={busy === "enr"} onClick={() => run("enr", () => setEnrollment({
              uid: u.uid, courseId: enr.courseId, active: true,
              expiresAt: enr.expires ? new Date(`${enr.expires}T23:59:59+02:00`).getTime() : null,
            }))}>{t("admin.activate")}</Button>
            <Button size="sm" variant="ghost" disabled={!enr.courseId} loading={busy === "enr0"} onClick={() => run("enr0", () => setEnrollment({ uid: u.uid, courseId: enr.courseId, active: false }))}>
              {t("admin.deactivate")}
            </Button>
          </div>
        </div>

        <div className="panel stack">
          <h4 className="row" style={{ gap: 6 }}><MonitorSmartphone aria-hidden="true" width={18} />{t("admin.devices")}</h4>
          {devices === null ? (
            <div><Button size="sm" variant="secondary" loading={busy === "dev"} onClick={loadDevices}>{t("admin.devices")}</Button></div>
          ) : devices.length === 0 ? (
            <p className="small muted">{t("admin.noDevices")}</p>
          ) : (
            <ul className="stack small" style={{ gap: 6, listStyle: "none" }}>
              {devices.map((d) => (
                <li key={d.id} className="row-between">
                  <span><Pill>{d.kind}</Pill> <span className="tiny muted">{fmtDate(d.lastSeen)}</span></span>
                  <button type="button" className="btn ghost sm" onClick={() => run("dev1", () => resetDevices({ uid: u.uid, deviceId: d.id })).then(loadDevices)}>✕</button>
                </li>
              ))}
            </ul>
          )}
          <Button size="sm" variant="danger" loading={busy === "reset"} onClick={() => run("reset", () => resetDevices({ uid: u.uid })).then(() => setDevices([]))}>
            {t("admin.resetDevices")}
          </Button>
        </div>

        <div className="panel stack">
          <h4 className="row" style={{ gap: 6 }}><KeyRound aria-hidden="true" width={18} />{t("admin.license")}</h4>
          <Field label={t("admin.courses")}>
            <select className="select" value={lic.courseId} onChange={(e) => setLic({ ...lic, courseId: e.target.value })}>
              <option value="">—</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
            </select>
          </Field>
          <Field label={t("admin.deviceId")}>
            <input className="input" dir="ltr" value={lic.deviceId} onChange={(e) => setLic({ ...lic, deviceId: e.target.value })} />
          </Field>
          <Field label={t("admin.days")}>
            <input className="input num" type="number" min="0" value={lic.days} onChange={(e) => setLic({ ...lic, days: e.target.value })} />
          </Field>
          <div>
            <Button size="sm" disabled={!lic.courseId || lic.deviceId.trim().length < 8} loading={busy === "lic"} onClick={downloadLicense}>
              <Download aria-hidden="true" />{t("admin.issue")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function UsersTab({ courses }) {
  const { t } = useI18n();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);

  const search = async (e) => {
    e?.preventDefault();
    setBusy(true);
    try {
      setResults(await findUsers({ query: q }));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <form className="row" onSubmit={search}>
        <label className="sr-only" htmlFor="user-q">{t("admin.search")}</label>
        <input id="user-q" className="input grow" style={{ maxWidth: 420 }} placeholder={t("admin.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" loading={busy}>{!busy && <Search aria-hidden="true" />}{t("admin.searchBtn")}</Button>
      </form>
      {results && results.length === 0 && <Empty icon={Users}>{t("err.notFound")}</Empty>}
      {results && results.length > 0 && (
        <ul className="panel flush list">
          {results.map((u) => (
            <li key={u.uid}>
              <button
                type="button"
                className="row-between"
                style={{ width: "100%", background: "none", border: 0, cursor: "pointer", textAlign: "start" }}
                aria-expanded={open === u.uid}
                onClick={() => setOpen(open === u.uid ? null : u.uid)}
              >
                <span>
                  <strong>{u.name || "—"}</strong> <span className="small muted" dir="ltr">{u.email}</span>
                </span>
                <span className="row">
                  {u.ageGroup && <Pill>{u.ageGroup}</Pill>}
                  <Pill tone={u.role === "admin" ? "bad" : u.role === "instructor" ? "info" : ""} icon={false}>{t(`admin.${u.role}`)}</Pill>
                  {u.disabled && <Pill tone="warn">{t("admin.inactive")}</Pill>}
                </span>
              </button>
              {open === u.uid && <UserDetail u={u} courses={courses} onChanged={search} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


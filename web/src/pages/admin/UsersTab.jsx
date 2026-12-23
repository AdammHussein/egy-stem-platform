import { useCallback, useEffect, useState } from "react";
import { Search, Users } from "lucide-react";
import { errorMessage, listUsers, setEnrollment, setRole } from "../../firebase/api";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { Button, Empty, Field, Pill, Skeleton, useToast } from "../../components/ui";

function UserDetail({ u, courses, onChanged }) {
  const { t, L } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [role, setRoleVal] = useState(u.role);
  const [enr, setEnr] = useState({ courseId: "", expires: "" });
  const [busy, setBusy] = useState(null);
  const isMe = u.uid === user.uid;

  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
      toast(t("admin.done"));
      onChanged();
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="stack" style={{ paddingBlockStart: 12 }}>
      <div className="form-grid">
        <div className="panel stack">
          <h4>{t("admin.role")}</h4>
          {isMe ? (
            <p className="small muted">{t("admin.ownRole")}</p>
          ) : (
            <>
              <div className="row">
                <select className="select" style={{ maxWidth: 200 }} value={role} onChange={(e) => setRoleVal(e.target.value)} aria-label={t("admin.role")}>
                  <option value="student">{t("admin.student")}</option>
                  <option value="mentor">{t("admin.mentor")}</option>
                  <option value="instructor">{t("admin.instructor")}</option>
                  <option value="admin">{t("admin.admin")}</option>
                </select>
                <Button size="sm" variant="secondary" disabled={role === u.role} loading={busy === "role"} onClick={() => run("role", () => setRole({ uid: u.uid, role, disabled: u.disabled }))}>
                  {t("common.save")}
                </Button>
              </div>
              <div>
                <Button size="sm" variant={u.disabled ? "secondary" : "danger"} loading={busy === "dis"} onClick={() => run("dis", () => setRole({ uid: u.uid, role: u.role, disabled: !u.disabled }))}>
                  {u.disabled ? t("admin.enable") : t("admin.disable")}
                </Button>
              </div>
            </>
          )}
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
      </div>
    </div>
  );
}

export default function UsersTab({ courses }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [users, setUsers] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(() => {
    listUsers().then(setUsers).catch((err) => {
      setUsers([]);
      toast(errorMessage(err, t));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  if (!users) return <Skeleton h={240} />;
  const needle = q.trim().toLowerCase();
  const found = users.filter((u) => !needle || u.name.toLowerCase().includes(needle));

  return (
    <div className="stack">
      <div className="row">
        <Search aria-hidden="true" width={18} />
        <label className="sr-only" htmlFor="user-q">{t("admin.search")}</label>
        <input id="user-q" className="input grow" style={{ maxWidth: 420 }} placeholder={t("admin.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="small muted num">{found.length}</span>
      </div>
      {found.length === 0 ? <Empty icon={Users}>{t("err.notFound")}</Empty> : (
        <ul className="panel flush list">
          {found.slice(0, 100).map((u) => (
            <li key={u.uid}>
              <button
                type="button"
                className="row-between"
                style={{ width: "100%", background: "none", border: 0, cursor: "pointer", textAlign: "start" }}
                aria-expanded={open === u.uid}
                onClick={() => setOpen(open === u.uid ? null : u.uid)}
              >
                <span>
                  <strong>{u.name || "—"}</strong> <span className="tiny muted">{fmtDate(u.createdAt, { dateStyle: "medium" })}</span>
                </span>
                <span className="row">
                  {u.ageGroup && <Pill>{u.ageGroup}</Pill>}
                  <Pill tone={u.role === "admin" ? "bad" : u.role === "instructor" ? "info" : ""} icon={false}>{t(`admin.${u.role}`)}</Pill>
                  {u.disabled && <Pill tone="warn">{t("admin.inactive")}</Pill>}
                </span>
              </button>
              {open === u.uid && <UserDetail key={`${u.role}-${u.disabled}`} u={u} courses={courses} onChanged={load} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

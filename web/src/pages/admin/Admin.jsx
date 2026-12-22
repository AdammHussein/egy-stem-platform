import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { collection, deleteDoc, doc, getDoc, query, setDoc, where } from "firebase/firestore";
import { BookOpen, Bot, Inbox, Megaphone, MessageCircle, ShieldCheck, Users } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage, reviewConsent, setEnrollment } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { isEnrollmentActive, toMillis } from "../../lib/data";
import { Button, Empty, Field, Notice, Pill, Progress, Tabs, useToast } from "../../components/ui";
import UsersTab from "./UsersTab";
import { AnnouncementForm, AnnouncementList } from "../teach/CommsTab";

function useNames(uids) {
  const [names, setNames] = useState({});
  const key = [...new Set(uids)].sort().join(",");
  useEffect(() => {
    if (!key) return;
    Promise.all(key.split(",").map((u) => getDoc(doc(db, "users", u)).catch(() => null))).then((snaps) => {
      const m = {};
      key.split(",").forEach((u, i) => (m[u] = snaps[i]?.exists() ? snaps[i].data() : null));
      setNames(m);
    });
  }, [key]);
  return names;
}

function RequestsTab({ courses }) {
  const { t, L, fmtDate } = useI18n();
  const toast = useToast();
  const reqs = useLive(collection(db, "enrollmentRequests"), "a-requests");
  const users = useNames((reqs.data || []).map((r) => r.uid));
  const [busy, setBusy] = useState(null);
  const title = (id) => L(courses.find((c) => c.id === id)?.title) || id;

  const activate = async (r) => {
    setBusy(r.id);
    try {
      await setEnrollment({ uid: r.uid, courseId: r.courseId, active: true });
      toast(t("admin.done"));
    } catch (err) {
      toast(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  const list = [...(reqs.data || [])].sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
  if (list.length === 0) return <Empty icon={Inbox}>{t("admin.noRequests")}</Empty>;
  return (
    <ul className="panel flush list">
      {list.map((r) => (
        <li key={r.id} className="row-between">
          <div>
            <strong>{users[r.uid]?.name || r.uid.slice(0, 8)}</strong> → {title(r.courseId)}
            <div className="tiny muted">{fmtDate(r.createdAt)} {users[r.uid]?.ageGroup && `· ${users[r.uid].ageGroup}`}</div>
          </div>
          <div className="row">
            <Button size="sm" loading={busy === r.id} onClick={() => activate(r)}>{t("admin.activate")}</Button>
            <Button size="sm" variant="ghost" onClick={() => deleteDoc(doc(db, "enrollmentRequests", r.id))}>{t("admin.dismiss")}</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function EnrollmentsTab({ courses }) {
  const { t, L, fmtDate } = useI18n();
  const toast = useToast();
  const [courseId, setCourseId] = useState("");
  const enr = useLive(courseId ? query(collection(db, "enrollments"), where("courseId", "==", courseId)) : null, courseId ? `a-enr-${courseId}` : null);
  const users = useNames((enr.data || []).map((e) => e.uid));

  const toggle = async (e) => {
    try {
      await setEnrollment({ uid: e.uid, courseId, active: !isEnrollmentActive(e), expiresAt: isEnrollmentActive(e) ? toMillis(e.expiresAt) || null : null });
      toast(t("admin.done"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };

  return (
    <div className="stack">
      <Field label={t("admin.courses")}>
        <select className="select" style={{ maxWidth: 420 }} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">—</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
        </select>
      </Field>
      {courseId && (
        (enr.data || []).length === 0 ? <Empty icon={Users}>{t("teach.noStudents")}</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t("auth.name")}</th><th>{t("admin.expires")}</th><th>{t("admin.status")}</th><th /></tr></thead>
              <tbody>
                {enr.data.map((e) => (
                  <tr key={e.id}>
                    <td>{users[e.uid]?.name || e.uid.slice(0, 8)}</td>
                    <td className="small">{e.expiresAt ? fmtDate(e.expiresAt, { dateStyle: "medium" }) : "–"}</td>
                    <td>{isEnrollmentActive(e) ? <Pill tone="ok">{t("admin.active")}</Pill> : <Pill tone="warn">{t("admin.inactive")}</Pill>}</td>
                    <td><Button size="sm" variant="secondary" onClick={() => toggle(e)}>{isEnrollmentActive(e) ? t("admin.deactivate") : t("admin.activate")}</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}

const EMPTY_COURSE = { id: "", titleEn: "", titleAr: "", descEn: "", descAr: "", track: "kids", ageRange: "8-12", sessionsCount: 8, order: 1, coverUrl: "", instructorIds: "", published: false };

function CoursesTab({ courses }) {
  const { t, L } = useI18n();
  const toast = useToast();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const edit = (c) =>
    setF(c ? {
      id: c.id, titleEn: c.title?.en || "", titleAr: c.title?.ar || "", descEn: c.description?.en || "", descAr: c.description?.ar || "",
      track: c.track || "kids", ageRange: c.ageRange || "", sessionsCount: c.sessionsCount || 0, order: c.order || 0,
      coverUrl: c.coverUrl || "", instructorIds: (c.instructorIds || []).join(", "), published: !!c.published, existing: true,
    } : { ...EMPTY_COURSE });

  const save = async (e) => {
    e.preventDefault();
    if (!/^[a-z0-9-]{2,60}$/.test(f.id)) return toast(t("admin.courseId"));
    setBusy(true);
    try {
      await setDoc(doc(db, "courses", f.id), {
        title: { en: f.titleEn.trim(), ar: f.titleAr.trim() },
        description: { en: f.descEn.trim(), ar: f.descAr.trim() },
        track: f.track,
        ageRange: f.ageRange.trim(),
        sessionsCount: Number(f.sessionsCount) || 0,
        order: Number(f.order) || 0,
        coverUrl: f.coverUrl.trim() || null,
        instructorIds: f.instructorIds.split(",").map((s) => s.trim()).filter(Boolean),
        published: f.published,
      }, { merge: true });
      setF(null);
      toast(t("admin.done"));
    } catch {
      toast(t("err.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      {f ? (
        <form className="panel stack" onSubmit={save}>
          <div className="form-grid">
            <Field label={t("admin.courseId")}><input className="input" dir="ltr" value={f.id} onChange={set("id")} disabled={f.existing} required /></Field>
            <Field label={t("admin.track")}>
              <select className="select" value={f.track} onChange={set("track")}>
                <option value="kids">{t("courses.kids")}</option>
                <option value="stem">{t("courses.stem")}</option>
              </select>
            </Field>
            <Field label={t("admin.ages")}><input className="input" dir="ltr" value={f.ageRange} onChange={set("ageRange")} /></Field>
            <Field label={t("admin.sessionsCount")}><input className="input num" type="number" min="0" value={f.sessionsCount} onChange={set("sessionsCount")} /></Field>
            <Field label={t("teach.order")}><input className="input num" type="number" value={f.order} onChange={set("order")} /></Field>
            <Field label={t("admin.titleEn")}><input className="input" dir="ltr" value={f.titleEn} onChange={set("titleEn")} required /></Field>
            <Field label={t("admin.titleAr")}><input className="input" dir="rtl" value={f.titleAr} onChange={set("titleAr")} required /></Field>
            <Field label={t("admin.descEn")} className="full"><textarea className="textarea" dir="ltr" value={f.descEn} onChange={set("descEn")} /></Field>
            <Field label={t("admin.descAr")} className="full"><textarea className="textarea" dir="rtl" value={f.descAr} onChange={set("descAr")} /></Field>
            <Field label="Cover image URL" className="full"><input className="input" dir="ltr" value={f.coverUrl} onChange={set("coverUrl")} /></Field>
            <Field label={t("admin.instructorIds")} className="full"><input className="input" dir="ltr" value={f.instructorIds} onChange={set("instructorIds")} /></Field>
            <label className="check full"><input type="checkbox" checked={f.published} onChange={set("published")} /><span>{t("admin.publishedToggle")}</span></label>
          </div>
          <div className="row">
            <Button type="submit" loading={busy}>{t("common.save")}</Button>
            <Button type="button" variant="ghost" onClick={() => setF(null)}>{t("common.cancel")}</Button>
          </div>
        </form>
      ) : (
        <div><Button onClick={() => edit(null)}>{t("admin.newCourse")}</Button></div>
      )}
      <ul className="panel flush list">
        {courses.map((c) => (
          <li key={c.id} className="row-between">
            <div>
              <strong>{L(c.title)}</strong> <span className="tiny muted" dir="ltr">{c.id}</span>
              <div className="row tiny">
                {c.published ? <Pill tone="ok">{t("teach.published")}</Pill> : <Pill tone="warn">{t("teach.draft")}</Pill>}
                <Pill>{(c.instructorIds || []).length} {t("admin.instructor")}</Pill>
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={() => edit(c)}>{t("teach.edit")}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConsentsTab() {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const list = useLive(query(collection(db, "consents"), where("status", "==", "pending")), "a-consents");
  const users = useNames((list.data || []).map((c) => c.id));
  const review = async (uid, status) => {
    try {
      await reviewConsent({ uid, status });
      toast(t("admin.done"));
    } catch (err) {
      toast(errorMessage(err, t));
    }
  };
  if ((list.data || []).length === 0) return <Empty icon={ShieldCheck}>{t("admin.noConsents")}</Empty>;
  return (
    <ul className="panel flush list">
      {list.data.map((c) => (
        <li key={c.id} className="row-between">
          <div className="stack" style={{ gap: 2 }}>
            <strong>{users[c.id]?.name || c.id.slice(0, 8)} <span className="tiny muted">({users[c.id]?.ageGroup})</span></strong>
            <span className="small">{c.parentName} · {t(`consent.${c.relation}`)} · <a className="link" dir="ltr" href={`tel:${c.parentPhone}`}>{c.parentPhone}</a></span>
            <span className="tiny muted">{fmtDate(c.createdAt)}</span>
          </div>
          <div className="row">
            <a className="btn ghost sm" href={`https://wa.me/${c.parentPhone.replace(/\D/g, "").replace(/^0/, "20")}`} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden="true" />WhatsApp
            </a>
            <Button size="sm" onClick={() => review(c.id, "verified")}>{t("admin.verify")}</Button>
            <Button size="sm" variant="ghost" onClick={() => review(c.id, "rejected")}>{t("teach.reject")}</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function UsageTab() {
  const { t } = useI18n();
  const month = new Date().toISOString().slice(0, 7);
  const usage = useLive(doc(db, "aiUsage", month), `a-usage-${month}`);
  const u = usage.data || {};
  const budget = u.budgetUsd || 10;
  const spent = u.costUsd || 0;
  return (
    <div className="panel stack" style={{ maxWidth: 520 }}>
      <h3>{month}</h3>
      <dl className="kv">
        <dt>{t("admin.spent")}</dt><dd className="num">${spent.toFixed(4)}</dd>
        <dt>{t("admin.budget")}</dt><dd className="num">${budget}</dd>
        <dt>{t("admin.calls")}</dt><dd className="num">{Object.entries(u.calls || {}).map(([k, v]) => `${k}: ${v}`).join(" · ") || 0}</dd>
      </dl>
      <Progress value={(spent / budget) * 100} label={t("admin.spent")} />
      {spent / budget > 0.8 && <Notice tone="warn">{Math.round((spent / budget) * 100)}%</Notice>}
    </div>
  );
}

function Admin() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "users";
  const courses = useLive(collection(db, "courses"), "a-courses");
  const reqs = useLive(collection(db, "enrollmentRequests"), "a-requests");
  const consents = useLive(query(collection(db, "consents"), where("status", "==", "pending")), "a-consents");
  const list = [...(courses.data || [])].sort((a, b) => (a.order || 0) - (b.order || 0));

  const tabs = [
    { id: "users", label: t("admin.users"), icon: Users },
    { id: "requests", label: t("admin.requests"), icon: Inbox, count: reqs.data?.length || 0 },
    { id: "enrollments", label: t("admin.enrollments"), icon: BookOpen },
    { id: "courses", label: t("admin.courses"), icon: BookOpen },
    { id: "consents", label: t("admin.consents"), icon: ShieldCheck, count: consents.data?.length || 0 },
    { id: "announcements", label: t("admin.announcements"), icon: Megaphone },
    { id: "usage", label: t("admin.usage"), icon: Bot },
  ];

  return (
    <div className="container page">
      <div className="page-head"><h1>{t("admin.title")}</h1></div>
      <Tabs tabs={tabs} value={tab} onChange={(id) => setParams({ tab: id })} label={t("admin.title")} />
      {tab === "users" && <UsersTab courses={list} />}
      {tab === "requests" && <RequestsTab courses={list} />}
      {tab === "enrollments" && <EnrollmentsTab courses={list} />}
      {tab === "courses" && <CoursesTab courses={list} />}
      {tab === "consents" && <ConsentsTab />}
      {tab === "announcements" && (
        <div className="dash-grid">
          <AnnouncementList courseId={null} />
          <AnnouncementForm courseId={null} />
        </div>
      )}
      {tab === "usage" && <UsageTab />}
    </div>
  );
}

export default Admin;

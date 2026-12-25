import { useState } from "react";
import { Link } from "react-router-dom";
import { collection, doc, query, setDoc, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { useNames } from "../../lib/useNames";
import { Button, Field, Pill, Tabs, useToast } from "../../components/ui";
import BinTab from "./BinTab";
import CertificatesTab from "./CertificatesTab";
import FeedbackTab from "./FeedbackTab";
import ImageUpload from "../../components/ImageUpload";

const EMPTY_COURSE = { id: "", titleEn: "", titleAr: "", descEn: "", descAr: "", track: "kids", ageRange: "8-12", sessionsCount: 8, order: 1, coverUrl: "", instructorIds: [], published: false };

export default function CoursesPage({ courses }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("courses");
  return (
    <>
      <Tabs label={t("nav.courses")} value={tab} onChange={setTab} tabs={[{ id: "courses", label: t("nav.courses") }, { id: "certificates", label: t("cert.tab") }, { id: "feedback", label: t("feed.tab") }, { id: "bin", label: t("bin.tab") }]} />
      {tab === "courses" && <CourseList courses={courses} />}
      {tab === "certificates" && <CertificatesTab courses={courses} />}
      {tab === "bin" && <BinTab courses={courses} />}
      {tab === "feedback" && <FeedbackTab courses={courses} />}
    </>
  );
}

function CourseList({ courses }) {
  const { t, L } = useI18n();
  const toast = useToast();
  const [f, setF] = useState(null);
  const staff = useLive(query(collection(db, "roles"), where("role", "==", "instructor")), "a-instructors");
  const names = useNames((staff.data || []).map((r) => r.id));
  const toggleInstructor = (uid) =>
    setF((x) => ({ ...x, instructorIds: x.instructorIds.includes(uid) ? x.instructorIds.filter((i) => i !== uid) : [...x.instructorIds, uid] }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const edit = (c) =>
    setF(c ? {
      id: c.id, titleEn: c.title?.en || "", titleAr: c.title?.ar || "", descEn: c.description?.en || "", descAr: c.description?.ar || "",
      track: c.track || "kids", ageRange: c.ageRange || "", sessionsCount: c.sessionsCount || 0, order: c.order || 0,
      coverUrl: c.coverUrl || "", instructorIds: c.instructorIds || [], published: !!c.published, existing: true,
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
        coverUrl: f.coverUrl || null,
        instructorIds: f.instructorIds,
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
            <ImageUpload label={t("admin.cover")} value={f.coverUrl} onChange={(url) => setF((x) => ({ ...x, coverUrl: url }))} />
            <fieldset className="full stack" style={{ border: 0, padding: 0, gap: 6 }}>
              <legend className="small">{t("admin.instructorIds")}</legend>
              {(staff.data || []).length === 0 && <p className="small muted">{t("admin.noInstructors")}</p>}
              {(staff.data || []).map((r) => (
                <label key={r.id} className="check"><input type="checkbox" checked={f.instructorIds.includes(r.id)} onChange={() => toggleInstructor(r.id)} /><span>{names[r.id]?.name || r.id.slice(0, 8)}</span></label>
              ))}
            </fieldset>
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
            <div className="row">
              <Link className="btn sm primary" to={`/teach/${c.id}`}>{t("staff.openCourse")}</Link>
              <Button size="sm" variant="secondary" onClick={() => edit(c)}>{t("staff.courseDetails")}</Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

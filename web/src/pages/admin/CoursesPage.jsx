import { useState } from "react";
import { Link } from "react-router-dom";
import { collection, doc, query, setDoc, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { useNames } from "../../lib/useNames";
import { errorMessage, renumberCourse } from "../../firebase/api";
import { idStyle, studentCode, validIdStyle } from "../../../../shared/logic/outreach.js";
import { Button, Field, Pill, Tabs, useToast } from "../../components/ui";
import BinTab from "./BinTab";
import CertificatesTab from "./CertificatesTab";
import FeedbackTab from "./FeedbackTab";
import ImageUpload from "../../components/ImageUpload";
import { digits } from "../../../../shared/logic/contact.js";

const EMPTY_COURSE = { id: "", titleEn: "", titleAr: "", descEn: "", descAr: "", track: "kids", ageRange: "8-12", sessionsCount: 8, order: 1, coverUrl: "", instructorIds: [], published: false, idKeyword: "", idStart: "1", idAfter: false, renumber: false };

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

/** What this course's Student IDs look like: a keyword, the first number, and which comes first. */
function IdStyle({ f, setF }) {
  const { t } = useI18n();
  const saved = { keyword: f.idKeyword, start: f.idStart, after: f.idAfter };
  const ok = !f.idKeyword || validIdStyle(saved);
  const style = idStyle({ studentIds: saved }, new Date().getFullYear());
  const counter = useLive(doc(db, "counters", style.counter), `counter-${style.counter}`);
  const next = (counter.data?.last ?? style.start - 1) + 1;
  return (
    <fieldset className="full stack id-style">
      <legend>{t("ids.title")}</legend>
      <div className="form-grid scoring">
        <Field label={t("ids.keyword")}><input className="input num" dir="ltr" maxLength={10} placeholder="ES" autoComplete="off" value={f.idKeyword} onChange={(e) => setF((x) => ({ ...x, idKeyword: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") }))} /></Field>
        <Field label={t("ids.start")} error={!ok && t("ids.badStart")}><input className="input num" dir="ltr" inputMode="numeric" maxLength={8} disabled={!f.idKeyword} value={f.idStart} onChange={(e) => setF((x) => ({ ...x, idStart: digits(e.target.value) }))} /></Field>
        <Field label={t("ids.order")}>
          <select className="select" disabled={!f.idKeyword} value={f.idAfter ? "after" : "before"} onChange={(e) => setF((x) => ({ ...x, idAfter: e.target.value === "after" }))}>
            <option value="before">{t("ids.before")}</option>
            <option value="after">{t("ids.after")}</option>
          </select>
        </Field>
      </div>
      {ok && !counter.loading && <p className="small muted">{t("ids.next")} <strong className="num" dir="ltr">{studentCode(style, next)}</strong>{t("common.comma")}<span className="num" dir="ltr">{studentCode(style, next + 1)}</span>…</p>}
      {f.existing && <label className="check"><input type="checkbox" checked={f.renumber} onChange={(e) => setF((x) => ({ ...x, renumber: e.target.checked }))} /><span>{t("ids.renumber")}<small className="hint" style={{ display: "block" }}>{t("ids.renumberHint")}</small></span></label>}
    </fieldset>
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
      idKeyword: c.studentIds?.keyword || "", idStart: c.studentIds?.start || "1", idAfter: c.studentIds?.after || false, renumber: false,
    } : { ...EMPTY_COURSE });

  const save = async (e) => {
    e.preventDefault();
    if (!/^[a-z0-9-]{2,60}$/.test(f.id)) return toast(t("admin.courseId"));
    const studentIds = f.idKeyword ? { keyword: f.idKeyword, start: f.idStart, after: f.idAfter } : null;
    if (studentIds && !validIdStyle(studentIds)) return toast(t("ids.badStart"));
    if (f.renumber && !window.confirm(t("ids.renumberAsk"))) return;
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
        studentIds,
      }, { merge: true });
      const changed = f.renumber ? await renumberCourse(f.id) : null;
      setF(null);
      toast(changed === null ? t("admin.done") : t("ids.renumbered", { n: changed }));
    } catch (err) {
      toast(errorMessage(err, t));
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
            <IdStyle f={f} setF={setF} />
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

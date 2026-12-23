import { useEffect, useState } from "react";
import { Download, Search, Users } from "lucide-react";
import { errorMessage } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { whatsappLink } from "../../lib/data";
import { governorateName } from "../../lib/governorates";
import { loadStudentRecords, studentSheet } from "../../lib/records";
import { downloadXlsx } from "../../lib/xlsx";
import { Button, Empty, Pill, Skeleton, useToast } from "../../components/ui";

export default function StudentsDataTab({ courses }) {
  const { t, L, locale, fmtDate } = useI18n();
  const toast = useToast();
  const [list, setList] = useState(null);
  const [q, setQ] = useState("");
  const [courseId, setCourseId] = useState("");
  useEffect(() => {
    loadStudentRecords().then((r) => setList(r.list), (err) => {
      setList([]);
      toast(errorMessage(err, t));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!list) return <Skeleton h={240} />;

  const courseTitle = (id) => L(courses.find((c) => c.id === id)?.title) || id;
  const needle = q.trim().toLowerCase();
  const found = list.filter((r) => (!courseId || r.courseIds.includes(courseId))
    && (!needle || [r.name, r.nameAr, r.nameEn, r.email, r.whatsapp, r.school].some((v) => String(v || "").toLowerCase().includes(needle))));
  const missing = found.filter((r) => !r.complete).length;
  const link = (n) => n && <a className="link num" dir="ltr" href={whatsappLink(n)} target="_blank" rel="noreferrer">{n}</a>;

  return (
    <div className="stack">
      <div className="row">
        <Search aria-hidden="true" width={18} />
        <label className="sr-only" htmlFor="rec-q">{t("info.search")}</label>
        <input id="rec-q" className="input grow" style={{ maxWidth: 320 }} placeholder={t("info.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="select" style={{ maxWidth: 260 }} aria-label={t("admin.courses")} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">{t("info.allCourses")}</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{L(c.title)}</option>)}
        </select>
        <Button size="sm" disabled={!found.length} onClick={() => downloadXlsx("egy-stem-students.xlsx", [studentSheet({ list: found, courseTitle, t, locale, fmtDate })])}>
          <Download aria-hidden="true" />{t("info.download")}
        </Button>
      </div>
      <p className="small muted num">{t("info.count", { n: found.length, missing })}</p>
      {found.length === 0 ? <Empty icon={Users}>{t("err.notFound")}</Empty> : (
        <div className="table-wrap">
          <table className="table book">
            <thead>
              <tr>{["name", "email", "whatsapp", "governorate", "school", "gradeLevel", "parent", "courses"].map((k) => <th key={k} scope="col">{t(`info.${k}`)}</th>)}</tr>
            </thead>
            <tbody>
              {found.map((r) => (
                <tr key={r.uid}>
                  <th scope="row">
                    <span dir="auto">{r.nameAr || r.name}</span>
                    {r.nameEn && <div className="tiny muted" dir="ltr">{r.nameEn}</div>}
                    {!r.complete && <div><Pill tone="warn">{t("info.missing")}</Pill></div>}
                  </th>
                  <td dir="ltr">{r.email}</td>
                  <td>{link(r.whatsapp)}</td>
                  <td>{governorateName(r.governorate, locale)}</td>
                  <td dir="auto">{r.school}</td>
                  <td dir="auto">{r.gradeLevel}</td>
                  <td>{r.parentName && <><span dir="auto">{r.parentName}</span>{r.relation && ` (${t(`consent.${r.relation}`)})`}<div>{link(r.parentPhone)}</div></>}</td>
                  <td>{r.courseIds.map(courseTitle).join("، ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

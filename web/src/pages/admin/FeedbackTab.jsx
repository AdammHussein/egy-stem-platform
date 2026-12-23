import { collection } from "firebase/firestore";
import { Download, MessageSquare } from "lucide-react";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { toMillis } from "../../lib/data";
import { useLive } from "../../lib/useFirestore";
import { useNames } from "../../lib/useNames";
import { downloadXlsx } from "../../lib/xlsx";
import { Button, Empty, Skeleton } from "../../components/ui";

/** What students said about each course, newest first. Only admins see it. */
export default function FeedbackTab({ courses }) {
  const { t, L, locale, fmtDate } = useI18n();
  const all = useLive(collection(db, "feedback"), "a-feedback");
  const names = useNames((all.data || []).map((x) => x.uid));
  if (all.loading) return <Skeleton h={240} />;
  const list = [...(all.data || [])].sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
  if (!list.length) return <Empty icon={MessageSquare}>{t("feed.none")}</Empty>;
  const title = (id) => L(courses.find((c) => c.id === id)?.title) || id;
  const cells = (x) => [names[x.uid]?.name || x.uid.slice(0, 6), title(x.courseId), t(`feed.${x.mode}`), x.rating, x.text, fmtDate(x.updatedAt, { dateStyle: "medium" })];
  const head = ["info.name", "out.var.Course", "feed.mode", "feed.score", "feed.text", "out.when"].map((k) => t(k));
  return (
    <div className="stack">
      <dl className="report-parts">
        {courses.map((c) => ({ c, r: list.filter((x) => x.courseId === c.id).map((x) => x.rating) })).filter((x) => x.r.length).map(({ c, r }) => (
          <div key={c.id}><dt>{L(c.title)}</dt><dd className="num"><bdi>{(r.reduce((a, b) => a + b, 0) / r.length).toFixed(1)} / 5</bdi> <span className="small muted">({r.length})</span></dd></div>
        ))}
      </dl>
      <div><Button size="sm" variant="secondary" onClick={() => downloadXlsx("egy-stem-feedback.xlsx", [{ name: t("feed.tab"), rtl: locale === "ar", rows: [head, ...list.map(cells)] }])}><Download aria-hidden="true" />{t("info.download")}</Button></div>
      <div className="table-wrap">
        <table className="table sheet">
          <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{list.map((x) => { const v = cells(x); return <tr key={x.id}><th scope="row" dir="auto">{v[0]}</th><td className="wrap">{v[1]}</td><td>{v[2]}</td><td className="num">{v[3]} / 5</td><td className="wrap long" dir="auto">{v[4]}</td><td>{v[5]}</td></tr>; })}</tbody>
        </table>
      </div>
    </div>
  );
}

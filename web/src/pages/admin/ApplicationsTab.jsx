import { collection, deleteDoc, doc } from "firebase/firestore";
import { Download, UserPlus } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { toMillis, whatsappLink } from "../../lib/data";
import { useLive } from "../../lib/useFirestore";
import { downloadXlsx } from "../../lib/xlsx";
import { Button, Empty, Skeleton, useToast } from "../../components/ui";

const KEYS = ["name", "email", "whatsapp", "school", "grade", "about"];

/** Everyone who asked to join the team, newest first. */
export default function ApplicationsTab() {
  const { t, locale, fmtDate } = useI18n();
  const toast = useToast();
  const all = useLive(collection(db, "applications"), "a-applications");
  if (all.loading) return <Skeleton h={240} />;
  const list = [...(all.data || [])].sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
  if (!list.length) return <Empty icon={UserPlus}>{t("join.none")}</Empty>;
  const when = (x) => fmtDate(x.updatedAt, { dateStyle: "medium" });
  const sheet = () => ({ name: t("join.requests"), rtl: locale === "ar", rows: [[...KEYS.map((k) => t(`join.${k}`)), t("out.when")], ...list.map((x) => [...KEYS.map((k) => x[k]), when(x)])] });
  return (
    <div className="stack">
      <div><Button size="sm" variant="secondary" onClick={() => downloadXlsx("egy-stem-applications.xlsx", [sheet()])}><Download aria-hidden="true" />{t("info.download")}</Button></div>
      <div className="table-wrap">
        <table className="table sheet">
          <thead><tr>{KEYS.map((k) => <th key={k} scope="col">{t(`join.${k}`)}</th>)}<th scope="col">{t("out.when")}</th><th /></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <th scope="row" dir="auto">{x.name}</th>
                <td><a className="link" dir="ltr" href={`mailto:${x.email}`}>{x.email}</a></td>
                <td><a className="link num" dir="ltr" href={whatsappLink(x.whatsapp)} target="_blank" rel="noreferrer">{x.whatsapp}</a></td>
                <td className="wrap" dir="auto">{x.school}</td>
                <td dir="auto">{x.grade}</td>
                <td className="wrap long" dir="auto">{x.about}</td>
                <td>{when(x)}</td>
                <td><Button size="sm" variant="ghost" aria-label={`${t("teach.delete")}: ${x.name}`} onClick={() => window.confirm(`${t("teach.delete")}: ${x.name}?`) && deleteDoc(doc(db, "applications", x.id)).catch((err) => toast(errorMessage(err, t)))}>{t("teach.delete")}</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

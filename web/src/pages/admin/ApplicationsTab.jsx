import { Fragment, useState } from "react";
import { collection, deleteDoc, doc } from "firebase/firestore";
import { ChevronDown, Download, UserPlus } from "lucide-react";
import { db } from "../../firebase/config";
import { errorMessage } from "../../firebase/api";
import { useI18n } from "../../i18n/I18nProvider";
import { toMillis, whatsappLink } from "../../lib/data";
import { useLive } from "../../lib/useFirestore";
import { downloadXlsx } from "../../lib/xlsx";
import { Button, Empty, Skeleton, Tabs, useToast } from "../../components/ui";
import Answers from "../../components/Answers";
import { answerText } from "../../lib/answerText";
import { COMMITTEES, questionsOf } from "../../../../shared/logic/team.js";

/** Everyone who asked to join the team, each committee on its own, newest first. */
export default function ApplicationsTab() {
  const { t, L, locale, fmtDate } = useI18n();
  const toast = useToast();
  const all = useLive(collection(db, "applications"), "a-applications");
  const [picked, setPicked] = useState("");
  const [open, setOpen] = useState(null);
  if (all.loading) return <Skeleton h={240} />;
  const list = [...(all.data || [])].sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
  if (!list.length) return <Empty icon={UserPlus}>{t("join.none")}</Empty>;

  const say = answerText(t);
  const when = (x) => fmtDate(x.updatedAt, { dateStyle: "medium" });
  // Applications from before the committees have none until their owner completes them.
  const groups = [...COMMITTEES.map((c) => ({ id: c.id, name: L(c.name) })), { id: "none", name: t("join.noCommittee") }]
    .map((g) => ({ ...g, list: list.filter((x) => (x.committee || "none") === g.id) }))
    .filter((g) => g.id !== "none" || g.list.length);
  const group = groups.find((g) => g.id === picked) || groups.find((g) => g.list.length);
  const sheet = (g) => {
    const questions = questionsOf(g.id);
    return {
      name: g.name, rtl: locale === "ar",
      rows: [
        [...["name", "email", "whatsapp", "school", "grade", "enrolled", "levels"].map((k) => t(`join.${k}`)), ...questions.map((q) => L(q.label)), ...(g.id === "none" ? [t("join.about")] : []), t("out.when")],
        ...g.list.map((x) => [x.name, x.email, x.whatsapp, x.school, say.grade(x), say.word(x.enrolled), say.levels(x), ...questions.map((q) => say.word(x.answers?.[q.key])), ...(g.id === "none" ? [x.about || ""] : []), when(x)]),
      ],
    };
  };

  return (
    <div className="stack">
      <Tabs label={t("join.committee")} value={group.id} onChange={setPicked} tabs={groups.map((g) => ({ id: g.id, label: g.name, count: g.list.length }))} />
      <div className="row">
        <Button size="sm" variant="secondary" disabled={!group.list.length} onClick={() => downloadXlsx(`egy-stem-${group.id}.xlsx`, [sheet(group)])}><Download aria-hidden="true" />{t("join.excelOne")}</Button>
        <Button size="sm" variant="ghost" onClick={() => downloadXlsx("egy-stem-applications.xlsx", groups.map(sheet))}><Download aria-hidden="true" />{t("join.excelAll")}</Button>
      </div>
      {!group.list.length ? <Empty icon={UserPlus}>{t("join.noneHere")}</Empty> : (
        <div className="table-wrap">
          <table className="table sheet">
            <thead><tr>{["name", "whatsapp", "email", "school", "grade", "enrolled"].map((k) => <th key={k} scope="col">{t(`join.${k}`)}</th>)}<th scope="col">{t("out.when")}</th><th /></tr></thead>
            <tbody>
              {group.list.map((x) => (
                <Fragment key={x.id}>
                  <tr>
                    <th scope="row"><button type="button" className="sheet-name" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}><span dir="auto">{x.name}</span><ChevronDown aria-hidden="true" /></button></th>
                    <td><a className="link num" dir="ltr" href={whatsappLink(x.whatsapp)} target="_blank" rel="noreferrer">{x.whatsapp}</a></td>
                    <td><a className="link" dir="ltr" href={`mailto:${x.email}`}>{x.email}</a></td>
                    <td className="wrap" dir="auto">{x.school}</td>
                    <td>{say.grade(x)}</td>
                    <td>{[say.word(x.enrolled), say.levels(x)].filter(Boolean).join(t("common.comma"))}</td>
                    <td>{when(x)}</td>
                    <td><Button size="sm" variant="ghost" aria-label={`${t("teach.delete")}: ${x.name}`} onClick={() => window.confirm(`${t("teach.delete")}: ${x.name}?`) && deleteDoc(doc(db, "applications", x.id)).catch((err) => toast(errorMessage(err, t)))}>{t("teach.delete")}</Button></td>
                  </tr>
                  {open === x.id && <tr><td colSpan={8}><Answers x={x} details={false} /></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

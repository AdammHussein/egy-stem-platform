import { useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { RefreshCw } from "lucide-react";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { ago } from "../../lib/comments";
import { toMillis } from "../../lib/data";
import { useNames } from "../../lib/useNames";
import { useMentors } from "../teach/MentorPicker";
import { mentorLoads } from "../../../../shared/logic/mentor.js";
import { Button, Notice, Pill, Skeleton } from "../../components/ui";

const SHOWN = 5;
const SLOW = 3 * 86_400_000; // a student waiting longer than this is marked
const rows = (q) => getDocs(q).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));

async function read(courseIds) {
  const each = (name, ...more) => Promise.all(courseIds.map((id) => rows(query(collection(db, name), where("courseId", "==", id), ...more)))).then((x) => x.flat());
  const [mentoring, submissions, drafts] = await Promise.all([rows(collection(db, "mentoring")), each("submissions", where("status", "==", "submitted")), each("grades", where("published", "==", false))]);
  return mentorLoads({
    mentoring, courseIds, submissions: submissions.map((s) => ({ uid: s.uid, taskId: s.taskId, courseId: s.courseId, submittedAt: toMillis(s.submittedAt) })),
    drafts: drafts.map((g) => ({ uid: g.uid, taskId: g.taskId, updatedAt: toMillis(g.updatedAt) })),
  });
}

function List({ data, tasks, now }) {
  const { t, locale } = useI18n();
  const mentors = useMentors();
  const names = useNames(data.flatMap((r) => r.waiting.slice(0, SHOWN).map((s) => s.uid)));
  if (!data.length) return <p className="small muted">{t("mentor.noneYet")}</p>;
  return (
    <ul className="mentor-tasks">
      {data.map((r) => {
        const oldest = r.waiting[0]?.submittedAt;
        return (
          <li key={r.mentor || "none"}>
            <details>
              <summary className="row-between">
                <span className="stack" style={{ gap: 2 }}><strong><bdi>{r.mentor ? mentors.find((m) => m.uid === r.mentor)?.name || t("load.gone") : t("load.nobody")}</bdi></strong>{r.mentor && <span className="tiny muted">{t("load.students", { n: r.students })}</span>}</span>
                {oldest ? <span className="row"><Pill tone={now - oldest > SLOW ? "bad" : "warn"} icon={false}>{t("mentor.ai.toGrade", { n: r.waiting.length })}</Pill><span className="small">{t("load.since", { when: ago(oldest, now, locale) })}</span></span> : <Pill tone="ok" icon={false}>{t("load.clear")}</Pill>}
              </summary>
              {r.waiting.length > 0 && (
                <ul className="list load-items">
                  {r.waiting.slice(0, SHOWN).map((s) => (
                    <li key={`${s.taskId}-${s.uid}`} className="row-between"><span className="stack" style={{ gap: 2 }}><span><Link className="link" to={`/student/${s.uid}`}><bdi>{names[s.uid]?.name || "…"}</bdi></Link> · <bdi>{tasks[s.taskId] || ""}</bdi></span><span className="tiny muted">{ago(s.submittedAt, now, locale)}</span></span><Link className="btn secondary sm" to={`/teach/${s.courseId}?tab=grading&task=${s.taskId}&student=${s.uid}`}>{t("files.open")}</Link></li>
                  ))}
                  {r.waiting.length > SHOWN && <li className="small muted">{t("mentor.ai.more", { n: r.waiting.length - SHOWN })}</li>}
                </ul>
              )}
            </details>
          </li>
        );
      })}
    </ul>
  );
}

/** What waits on each mentor, and since when. Read only when opened, because it goes through every waiting submission. */
export default function MentorLoads({ courseIds, tasks, now }) {
  const { t } = useI18n();
  const [data, setData] = useState(null); // null | "busy" | "error" | rows
  const load = () => {
    setData("busy");
    read(courseIds).then(setData, () => setData("error"));
  };
  return (
    <details className="panel mentee mentor-loads" onToggle={(e) => e.target === e.currentTarget && e.currentTarget.open && !Array.isArray(data) && load()}>
      <summary><span className="stack" style={{ gap: 2 }}><strong>{t("load.title")}</strong><span className="small muted">{t("load.hint")}</span></span></summary>
      <div className="stack" style={{ paddingBlockStart: 16, gap: 12 }}>
        {data === "error" ? <Notice tone="bad">{t("err.generic")}</Notice> : Array.isArray(data) ? <><List data={data} tasks={tasks} now={now} /><div><Button size="sm" variant="ghost" onClick={load}><RefreshCw aria-hidden="true" />{t("load.refresh")}</Button></div></> : <Skeleton h={120} />}
      </div>
    </details>
  );
}

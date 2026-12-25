import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { collection, getCountFromServer, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { ClipboardCheck, ClipboardList, ListChecks, MessageSquare, NotebookPen, Radio, Search, ShieldCheck, UploadCloud, UserPlus } from "lucide-react";
import { db } from "../../firebase/config";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { ago } from "../../lib/comments";
import { toMillis } from "../../lib/data";
import { liveState } from "../../lib/live";
import { findStudents } from "../../lib/studentFile";
import { useLive } from "../../lib/useFirestore";
import { useNames } from "../../lib/useNames";
import { useNow } from "../../lib/useNow";
import MentorLoads from "./MentorLoads";
import { quizState } from "../../../../shared/logic/quizImport.js";
import { Button, Empty, PageSkeleton, Skeleton } from "../../components/ui";

const KINDS = { request: UserPlus, task: ClipboardList, quiz: ListChecks, comment: MessageSquare, note: NotebookPen };
const EACH = 8; // the newest of each kind in each course, so opening this page stays cheap however many students there are

/** Several live queries as one: { key: rows }. specs: [[key, query]] */
function useMany(specs, key) {
  const [state, setState] = useState({ key: "", rows: {} });
  useEffect(() => {
    const stops = specs.map(([k, q]) => onSnapshot(q, (s) => {
      const list = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      setState((x) => ({ key, rows: { ...(x.key === key ? x.rows : {}), [k]: list } }));
    }, () => setState((x) => ({ key, rows: { ...(x.key === key ? x.rows : {}), [k]: [] } }))));
    return () => stops.forEach((stop) => stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const rows = state.key === key ? state.rows : {};
  return { rows, loading: specs.some(([k]) => !(k in rows)) };
}

const count = (name, ...filters) => getCountFromServer(query(collection(db, name), ...filters)).then((s) => s.data().count, () => 0);

/** Counted by the database: a read or two each, not one per student. */
function useCounts(ids, stamp) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!ids) return undefined;
    let live = true;
    Promise.all(ids.split(",").map(async (id) => {
      const here = where("courseId", "==", id);
      const [waiting, toPublish] = await Promise.all([count("submissions", here, where("status", "==", "submitted")), count("grades", here, where("published", "==", false))]);
      return [id, { toGrade: Math.max(0, waiting - toPublish), toPublish }];
    })).then((all) => live && setCounts(Object.fromEntries(all)));
    return () => { live = false; };
  }, [ids, stamp]);
  return counts;
}

function FindStudent() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);
  const search = async (e) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    setFound(await findStudents(q).catch(() => []));
    setBusy(false);
  };
  return (
    <section className="panel stack" style={{ gap: 12 }} aria-labelledby="find-h">
      <h2 id="find-h">{t("board.find")}</h2>
      <form className="row" style={{ flexWrap: "nowrap" }} onSubmit={search}>
        <label className="sr-only" htmlFor="find-q">{t("board.findHint")}</label>
        <input id="find-q" className="input grow" dir="ltr" value={q} placeholder={t("board.findHint")} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" loading={busy} aria-label={t("board.find")}>{!busy && <Search aria-hidden="true" />}</Button>
      </form>
      {found && (found.length === 0 ? <p className="small muted">{t("board.notFound")}</p> : (
        <ul className="list" style={{ marginInline: -20 }}>{found.map((s) => <li key={s.uid}><Link className="link" to={`/student/${s.uid}`}><bdi>{s.name}</bdi></Link>{s.code && <span className="tiny muted num"> {s.code}</span>}</li>)}</ul>
      ))}
    </section>
  );
}

/** Admins and instructors: what waits for them now, and what students just did. */
export default function Dashboard() {
  const { t, L, locale, fmtDate } = useI18n();
  const { user, isAdmin, can } = useAuth();
  const navigate = useNavigate();
  const now = useNow(60_000);
  const [kind, setKind] = useState("");
  const courses = useLive(isAdmin ? collection(db, "courses") : query(collection(db, "courses"), where("instructorIds", "array-contains", user.uid)), isAdmin ? "a-courses" : `t-courses-${user.uid}`);
  const list = useMemo(() => [...(courses.data || [])].sort((a, b) => (a.order || 0) - (b.order || 0)), [courses.data]);
  const ids = list.map((c) => c.id).join(",");
  const specs = useMemo(() => [
    ...(isAdmin ? [["requests", query(collection(db, "enrollmentRequests"), orderBy("createdAt", "desc"), limit(20))], ["consents", query(collection(db, "consents"), where("status", "==", "pending"))]] : []),
    ...(ids ? ids.split(",") : []).flatMap((id) => {
      const here = where("courseId", "==", id);
      return [
        [`task:${id}`, query(collection(db, "submissions"), here, orderBy("submittedAt", "desc"), limit(EACH))], [`quiz:${id}`, query(collection(db, "quizAttempts"), here, orderBy("startedAt", "desc"), limit(EACH))],
        [`comment:${id}`, query(collection(db, "comments"), here, orderBy("createdAt", "desc"), limit(EACH))], [`note:${id}`, query(collection(db, "followUps"), here, orderBy("createdAt", "desc"), limit(EACH))], [`tasks:${id}`, query(collection(db, "tasks"), here, orderBy("dueAt"))],
        [`quizzes:${id}`, query(collection(db, "quizzes"), here)], [`sessions:${id}`, query(collection(db, "sessions"), here, orderBy("order"))],
      ];
    }),
  ], [ids, isAdmin]);
  const { rows, loading } = useMany(specs, `${isAdmin}-${ids}`);
  const of = (name) => list.flatMap((c) => rows[`${name}:${c.id}`] || []);
  const [submissions, attempts, comments, notes, tasks, quizzes, sessions] = ["task", "quiz", "comment", "note", "tasks", "quizzes", "sessions"].map(of);
  const counts = useCounts(can("grades") ? ids : "", submissions[0]?.id);
  const title = (id) => L(list.find((c) => c.id === id)?.title) || id;
  const taskOf = Object.fromEntries(tasks.map((x) => [x.id, x.title]));
  const quizOf = Object.fromEntries(quizzes.map((x) => [x.id, x.title]));

  const feed = [
    ...(rows.requests || []).map((r) => ({ kind: "request", id: r.id, uid: r.uid, at: toMillis(r.createdAt), text: t("board.did.request", { what: title(r.courseId) }), to: "/admin/students" })),
    ...submissions.filter((s) => taskOf[s.taskId]).map((s) => ({ kind: "task", id: s.id, uid: s.uid, at: toMillis(s.submittedAt), text: t("board.did.task", { what: taskOf[s.taskId] }), waits: s.status === "submitted", to: `/teach/${s.courseId}?tab=grading&task=${s.taskId}&student=${s.uid}` })),
    ...attempts.filter((a) => quizOf[a.quizId]).map((a) => ({ kind: "quiz", id: a.id, uid: a.uid, at: toMillis(a.submittedAt) || toMillis(a.startedAt), text: t(a.submittedAt ? "board.did.quiz" : "board.did.quizStart", { what: quizOf[a.quizId] }), to: `/teach/${a.courseId}?tab=quizzes` })),
    ...comments.filter((c) => !c.staff).map((c) => ({ kind: "comment", id: c.id, uid: c.uid, at: toMillis(c.createdAt), text: t("board.did.comment", { what: c.text.slice(0, 80) }), to: `/watch/${c.sessionId}` })),
    ...notes.map((n) => ({ kind: "note", id: n.id, uid: n.uid, at: toMillis(n.createdAt), text: t("board.did.note", { who: n.name, kind: t(`follow.${n.kind}`), what: n.text.slice(0, 80) }), to: `/student/${n.uid}` })),
  ].sort((a, b) => b.at - a.at).slice(0, 40);
  const names = useNames(feed.map((x) => x.uid));

  if (courses.loading) return <PageSkeleton />;
  const live = sessions.find((s) => liveState(s, now) === "open");
  const next = sessions.filter((s) => liveState(s, now) === "upcoming").sort((a, b) => toMillis(a.liveAt) - toMillis(b.liveAt))[0];
  const openQuizzes = quizzes.filter((q) => q.published && quizState({ openAt: toMillis(q.openAt), dueAt: toMillis(q.dueAt) }, now) === "open");
  const sum = (k) => Object.values(counts).reduce((n, c) => n + c[k], 0);
  const busiest = (k) => list.map((c) => c.id).sort((a, b) => (counts[b]?.[k] || 0) - (counts[a]?.[k] || 0))[0];
  const tiles = [
    ...(isAdmin ? [["requests", rows.requests?.length === 20 ? "20+" : rows.requests?.length || 0, UserPlus, "/admin/students"], ["consents", rows.consents?.length || 0, ShieldCheck, "/admin/students"]] : []),
    ...(can("grades") && ids ? [["toGrade", sum("toGrade"), ClipboardCheck, `/teach/${busiest("toGrade")}?tab=grading`], ["toPublish", sum("toPublish"), UploadCloud, `/teach/${busiest("toPublish")}?tab=grading`]] : []),
    ...(ids ? [["quizzes", openQuizzes.length, ListChecks, `/teach/${openQuizzes[0]?.courseId || list[0].id}?tab=quizzes`]] : []),
  ];
  const shown = feed.filter((x) => !kind || x.kind === kind);
  const kinds = Object.keys(KINDS).filter((k) => k !== "request" || isAdmin);

  return (
    <div className="container wide page">
      <div className="page-head"><h1>{t("board.title")}</h1></div>
      {live && (
        <section className="now-card is-live" style={{ marginBlockEnd: 20 }}>
          <span className="live-dot" aria-hidden="true" />
          <div className="grow"><strong>{t(toMillis(live.liveAt) > now ? "now.soon" : "live.now")}</strong><h2><bdi>{live.title}</bdi></h2><p className="small">{title(live.courseId)} · {fmtDate(live.liveAt, { timeStyle: "short" })}</p></div>
          <Link className="btn signal" to={`/watch/${live.id}`}><Radio aria-hidden="true" />{t("board.openLive")}</Link>
        </section>
      )}
      {loading ? <Skeleton h={110} /> : (
        <ul className="board-tiles">
          {tiles.map(([k, n, Icon, to]) => (
            <li key={k}><Link to={to} className={`board-tile ${n ? "waits" : ""}`}><Icon aria-hidden="true" /><strong className="num">{n}</strong><span>{t(`board.${k}`)}</span></Link></li>
          ))}
        </ul>
      )}
      {ids && can("grades") && !loading && <MentorLoads key={ids} courseIds={ids.split(",")} tasks={taskOf} now={now} />}
      <div className="dash-grid">
        <section className="stack" aria-labelledby="feed-h" style={{ gap: 12 }}>
          <h2 id="feed-h">{t("board.latest")}</h2>
          <div className="days" role="group" aria-label={t("board.latest")}>
            {["", ...kinds].map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(`board.kind.${k || "all"}`)}</button>)}
          </div>
          {loading ? <Skeleton h={260} /> : shown.length === 0 ? <Empty icon={ClipboardList}>{t("board.quiet")}</Empty> : (
            <ul className="panel flush list feed">
              {shown.map((x) => {
                const Icon = KINDS[x.kind];
                return (
                  <li key={`${x.kind}-${x.id}`}>
                    <span className={`feed-icon ${x.kind}`}><Icon aria-hidden="true" /></span>
                    <div className="grow stack" style={{ gap: 2 }}>
                      <span><Link className="link" to={`/student/${x.uid}`}><bdi>{names[x.uid]?.name || "…"}</bdi></Link> {x.text}</span>
                      <span className="tiny muted">{ago(x.at, now, locale)}</span>
                    </div>
                    <Button size="sm" variant={x.waits ? "primary" : "secondary"} onClick={() => navigate(x.to)}>{t(x.waits ? "mentor.correct" : "files.open")}</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <aside className="stack">
          <FindStudent />
          {!live && next && <section className="panel stack" style={{ gap: 4 }}><span className="small muted">{t("now.next")}</span><h3><bdi>{next.title}</bdi></h3><p className="small">{title(next.courseId)}</p><p className="small">{fmtDate(next.liveAt, { dateStyle: "full", timeStyle: "short" })}</p></section>}
          {list.length > 0 && (
            <section className="panel stack" style={{ gap: 12 }}>
              <h2>{t("dash.myCourses")}</h2>
              <ul className="list" style={{ marginInline: -20 }}>
                {list.map((c) => (
                  <li key={c.id} className="row-between"><Link className="link" to={`/teach/${c.id}`}>{L(c.title)}</Link>{counts[c.id]?.toGrade > 0 && <span className="small num">{t("teach.nToGrade", { n: counts[c.id].toGrade })}</span>}</li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

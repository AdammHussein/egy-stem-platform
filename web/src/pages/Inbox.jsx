import { useEffect, useState } from "react";
import { collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { Link } from "react-router-dom";
import { Bell, ClipboardList, FileText, ListChecks, Mail, PlayCircle, Radio } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { isEnrollmentActive, toMillis } from "../lib/data";
import { markNewsSeen, newsDetails, newsLink, newsOf } from "../lib/news";
import { Button, Empty, PageSkeleton, Pill } from "../components/ui";

const NEWS_ICONS = { live: Radio, session: PlayCircle, video: PlayCircle, file: FileText, quiz: ListChecks, task: ClipboardList };

/** What was added to the student's courses lately. Opening this page clears the bell's dot. */
function useNews(uid, on) {
  const enr = useLive(on ? query(collection(db, "enrollments"), where("uid", "==", uid)) : null, on ? `enr-${uid}` : null);
  const ids = (enr.data || []).filter((e) => isEnrollmentActive(e)).map((e) => e.courseId).sort().join(",");
  const [news, setNews] = useState([]);
  useEffect(() => {
    if (!ids) return undefined;
    let live = true;
    Promise.all(ids.split(",").map((id) => getDocs(newsOf(id, 20)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })), () => []))).then((all) => {
      if (!live) return;
      setNews(all.flat());
      markNewsSeen(uid);
    });
    return () => { live = false; };
  }, [ids, uid]);
  return news;
}

/** Asks the browser, once, to show news while the site is in a background tab. */
function AllowAlerts() {
  const { t } = useI18n();
  const [state, setState] = useState(() => (typeof Notification === "undefined" ? "none" : Notification.permission));
  if (state !== "default") return null;
  return <Button size="sm" variant="secondary" onClick={() => Notification.requestPermission().then(setState, () => setState("none"))}><Bell aria-hidden="true" />{t("news.allow")}</Button>;
}

/** Notifications (grades, badges, nudges) + direct messages + global announcements, newest first. */
function Inbox() {
  const { t, L, fmtDate } = useI18n();
  const { user, role } = useAuth();
  const news = useNews(user.uid, role === "student");
  const notes = useLive(query(collection(db, "notifications"), where("uid", "==", user.uid), orderBy("createdAt", "desc"), limit(40)), `notes-${user.uid}`);
  const msgs = useLive(query(collection(db, "messages"), where("toUid", "==", user.uid), orderBy("createdAt", "desc"), limit(40)), `msgs-${user.uid}`);
  const global = useLive(query(collection(db, "announcements"), where("courseId", "==", null), orderBy("createdAt", "desc"), limit(10)), "ann-global");

  if (notes.loading || msgs.loading) return <PageSkeleton />;

  const items = [
    ...(notes.data || []).map((n) => ({ ...n, kind: "note", title: L(n.title), body: L(n.body) })),
    ...(msgs.data || []).map((m) => ({ ...m, kind: "msg", title: t("inbox.from"), body: m.body })),
    ...news.map((n) => ({ ...n, newsKind: n.kind, kind: "news", readAt: true, title: `${t(`news.${n.kind}`)}: ${n.title}`, body: newsDetails(n, { t, fmtDate }), link: newsLink(n) })),
    ...(global.data || []).map((a) => ({ ...a, kind: "ann", readAt: true })),
  ].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

  const markRead = (item) => {
    if (item.readAt || item.kind !== "msg" && item.kind !== "note") return;
    updateDoc(doc(db, item.kind === "msg" ? "messages" : "notifications", item.id), { readAt: serverTimestamp() }).catch(() => {});
  };

  return (
    <div className="container page" style={{ maxWidth: 820 }}>
      <div className="page-head"><h1>{t("inbox.title")}</h1>{role === "student" && <AllowAlerts />}</div>
      {items.length === 0 ? (
        <Empty icon={Bell}>{t("inbox.empty")}</Empty>
      ) : (
        <ul className="panel flush list">
          {items.map((it) => {
            const NewsIcon = NEWS_ICONS[it.newsKind];
            return (
            <li key={`${it.kind}-${it.id}`} onMouseEnter={() => markRead(it)} onFocus={() => markRead(it)} tabIndex={0}>
              <div className="row-between">
                <strong className="row" style={{ gap: 8 }}>
                  {NewsIcon ? <NewsIcon aria-hidden="true" width={18} /> : it.kind === "msg" ? <Mail aria-hidden="true" width={18} /> : <Bell aria-hidden="true" width={18} />}
                  {it.title}
                </strong>
                {!it.readAt && <Pill tone="info">•</Pill>}
              </div>
              {it.body && <p dir="auto" className="small" style={{ whiteSpace: "pre-wrap", marginBlockStart: 4 }}>{it.body}</p>}
              {it.type === "reply" && it.sessionId && <p><Link className="link small" to={`/watch/${it.sessionId}`}>{t("comments.openLecture")}</Link></p>}
              {it.type === "certificate" && <p><Link className="link small" to={`/courses/${it.courseId}`}>{t("cert.open")}</Link></p>}
              {it.link && <p><Link className="link small" to={it.link}>{t("files.open")}</Link></p>}
              <span className="tiny muted">{fmtDate(it.createdAt)}</span>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default Inbox;

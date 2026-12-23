import { collection, doc, limit, orderBy, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { Link } from "react-router-dom";
import { Bell, Mail } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { toMillis } from "../lib/data";
import { Empty, PageSkeleton, Pill } from "../components/ui";

/** Notifications (grades, badges, nudges) + direct messages + global announcements, newest first. */
function Inbox() {
  const { t, L, fmtDate } = useI18n();
  const { user } = useAuth();
  const notes = useLive(query(collection(db, "notifications"), where("uid", "==", user.uid), orderBy("createdAt", "desc"), limit(40)), `notes-${user.uid}`);
  const msgs = useLive(query(collection(db, "messages"), where("toUid", "==", user.uid), orderBy("createdAt", "desc"), limit(40)), `msgs-${user.uid}`);
  const global = useLive(query(collection(db, "announcements"), where("courseId", "==", null), orderBy("createdAt", "desc"), limit(10)), "ann-global");

  if (notes.loading || msgs.loading) return <PageSkeleton />;

  const items = [
    ...(notes.data || []).map((n) => ({ ...n, kind: "note", title: L(n.title), body: L(n.body) })),
    ...(msgs.data || []).map((m) => ({ ...m, kind: "msg", title: t("inbox.from"), body: m.body })),
    ...(global.data || []).map((a) => ({ ...a, kind: "ann", readAt: true })),
  ].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));

  const markRead = (item) => {
    if (item.readAt || item.kind === "ann") return;
    updateDoc(doc(db, item.kind === "msg" ? "messages" : "notifications", item.id), { readAt: serverTimestamp() }).catch(() => {});
  };

  return (
    <div className="container page" style={{ maxWidth: 820 }}>
      <div className="page-head"><h1>{t("inbox.title")}</h1></div>
      {items.length === 0 ? (
        <Empty icon={Bell}>{t("inbox.empty")}</Empty>
      ) : (
        <ul className="panel flush list">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`} onMouseEnter={() => markRead(it)} onFocus={() => markRead(it)} tabIndex={0}>
              <div className="row-between">
                <strong className="row" style={{ gap: 8 }}>
                  {it.kind === "msg" ? <Mail aria-hidden="true" width={18} /> : <Bell aria-hidden="true" width={18} />}
                  {it.title}
                </strong>
                {!it.readAt && <Pill tone="info">•</Pill>}
              </div>
              {it.body && <p dir="auto" className="small" style={{ whiteSpace: "pre-wrap", marginBlockStart: 4 }}>{it.body}</p>}
              {it.type === "reply" && it.sessionId && <p><Link className="link small" to={`/watch/${it.sessionId}`}>{t("comments.openLecture")}</Link></p>}
              <span className="tiny muted">{fmtDate(it.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default Inbox;

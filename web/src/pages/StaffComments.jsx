import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { BellRing, MessagesSquare } from "lucide-react";
import { db } from "../firebase/config";
import { markCommentsSeen } from "../firebase/api";
import { useI18n } from "../i18n/I18nProvider";
import { ago, useStaffComments } from "../lib/comments";
import { toMillis } from "../lib/data";
import { useNames } from "../lib/useNames";
import { useNow } from "../lib/useNow";
import { Button, Empty, PageSkeleton, Pill } from "../components/ui";

/** Every new comment on my lectures, in one list. Opening it clears the dot on the menu. */
export default function StaffComments() {
  const { t, locale } = useI18n();
  const now = useNow(30_000);
  const { list, loading, since } = useStaffComments(100);
  const names = useNames(list.filter((c) => !c.staff).map((c) => c.uid));
  const [titles, setTitles] = useState({});
  const [shown, setShown] = useState(null); // where "new" began when the page opened
  const [allow, setAllow] = useState(() => ("Notification" in window ? Notification.permission : "denied"));
  const newest = list[0]?.id;

  useEffect(() => {
    if (loading) return;
    setShown((x) => x ?? since);
    markCommentsSeen().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, newest]);

  const need = [...new Set(list.map((c) => c.sessionId))].filter((id) => !(id in titles)).join(",");
  useEffect(() => {
    if (!need) return;
    Promise.all(need.split(",").map((id) => getDoc(doc(db, "sessions", id)).then((d) => [id, d.data()?.title || ""], () => [id, ""]))).then((x) => setTitles((old) => ({ ...old, ...Object.fromEntries(x) })));
  }, [need]);

  if (loading) return <PageSkeleton />;
  return (
    <div className="container page" style={{ maxWidth: 820 }}>
      <div className="page-head">
        <h1>{t("comments.all")}</h1>
        {allow === "default" && <Button size="sm" variant="secondary" onClick={() => Notification.requestPermission().then(setAllow)}><BellRing aria-hidden="true" />{t("comments.notify")}</Button>}
      </div>
      {list.length === 0 ? <Empty icon={MessagesSquare}>{t("comments.none")}</Empty> : (
        <ul className="panel flush list">
          {list.map((c) => (
            <li key={c.id}>
              <div className="row-between">
                <span className="row" style={{ gap: 8 }}>
                  <strong dir="auto">{names[c.uid]?.name || c.name}</strong>
                  {c.staff && <Pill tone="info" icon={false}>{t("comments.team")}</Pill>}
                  {!c.staff && toMillis(c.createdAt) > (shown ?? Infinity) && <Pill tone="warn" icon={false}>{t("comments.new")}</Pill>}
                </span>
                <time className="tiny muted">{ago(toMillis(c.createdAt), now, locale)}</time>
              </div>
              <p dir="auto" style={{ whiteSpace: "pre-wrap", marginBlock: 4 }}>{c.text}</p>
              <Link className="link small" to={`/watch/${c.sessionId}`}>{titles[c.sessionId] || t("comments.openLecture")}{c.live && ` · ${t("comments.live")}`}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

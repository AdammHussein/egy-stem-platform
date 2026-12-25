import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { collection, doc, query, where } from "firebase/firestore";
import { Bell } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { isEnrollmentActive, toMillis } from "../lib/data";
import { newsDetails, newsLink, useNewsListener } from "../lib/news";
import { useToast } from "./ui";

/** A student's bell: a dot for anything not seen yet, and a line on the page the moment something new comes in. */
export default function NewsAlerts({ unread }) {
  const { t, fmtDate } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [latest, setLatest] = useState(0);
  const enr = useLive(query(collection(db, "enrollments"), where("uid", "==", user.uid)), `enr-${user.uid}`);
  const seen = useLive(doc(db, "newsSeen", user.uid), `news-seen-${user.uid}`);
  const courseIds = (enr.data || []).filter((e) => isEnrollmentActive(e)).map((e) => e.courseId).sort();
  useNewsListener(courseIds, {
    onLatest: setLatest,
    onNew: (n) => {
      const line = [`${t(`news.${n.kind}`)}: ${n.title}`, newsDetails(n, { t, fmtDate })].filter(Boolean).join(" · ");
      toast(line);
      try {
        if (document.hidden && window.Notification?.permission === "granted") {
          const note = new Notification(`EGY STEM: ${t(`news.${n.kind}`)}`, { body: line, tag: n.id });
          note.onclick = () => { window.focus(); navigate(newsLink(n)); };
        }
      } catch {
        /* Android shows these only from an installed app */
      }
    },
  });
  const fresh = !seen.loading && latest > (toMillis(seen.data?.at) || 0);
  return (
    <Link to="/inbox" className="icon-btn" aria-label={fresh || unread ? `${t("nav.inbox")}: ${t("news.new")}` : t("nav.inbox")}>
      <Bell aria-hidden="true" />
      {(fresh || unread) && <span className="dot" />}
    </Link>
  );
}

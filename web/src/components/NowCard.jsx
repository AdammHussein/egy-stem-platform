import { Link } from "react-router-dom";
import { collection, orderBy, query, where } from "firebase/firestore";
import { CalendarClock, ListChecks, Radio } from "lucide-react";
import { db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { toMillis } from "../lib/data";
import { isYoutubeVideo, liveState } from "../lib/live";
import { openInPlayer } from "../lib/desktop";
import { useNow } from "../lib/useNow";
import { quizState } from "../../../shared/logic/quizImport.js";

/** First thing on a student's page: the live class if one is on, otherwise the next one, and quizzes still open. */
export default function NowCard({ courseId, courseTitle, uid }) {
  const { t, fmtDate } = useI18n();
  const now = useNow(30_000);
  const sessions = useLive(query(collection(db, "sessions"), where("courseId", "==", courseId), orderBy("order")), `sessions-${courseId}`).data || [];
  const quizzes = useLive(query(collection(db, "quizzes"), where("courseId", "==", courseId), where("published", "==", true)), `quizzes-${courseId}`).data || [];
  const tries = useLive(query(collection(db, "quizAttempts"), where("uid", "==", uid), where("courseId", "==", courseId)), `tries-${uid}-${courseId}`);
  const at = (s) => toMillis(s.liveAt);
  const live = sessions.find((s) => liveState(s, now) === "open");
  const next = sessions.filter((s) => liveState(s, now) === "upcoming").sort((a, b) => at(a) - at(b))[0];
  const taken = new Set((tries.data || []).filter((a) => a.submittedAt).map((a) => a.quizId));
  const open = tries.loading ? [] : quizzes.filter((q) => !taken.has(q.id) && quizState({ openAt: toMillis(q.openAt), dueAt: toMillis(q.dueAt) }, now) === "open");
  if (!live && !next && !open.length) return null;
  return (
    <div className="now-cards">
      {live && (
        <section className="now-card is-live" aria-label={t("live.now")}>
          <span className="live-dot" aria-hidden="true" />
          <div className="grow"><strong>{at(live) > now ? t("now.soon") : t("live.now")}</strong><h2><bdi>{live.title}</bdi></h2><p className="small">{courseTitle} · {fmtDate(live.liveAt, { timeStyle: "short" })}</p></div>
          <Link className="btn signal" to={`/watch/${live.id}`} onClick={() => isYoutubeVideo(live.videoId) && openInPlayer(live.id)}><Radio aria-hidden="true" />{t("live.join")}</Link>
        </section>
      )}
      {!live && next && (
        <section className="now-card panel">
          <CalendarClock aria-hidden="true" />
          <div className="grow"><span className="small muted">{t("now.next")}</span><h2><bdi>{next.title}</bdi></h2><p className="small">{fmtDate(next.liveAt, { dateStyle: "full", timeStyle: "short" })} · {courseTitle}</p></div>
        </section>
      )}
      {open.map((q) => (
        <section key={q.id} className="now-card panel">
          <ListChecks aria-hidden="true" />
          <div className="grow"><span className="small muted">{t("now.quiz")}</span><h2><bdi>{q.title}</bdi></h2><p className="small num">{[t("quiz.count", { n: q.count }), q.durationMin && t("common.minutes", { n: q.durationMin }), q.dueAt && t("quiz.until", { date: fmtDate(q.dueAt) })].filter(Boolean).join(" · ")}</p></div>
          <Link className="btn primary sm" to={`/quiz/${q.id}`}>{t("now.startQuiz")}</Link>
        </section>
      ))}
    </div>
  );
}

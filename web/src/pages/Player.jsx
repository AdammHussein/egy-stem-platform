import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { doc } from "firebase/firestore";
import { MessagesSquare, MonitorPlay, X } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { SITE_URL } from "../lib/data";
import { Empty, PageSkeleton } from "../components/ui";
import Comments from "../components/Comments";
import SessionPlayer from "../components/SessionPlayer";
import { useCourseData } from "../lib/course";
import { LoginForm } from "./Login";
import "../styles/player.css";

function PlayerSession({ sessionId }) {
  const { t } = useI18n();
  const session = useLive(doc(db, "sessions", sessionId), `session-${sessionId}`);
  const title = session.data?.title;
  const { canSee } = useCourseData(session.data?.courseId);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  if (session.loading) return <PageSkeleton />;
  if (!session.data) return <Empty>{t("common.notFound")}</Empty>;
  return (
    <div className="player-session" data-comments={open && canSee}>
      <SessionPlayer key={sessionId} session={session.data} />
      {canSee && (
        <button type="button" className="player-comments-btn" aria-expanded={open} aria-label={t("comments.title")} onClick={() => setOpen((x) => !x)}>
          {open ? <X aria-hidden="true" /> : <MessagesSquare aria-hidden="true" />}
        </button>
      )}
      {open && canSee && <aside className="player-comments"><Comments session={session.data} /></aside>}
    </div>
  );
}

/** What the Windows app shows: the video, and the lecture's comments when opened. The website opens a lecture here. */
function Player() {
  const { sessionId } = useParams();
  const { t } = useI18n();
  const { user, loading } = useAuth();
  return (
    <div className="player-page">
      {loading ? (
        <PageSkeleton />
      ) : !user ? (
        <LoginForm intro={t("app.loginIntro")} />
      ) : sessionId ? (
        <PlayerSession sessionId={sessionId} />
      ) : (
        <Empty
          icon={MonitorPlay}
          action={<a className="btn primary" href={SITE_URL} target="_blank" rel="noreferrer">{t("app.openSite")}</a>}
        >
          {t("app.idle")}
        </Empty>
      )}
    </div>
  );
}

export default Player;

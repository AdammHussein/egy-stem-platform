import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { doc } from "firebase/firestore";
import { MonitorPlay } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { SITE_URL } from "../lib/data";
import { Empty, PageSkeleton } from "../components/ui";
import SessionPlayer from "../components/SessionPlayer";
import { LoginForm } from "./Login";
import "../styles/player.css";

function PlayerSession({ sessionId }) {
  const { t } = useI18n();
  const session = useLive(doc(db, "sessions", sessionId), `session-${sessionId}`);
  const title = session.data?.title;
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  if (session.loading) return <PageSkeleton />;
  if (!session.data) return <Empty>{t("common.notFound")}</Empty>;
  return <SessionPlayer key={sessionId} session={session.data} />;
}

/** What the Windows app shows: the video and nothing else. The website opens a lecture here. */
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

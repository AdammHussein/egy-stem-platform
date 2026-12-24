import { Link, useParams } from "react-router-dom";
import { doc } from "firebase/firestore";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { db } from "../firebase/config";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { Empty, PageSkeleton } from "../components/ui";
import SessionPlayer from "../components/SessionPlayer";
import Assistant from "../components/Assistant";
import Comments from "../components/Comments";
import { Handouts } from "../components/Handouts";
import { useGate } from "../lib/gate";
import { useCourseData } from "../lib/course";

function Watch() {
  const { sessionId } = useParams();
  const { t } = useI18n();
  const session = useLive(doc(db, "sessions", sessionId), `session-${sessionId}`);
  const s = session.data;
  const courseId = s?.courseId || null;
  const { sessions, enrolled, canSee } = useCourseData(courseId);
  const gate = useGate(s, enrolled);

  if (session.loading) return <PageSkeleton />;
  if (!s) return <div className="container page"><Empty>{t("common.notFound")}</Empty></div>;

  const list = sessions.data || [];
  const next = list.slice(list.findIndex((x) => x.id === s.id) + 1).find((x) => x.videoId || x.liveAt);
  const rtl = document.documentElement.dir === "rtl";
  const BackIcon = rtl ? ArrowRight : ArrowLeft;
  const NextIcon = rtl ? ArrowLeft : ArrowRight;

  return (
    <div className="container page">
      <Link to={`/courses/${courseId}`} className="btn ghost sm" style={{ marginBlockEnd: 12 }}>
        <BackIcon aria-hidden="true" />
        {t("watch.back")}
      </Link>
      <div className="watch-layout">
        <div className="stack">
          <SessionPlayer key={s.id} session={s} />
          <div className="row-between">
            <h1 style={{ fontSize: "1.375rem" }}>{s.title}</h1>
            {next && (
              <Link className="btn secondary sm" to={`/watch/${next.id}`}>
                {t("watch.next")}
                <NextIcon aria-hidden="true" />
              </Link>
            )}
          </div>
          {s.description && <p dir="auto" className="muted" style={{ whiteSpace: "pre-wrap", maxWidth: "70ch" }}>{s.description}</p>}
          {canSee && !gate.loading && !gate.quizId && <Handouts key={`files-${s.id}`} session={s} />}
        </div>
        <aside className="stack">
          {canSee && <div className="panel"><Comments key={s.id} session={s} /></div>}
          <p className="tiny muted">{t("watch.notice")}</p>
        </aside>
      </div>
      {enrolled && <Assistant courseId={courseId} />}
    </div>
  );
}

export default Watch;

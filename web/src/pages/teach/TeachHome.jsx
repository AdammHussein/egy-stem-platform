import { Link } from "react-router-dom";
import { collection, query, where } from "firebase/firestore";
import { AlertTriangle, Presentation, Users } from "lucide-react";
import { db } from "../../firebase/config";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { Empty, PageSkeleton, Pill } from "../../components/ui";
import { CourseCover } from "../Courses";

function TeachHome() {
  const { t, L } = useI18n();
  const { user, isAdmin } = useAuth();
  const courses = useLive(
    isAdmin ? collection(db, "courses") : query(collection(db, "courses"), where("instructorIds", "array-contains", user.uid)),
    isAdmin ? "t-courses-all" : `t-courses-${user.uid}`
  );

  if (courses.loading) return <PageSkeleton />;
  const list = (courses.data || []).sort((a, b) => (a.order || 0) - (b.order || 0));

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{t("teach.title")}</h1>
          <p>{t("teach.myCourses")}</p>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon={Presentation}>{t("teach.none")}</Empty>
      ) : (
        <div className="course-grid">
          {list.map((c) => (
            <Link key={c.id} to={`/teach/${c.id}`} className="course-card">
              <CourseCover course={c} />
              <div className="course-body">
                <h3>{L(c.title)}</h3>
                <div className="row">
                  {!c.published && <Pill tone="warn">{t("teach.draft")}</Pill>}
                  <Pill icon={false}><Users aria-hidden="true" /> <span className="num">{c.stats?.students ?? "–"}</span></Pill>
                  {c.stats?.atRisk > 0 && (
                    <Pill tone="warn" icon={false}><AlertTriangle aria-hidden="true" /> <span className="num">{c.stats.atRisk}</span> {t("teach.atRisk")}</Pill>
                  )}
                </div>
              </div>
              <div className="course-foot" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default TeachHome;

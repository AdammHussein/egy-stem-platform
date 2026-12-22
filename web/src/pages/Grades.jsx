import { Link } from "react-router-dom";
import { collection, query, where } from "firebase/firestore";
import { Star } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { Empty, PageSkeleton, Progress } from "../components/ui";

/** Only published grades are readable (enforced by rules), so drafts can never appear here. */
function Grades() {
  const { t, L } = useI18n();
  const { user } = useAuth();
  const grades = useLive(
    query(collection(db, "grades"), where("uid", "==", user.uid), where("published", "==", true)),
    `grades-${user.uid}`
  );
  const courses = useLive(query(collection(db, "courses"), where("published", "==", true)), "courses-all-published");

  if (grades.loading) return <PageSkeleton />;
  const byCourse = {};
  for (const g of grades.data || []) (byCourse[g.courseId] ||= []).push(g);
  const courseName = (id) => L(courses.data?.find((c) => c.id === id)?.title) || id;

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{t("grades.title")}</h1>
          <p>{t("grades.lead")}</p>
        </div>
      </div>
      {Object.keys(byCourse).length === 0 ? (
        <Empty icon={Star}>{t("grades.empty")}</Empty>
      ) : (
        <div className="stack-lg">
          {Object.entries(byCourse).map(([courseId, list]) => {
            const got = list.reduce((s, g) => s + g.score, 0);
            const max = list.reduce((s, g) => s + g.maxScore, 0);
            return (
              <section key={courseId} className="stack" aria-labelledby={`g-${courseId}`}>
                <div className="row-between">
                  <h2 id={`g-${courseId}`}><Link to={`/courses/${courseId}`}>{courseName(courseId)}</Link></h2>
                  <span className="num"><span className="muted small">{t("grades.course")}: </span><strong>{got} / {max}</strong></span>
                </div>
                <Progress value={max ? (got / max) * 100 : 0} label={t("grades.course")} />
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">{t("grades.task")}</th>
                        <th scope="col" className="num">{t("grades.score")}</th>
                        <th scope="col">{t("task.feedback")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((g) => (
                        <tr key={g.id}>
                          <td><Link className="link" to={`/tasks/${g.taskId}`}>{g.taskTitle || g.taskId}</Link></td>
                          <td className="num"><strong>{g.score}</strong> / {g.maxScore}</td>
                          <td className="small" style={{ maxWidth: 420 }}>{g.feedback}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Grades;

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, query, where } from "firebase/firestore";
import { Star } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { isEnrollmentActive } from "../lib/data";
import { loadStudentBook } from "../lib/gradebook";
import { Empty, PageSkeleton, Progress, Skeleton } from "../components/ui";
import MyCertificates from "../components/MyCertificates";
import CourseReport, { Total, TotalMeter } from "../components/CourseReport";

/** The whole course score. `version` changes when a new grade is published, which reads it again. */
function CourseGrades({ courseId, uid, version, title, children }) {
  const { t } = useI18n();
  const [book, setBook] = useState(undefined);
  useEffect(() => {
    let live = true;
    loadStudentBook(courseId, uid).then((b) => live && setBook(b), () => live && setBook(null));
    return () => {
      live = false;
    };
  }, [courseId, uid, version]);
  return (
    <section className="panel" aria-labelledby={`g-${courseId}`}>
      <div className="grade-course">
        <h2 id={`g-${courseId}`}><Link to={`/courses/${courseId}`}>{title}</Link></h2>
        {book && <Total score={book.score} />}
      </div>
      {book && <TotalMeter score={book.score} />}
      {book === undefined ? <Skeleton h={120} /> : book ? <CourseReport book={book} /> : <p className="small muted">{t("err.generic")}</p>}
      {children}
    </section>
  );
}

/** Only published grades are readable (enforced by rules), so drafts can never appear here. */
function Grades() {
  const { t, L } = useI18n();
  const { user } = useAuth();
  const grades = useLive(
    query(collection(db, "grades"), where("uid", "==", user.uid), where("published", "==", true)),
    `grades-${user.uid}`
  );
  const enr = useLive(query(collection(db, "enrollments"), where("uid", "==", user.uid)), `enr-all-${user.uid}`);
  const courses = useLive(query(collection(db, "courses"), where("published", "==", true)), "courses-all-published");

  if (grades.loading || enr.loading) return <PageSkeleton />;
  const byCourse = Object.fromEntries((enr.data || []).filter((e) => isEnrollmentActive(e)).map((e) => [e.courseId, []]));
  for (const g of grades.data || []) (byCourse[g.courseId] ||= []).push(g);
  const courseName = (id) => L(courses.data?.find((c) => c.id === id)?.title) || id;

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{t("grades.title")}</h1>
        </div>
      </div>
      <MyCertificates uid={user.uid} courseName={courseName} />
      {Object.keys(byCourse).length === 0 ? (
        <Empty icon={Star}>{t("grades.empty")}</Empty>
      ) : (
        <div className="stack-lg">
          {Object.entries(byCourse).map(([courseId, list]) => (
              <CourseGrades key={courseId} courseId={courseId} uid={user.uid} title={courseName(courseId)} version={list.map((g) => `${g.id}:${g.score}:${g.bonus || 0}`).join()}>
                {list.length > 0 && <ul className="grade-list">
                  {list.map((g) => (
                    <li key={g.id}>
                      <Link className="link" to={`/tasks/${g.taskId}`}>{g.taskTitle || g.taskId}</Link>
                      <Progress value={g.maxScore ? (g.score / g.maxScore) * 100 : 0} label={g.taskTitle || g.taskId} />
                      <span className="score num" dir="ltr">{g.score} / {g.maxScore}{g.bonus > 0 && ` +${g.bonus}`}</span>
                      {g.feedback && <p className="fb">{g.feedback}</p>}
                    </li>
                  ))}
                </ul>}
              </CourseGrades>
          ))}
        </div>
      )}
    </div>
  );
}

export default Grades;

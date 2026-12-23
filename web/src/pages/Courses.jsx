import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { collection, doc, orderBy, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { BookOpen } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useNeedsGuardian } from "../auth/GuardianGate";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { react } from "../lib/zaki";
import { enrollmentId, isEnrollmentActive } from "../lib/data";
import TrackSample from "../components/TrackSample";
import { Button, Empty, Notice, Pill, Skeleton, useToast } from "../components/ui";

export function CourseCover({ course }) {
  return (
    <div className={`course-cover ${course.track || ""}`}>
      {course.coverUrl ? <img src={course.coverUrl} alt="" loading="lazy" decoding="async" /> : <TrackSample track={course.track} />}
    </div>
  );
}

function Courses() {
  const { t, L } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const needsGuardian = useNeedsGuardian();
  const [params, setParams] = useSearchParams();
  const track = params.get("track") || "all";
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const courses = useLive(query(collection(db, "courses"), where("published", "==", true), orderBy("order")), "courses-published");
  const enrollments = useLive(
    user ? query(collection(db, "enrollments"), where("uid", "==", user.uid)) : null,
    user ? `enr-${user.uid}` : null
  );
  const requests = useLive(
    user ? query(collection(db, "enrollmentRequests"), where("uid", "==", user.uid)) : null,
    user ? `req-${user.uid}` : null
  );

  const enrollmentFor = (id) => enrollments.data?.find((e) => e.courseId === id);
  const requested = (id) => requests.data?.some((r) => r.courseId === id);

  const requestJoin = async (courseId) => {
    if (needsGuardian) return navigate("/my-info", { state: { need: true } });
    setBusyId(courseId);
    setError("");
    try {
      // A request grants nothing. An admin activates the enrollment on the server.
      await setDoc(doc(db, "enrollmentRequests", enrollmentId(user.uid, courseId)), {
        uid: user.uid,
        courseId,
        createdAt: serverTimestamp(),
      });
      toast(t("courses.requestSent"));
      react("requested");
    } catch {
      setError(t("err.generic"));
      react("error");
    } finally {
      setBusyId(null);
    }
  };

  const list = (courses.data || []).filter((c) => track === "all" || c.track === track);

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{t("courses.title")}</h1>
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label={t("courses.title")}>
        {["all", "kids", "stem"].map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={track === k} onClick={() => setParams(k === "all" ? {} : { track: k })}>
            {t(`courses.${k}`)}
          </button>
        ))}
      </div>

      {error && <Notice tone="bad">{error}</Notice>}

      {courses.loading ? (
        <div className="course-grid">
          {[1, 2, 3].map((i) => <Skeleton key={i} h={300} />)}
        </div>
      ) : list.length === 0 ? (
        <Empty icon={BookOpen}>{t("courses.empty")}</Empty>
      ) : (
        <div className="course-grid">
          {list.map((c) => {
            const enr = enrollmentFor(c.id);
            const active = isEnrollmentActive(enr);
            return (
              <article className="course-card" key={c.id}>
                <CourseCover course={c} />
                <div className="course-body">
                  <h3>
                    <Link to={`/courses/${c.id}`}>{L(c.title)}</Link>
                  </h3>
                  <div className="row course-meta">
                    {c.ageRange && <span>{t("courses.ages", { range: c.ageRange })}</span>}
                    {c.sessionsCount > 0 && <span>{t("courses.sessions", { n: c.sessionsCount })}</span>}
                  </div>
                  <p>{L(c.description)}</p>
                </div>
                <div className="course-foot">
                  {active ? (
                    <>
                      <Pill tone="ok">{t("courses.enrolled")}</Pill>
                      <Link className="btn primary block" to={`/courses/${c.id}`}>{t("courses.open")}</Link>
                    </>
                  ) : !user ? (
                    <Link className="btn secondary block" to="/login" state={{ from: "/courses" }}>{t("courses.loginToJoin")}</Link>
                  ) : requested(c.id) ? (
                    <Pill tone="info">{t("courses.requested")}</Pill>
                  ) : (
                    <>
                      {enr && !active && <Pill tone="warn">{t("courses.expired")}</Pill>}
                      <Button variant="secondary" block loading={busyId === c.id} onClick={() => requestJoin(c.id)}>
                        {t("courses.request")}
                      </Button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Courses;

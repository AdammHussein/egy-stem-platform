import { useEffect, useState } from "react";
import { collection, doc, getDoc, query, where } from "firebase/firestore";
import { MessageCircle, Users } from "lucide-react";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { isEnrollmentActive, whatsappLink } from "../lib/data";
import { loadStudentBook } from "../lib/gradebook";
import { Empty, Notice, PageSkeleton, Skeleton } from "../components/ui";
import CourseReport, { Total } from "../components/CourseReport";

async function loadStudent(uid, courseId) {
  const enrollment = await getDoc(doc(db, "enrollments", `${uid}_${courseId}`));
  if (!isEnrollmentActive(enrollment.data())) return null;
  const [user, contact, book] = await Promise.all([
    getDoc(doc(db, "users", uid)), getDoc(doc(db, "contacts", uid)).catch(() => null), loadStudentBook(courseId, uid),
  ]);
  return { name: user.data()?.name || uid.slice(0, 6), whatsapp: contact?.data()?.whatsapp || null, book };
}

/** Read only: the students given to this mentor, with their attendance and published scores. */
function Student({ uid, courseId }) {
  const { t, L } = useI18n();
  const [s, setS] = useState(undefined);
  useEffect(() => {
    let live = true;
    loadStudent(uid, courseId).then((x) => live && setS(x), () => live && setS("error"));
    return () => {
      live = false;
    };
  }, [uid, courseId]);

  if (s === undefined) return <Skeleton h={72} />;
  if (s === null) return null;
  if (s === "error") return <Notice tone="bad">{t("err.generic")}</Notice>;
  const missed = s.book.cells.filter((c) => ["absent", "recording"].includes(c.status)).length;
  const came = s.book.cells.filter((c) => ["present", "partial"].includes(c.status)).length;
  return (
    <details className="panel mentee">
      <summary>
        <span className="stack" style={{ gap: 2 }}>
          <strong dir="auto">{s.name}</strong>
          <span className="tiny muted">{L(s.book.course?.title) || courseId} · {t("mentor.summary", { came, missed })}</span>
        </span>
        <Total score={s.book.score} />
      </summary>
      <div className="stack" style={{ paddingBlockStart: 16 }}>
        {s.whatsapp && (
          <div><a className="btn secondary sm" href={whatsappLink(s.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true" /><span dir="ltr">{s.whatsapp}</span></a></div>
        )}
        <CourseReport book={s.book} />
      </div>
    </details>
  );
}

export default function Mentor() {
  const { t } = useI18n();
  const { user } = useAuth();
  const mine = useLive(query(collection(db, "mentoring"), where("mentorUids", "array-contains", user.uid)), `mentees-${user.uid}`);
  if (mine.loading) return <PageSkeleton />;
  const pairs = (mine.data || []).flatMap((m) => Object.entries(m.mentors).filter(([, uid]) => uid === user.uid).map(([courseId]) => ({ uid: m.id, courseId })));
  return (
    <div className="container page">
      <div className="page-head"><h1>{t("mentor.title")}</h1></div>
      {pairs.length === 0 ? <Empty icon={Users}>{t("mentor.none")}</Empty> : (
        <div className="stack">{pairs.map((p) => <Student key={`${p.uid}-${p.courseId}`} {...p} />)}</div>
      )}
    </div>
  );
}

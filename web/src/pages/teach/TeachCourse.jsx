import { Link, useParams, useSearchParams } from "react-router-dom";
import { collection, doc, query, where, orderBy } from "firebase/firestore";
import { ArrowLeft, ArrowRight, Bot, ClipboardCheck, ClipboardList, FileQuestion, FileText, ListChecks, Megaphone, PlayCircle, Star, Users } from "lucide-react";
import { db } from "../../firebase/config";
import { useAuth } from "../../auth/AuthProvider";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import { Empty, PageSkeleton, Tabs } from "../../components/ui";
import AttendanceTab from "./AttendanceTab";
import ScoresTab from "./ScoresTab";
import StudentsTab from "./StudentsTab";
import SessionsTab from "./SessionsTab";
import QuizzesTab from "./QuizzesTab";
import TasksTab from "./TasksTab";
import GradingTab from "./GradingTab";
import { useGradingCounts } from "./useGradingCounts";
import AiTab from "./AiTab";
import MaterialsTab from "./MaterialsTab";
import CommsTab from "./CommsTab";

const TABS = {
  students: StudentsTab,
  attendance: AttendanceTab,
  scores: ScoresTab,
  sessions: SessionsTab,
  tasks: TasksTab,
  quizzes: QuizzesTab,
  grading: GradingTab,
  ai: AiTab,
  materials: MaterialsTab,
  messages: CommsTab,
};

// The switch each tab needs (roles/{uid}.perms). Firestore rules check the same ones.
const NEEDS = { attendance: "attendance", scores: "grades", grading: "grades", ai: "grades", sessions: "content", tasks: "content", quizzes: "content", materials: "content", messages: "messages" };

function TeachCourse() {
  const { can, isAdmin } = useAuth();
  const allowed = (id) => TABS[id] && (!NEEDS[id] || can(NEEDS[id]));
  const { courseId } = useParams();
  const { t, L } = useI18n();
  const [params, setParams] = useSearchParams();
  const tab = allowed(params.get("tab")) ? params.get("tab") : "students";
  const course = useLive(doc(db, "courses", courseId), `course-${courseId}`);
  const pending = useLive(
    query(collection(db, "aiSuggestions"), where("courseId", "==", courseId), where("status", "==", "pending")),
    `t-sugg-count-${courseId}`
  );
  const tasks = useLive(query(collection(db, "tasks"), where("courseId", "==", courseId), orderBy("dueAt")), `tasks-${courseId}`);
  const grading = useGradingCounts(courseId, (tasks.data || []).map((x) => x.id), allowed("grading"));

  if (course.loading) return <PageSkeleton />;
  if (!course.data) return <div className="container page"><Empty>{t("err.permission")}</Empty></div>;

  const Active = TABS[tab];
  const BackIcon = document.documentElement.dir === "rtl" ? ArrowRight : ArrowLeft;
  const tabs = [
    { id: "students", label: t("teach.students"), icon: Users },
    { id: "attendance", label: t("att.title"), icon: ListChecks },
    { id: "scores", label: t("score.title"), icon: Star },
    { id: "sessions", label: t("teach.sessions"), icon: PlayCircle },
    { id: "tasks", label: t("teach.tasks"), icon: ClipboardList },
    { id: "quizzes", label: t("quiz.tab"), icon: FileQuestion },
    { id: "grading", label: t("teach.grading"), icon: ClipboardCheck, count: grading.total },
    { id: "ai", label: t("teach.ai"), icon: Bot, count: pending.data?.length || 0 },
    { id: "materials", label: t("teach.materials"), icon: FileText },
    { id: "messages", label: t("teach.messages"), icon: Megaphone },
  ].filter((x) => allowed(x.id));

  return (
    <div className="container page">
      <Link to="/teach" className="btn ghost sm" style={{ marginBlockEnd: 8 }}>
        <BackIcon aria-hidden="true" />
        {isAdmin ? t("nav.courses") : t("teach.myCourses")}
      </Link>
      <div className="page-head">
        <h1>{L(course.data.title)}</h1>
      </div>
      <Tabs tabs={tabs} value={tab} onChange={(id) => setParams({ tab: id })} label={t("teach.title")} />
      <Active courseId={courseId} course={course.data} {...(tab === "grading" && { grading })} />
    </div>
  );
}

export default TeachCourse;

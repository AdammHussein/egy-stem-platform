import { lazy, Suspense } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Zaki from "./components/Zaki";
import { PageSkeleton } from "./components/ui";
import OffDuty from "./components/OffDuty";
import DeviceLimit from "./components/DeviceLimit";
import { RequireAuth, RequireRole } from "./auth/guards";
import GuardianGate from "./auth/GuardianGate";
import { useAuth } from "./auth/AuthProvider";
import { useI18n } from "./i18n/I18nProvider";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Courses from "./pages/Courses";

// Student pages load on demand; staff pages are never downloaded by students.
const BuddySync = lazy(() => import("./components/BuddySync"));
const ZakiCompanion = lazy(() => import("./components/ZakiCompanion"));
const Privacy = lazy(() => import("./pages/Privacy"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Learn = lazy(() => import("./pages/Learn"));
const JoinTeam = lazy(() => import("./pages/JoinTeam"));
const Feedback = lazy(() => import("./pages/Feedback"));
const CourseDetail = lazy(() => import("./pages/CourseDetail"));
const Player = lazy(() => import("./pages/Player"));
const Watch = lazy(() => import("./pages/Watch"));
const TaskPage = lazy(() => import("./pages/TaskPage"));
const Grades = lazy(() => import("./pages/Grades"));
const Inbox = lazy(() => import("./pages/Inbox"));
const Consent = lazy(() => import("./pages/Consent"));
const MyInfo = lazy(() => import("./pages/MyInfo"));
const Quiz = lazy(() => import("./pages/Quiz"));
const Mentor = lazy(() => import("./pages/Mentor"));
const Dashboard = lazy(() => import("./pages/staff/Dashboard"));
const StudentFile = lazy(() => import("./pages/staff/StudentFile"));
const TeachHome = lazy(() => import("./pages/teach/TeachHome"));
const TeachCourse = lazy(() => import("./pages/teach/TeachCourse"));
const Admin = lazy(() => import("./pages/admin/Admin"));

function NotFound() {
  const { t } = useI18n();
  return (
    <div className="container page">
      <div className="empty">
        <Zaki mood="confused" className="empty-zaki" />
        <p>{t("common.notFound")}</p>
        <Link className="btn secondary" to="/">{t("common.goHome")}</Link>
      </div>
    </div>
  );
}

function App() {
  const { device } = useAuth();
  const { pathname } = useLocation();
  if (device.state === "full") return <DeviceLimit />;
  // The Windows player shows a lecture with no site around it.
  if (/^\/player(\/|$)/.test(pathname)) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/player" element={<Player />} />
          <Route path="/player/:sessionId" element={<Player />} />
        </Routes>
      </Suspense>
    );
  }
  return <Site />;
}

/** "My dashboard", or the page a staff member works in. */
const WORK_PAGES = { mentor: "/mentor", instructor: "/dashboard", admin: "/dashboard" };
function MyPage() {
  const { role } = useAuth();
  if (role === "offduty") return <OffDuty />;
  return WORK_PAGES[role] ? <Navigate to={WORK_PAGES[role]} replace /> : <Learn />;
}

/** The admin's list of courses is one of their four pages. */
function Teach() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Navigate to="/admin/courses" replace /> : <TeachHome />;
}

/** The installed app starts at /?app: straight to the student's own page when logged in. */
function Start() {
  const { user } = useAuth();
  const fromIcon = new URLSearchParams(useLocation().search).has("app");
  return fromIcon && user ? <Navigate to="/learn" replace /> : <Home />;
}

function Site() {
  const authed = (el) => <RequireAuth>{el}</RequireAuth>;
  const student = (el) => authed(<GuardianGate>{el}</GuardianGate>);
  const staff = (el) => <RequireRole roles={["instructor", "admin"]}>{el}</RequireRole>;
  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <Navbar />
      <main id="main">
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/" element={<Start />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/courses/:courseId" element={<CourseDetail />} />
            <Route path="/learn" element={student(<MyPage />)} />
            <Route path="/profile" element={student(<MyPage />)} />
            <Route path="/watch/:sessionId" element={student(<Watch />)} />
            <Route path="/tasks/:taskId" element={student(<TaskPage />)} />
            <Route path="/quiz/:quizId" element={student(<Quiz />)} />
            <Route path="/grades" element={student(<Grades />)} />
            <Route path="/inbox" element={authed(<Inbox />)} />
            <Route path="/consent" element={authed(<Consent />)} />
            <Route path="/join-team" element={student(<JoinTeam />)} />
            <Route path="/feedback" element={student(<Feedback />)} />
            <Route path="/my-info" element={authed(<MyInfo />)} />
            <Route path="/mentor" element={<RequireRole roles={["mentor"]}><Mentor /></RequireRole>} />
            <Route path="/dashboard" element={staff(<Dashboard />)} />
            <Route path="/student/:uid" element={staff(<StudentFile />)} />
            <Route path="/teach" element={staff(<Teach />)} />
            <Route path="/teach/:courseId" element={staff(<TeachCourse />)} />
            <Route path="/admin" element={<Navigate to="/admin/students" replace />} />
            <Route path="/admin/:page" element={<RequireRole roles={["admin"]}><Admin /></RequireRole>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <Suspense fallback={null}><BuddySync /><ZakiCompanion /></Suspense>
    </>
  );
}

export default App;

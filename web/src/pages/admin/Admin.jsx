import { Navigate, useParams } from "react-router-dom";
import { collection } from "firebase/firestore";
import { db } from "../../firebase/config";
import { useI18n } from "../../i18n/I18nProvider";
import { useLive } from "../../lib/useFirestore";
import CoursesPage from "./CoursesPage";
import MessagesPage from "./MessagesPage";
import StaffPage from "./StaffPage";
import StudentsPage from "./StudentsPage";

const PAGES = { students: [StudentsPage, "staff.students"], staff: [StaffPage, "staff.title"], courses: [CoursesPage, "nav.courses"], messages: [MessagesPage, "out.title"] };

/** The admin's four pages: students, staff, courses, messages. */
export default function Admin() {
  const { t } = useI18n();
  const { page } = useParams();
  const courses = useLive(collection(db, "courses"), "a-courses");
  if (!PAGES[page]) return <Navigate to="/admin/students" replace />;
  const [Page, title] = PAGES[page];
  const list = [...(courses.data || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  return (
    <div className="container wide page">
      <div className="page-head"><h1>{t(title)}</h1></div>
      <Page courses={list} />
    </div>
  );
}

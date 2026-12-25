import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { collection, limit, query, where } from "firebase/firestore";
import { Bell, BookOpen, Gauge, GraduationCap, Home, LayoutDashboard, LogIn, LogOut, Menu, Presentation, Send, Star, UserCog, Users, X } from "lucide-react";
import NewsAlerts from "./NewsAlerts";
import ThemeToggle from "./ThemeToggle";
import { db } from "../firebase/config";
import { useAuth } from "../auth/AuthProvider";
import { useI18n } from "../i18n/I18nProvider";
import { useLive } from "../lib/useFirestore";
import { LOGO_WIDE_URL } from "../lib/data";
import { useNewComments } from "../lib/comments";
import { useToast } from "./ui";

/** Staff: says a new comment came in, on the page, and on the computer when they allowed it and the tab is hidden. */
function CommentAlerts() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  useNewComments((c) => {
    const line = `${t("comments.newFrom", { name: c.name })}: ${c.text.slice(0, 90)}`;
    toast(line);
    try {
      if (document.hidden && window.Notification?.permission === "granted") {
        const n = new Notification(t("comments.title"), { body: line, tag: c.id });
        n.onclick = () => { window.focus(); navigate(`/watch/${c.sessionId}`); };
      }
    } catch {
      /* Android shows these only from an installed app */
    }
  });
  return null;
}

function Navbar() {
  const { user, role, isStaff, logout } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const unread = useLive(
    user ? query(collection(db, "notifications"), where("uid", "==", user.uid), where("readAt", "==", null), limit(1)) : null,
    user ? `unread-${user.uid}` : null
  );
  const hasUnread = (unread.data?.length || 0) > 0;

  // Admins see only their own five pages; each role sees the pages it works in.
  const links = role === "admin" ? [
    { to: "/dashboard", label: t("board.title"), icon: Gauge },
    { to: "/admin/students", label: t("staff.students"), icon: Users },
    { to: "/admin/staff", label: t("staff.title"), icon: UserCog },
    { to: "/admin/courses", label: t("nav.courses"), icon: BookOpen },
    { to: "/admin/messages", label: t("out.title"), icon: Send },
  ] : [
    { to: "/", label: t("nav.home"), icon: Home, end: true },
    { to: "/courses", label: t("nav.courses"), icon: BookOpen },
    ...(role === "mentor" ? [{ to: "/mentor", label: t("mentor.title"), icon: Users }] : []),
    ...(user && role === "student"
      ? [
          { to: "/learn", label: t("nav.myLearning"), icon: LayoutDashboard },
          { to: "/grades", label: t("nav.grades"), icon: Star },
        ]
      : []),
    ...(role === "instructor" ? [{ to: "/dashboard", label: t("board.title"), icon: Gauge }, { to: "/teach", label: t("nav.teach"), icon: Presentation }] : []),
  ];

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const toggleLang = () => setLocale(locale === "ar" ? "en" : "ar");

  const prefs = (
    <>
      <button type="button" className="lang-btn" onClick={toggleLang} lang={locale === "ar" ? "en" : "ar"}>
        {t("nav.language")}
      </button>
      <ThemeToggle />
    </>
  );

  return (
    <>
      <nav className="navbar" aria-label="Main">
        <div className="container nav-inner">
          <Link to="/" className="logo" aria-label="EGY STEM">
            <img src={LOGO_WIDE_URL} alt="EGY STEM" width="174" height="40" />
          </Link>

          <ul className="nav-links">
            {links.map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end={l.end}>{l.label}</NavLink>
              </li>
            ))}
          </ul>

          <div className="nav-actions">
            <div className="nav-prefs">{prefs}</div>
            {isStaff && <CommentAlerts />}
            {user && role === "student" && <NewsAlerts unread={hasUnread} />}
            {user && role !== "admin" && role !== "student" && (
              <Link to="/inbox" className="icon-btn" aria-label={t("nav.inbox")}>
                <Bell aria-hidden="true" />
                {hasUnread && <span className="dot" />}
              </Link>
            )}
            {!user && (
              <>
                <Link to="/login" className="btn ghost sm desktop-only">{t("nav.login")}</Link>
                <Link to="/register" className="btn primary sm desktop-only">{t("nav.register")}</Link>
              </>
            )}
            {user && (
              <button type="button" className="btn ghost sm desktop-only" onClick={handleLogout}>
                <LogOut aria-hidden="true" />
                {t("nav.logout")}
              </button>
            )}
            <button
              type="button"
              className="icon-btn menu-btn"
              aria-label={t("nav.menu")}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((o) => !o)}
            >
              {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
          </div>
        </div>
      </nav>

      <div id="mobile-menu" className="mobile-menu" data-open={open} onClick={(e) => e.target.closest("a, button") && setOpen(false)}>
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon aria-hidden="true" />
            {label}
          </NavLink>
        ))}
        {user ? (
          <button type="button" className="linklike" onClick={handleLogout}>
            <LogOut aria-hidden="true" />
            {t("nav.logout")}
          </button>
        ) : (
          <>
            <NavLink to="/login"><LogIn aria-hidden="true" />{t("nav.login")}</NavLink>
            <NavLink to="/register"><GraduationCap aria-hidden="true" />{t("nav.register")}</NavLink>
          </>
        )}
        <div className="menu-prefs">{prefs}</div>
      </div>
    </>
  );
}

export default Navbar;

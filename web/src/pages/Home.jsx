import { Link } from "react-router-dom";
import { BookOpenCheck, Bot, Cpu, Hammer, MessageCircle, PlayCircle, Puzzle } from "lucide-react";
import FloatingIcons from "../components/FloatingIcons";
import { useI18n } from "../i18n/I18nProvider";
import { useAuth } from "../auth/AuthProvider";
import { LOGO_URL, WHATSAPP_URL } from "../lib/data";
import "../styles/floating-icons.css";

function Home() {
  const { t } = useI18n();
  const { user } = useAuth();

  const steps = [
    { icon: PlayCircle, title: t("home.step1"), body: t("home.step1Body") },
    { icon: BookOpenCheck, title: t("home.step2"), body: t("home.step2Body") },
    { icon: Bot, title: t("home.step3"), body: t("home.step3Body") },
    { icon: Hammer, title: t("home.step4"), body: t("home.step4Body") },
  ];

  return (
    <>
      <section className="home-hero">
        <FloatingIcons />
        <div className="container">
          <img className="hero-logo" src={LOGO_URL} alt="" width="144" height="144" />
          <h1>{t("home.title")}</h1>
          <p className="lead">{t("home.lead")}</p>
          <div className="row">
            <Link to="/courses" className="btn primary">{t("home.cta")}</Link>
            {!user && <Link to="/register" className="btn secondary">{t("home.ctaSecondary")}</Link>}
            {user && <Link to="/learn" className="btn secondary">{t("nav.myLearning")}</Link>}
          </div>
        </div>
      </section>

      <section className="home-section container">
        <h2>{t("home.tracksTitle")}</h2>
        <div className="tracks">
          <Link to="/courses?track=kids" className="track kids">
            <span className="track-icon"><Puzzle aria-hidden="true" /></span>
            <h3>{t("home.kidsTitle")}</h3>
            <p>{t("home.kidsBody")}</p>
          </Link>
          <Link to="/courses?track=stem" className="track stem">
            <span className="track-icon"><Cpu aria-hidden="true" /></span>
            <h3>{t("home.stemTitle")}</h3>
            <p>{t("home.stemBody")}</p>
          </Link>
        </div>
      </section>

      <section className="home-section container" style={{ paddingBlockStart: 0 }}>
        <h2>{t("home.howTitle")}</h2>
        <ol className="steps">
          {steps.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Icon aria-hidden="true" />
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-section container" style={{ paddingBlockStart: 0 }}>
        <div className="accredit">
          <div className="stack" style={{ gap: 8 }}>
            <h2 style={{ marginBlockEnd: 0 }}>{t("home.join")}</h2>
            <p className="muted">{t("home.joinBody")}</p>
            <p className="small">{t("home.accredited")}</p>
          </div>
          <a className="btn primary" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
            <MessageCircle aria-hidden="true" />
            {t("home.whatsapp")}
          </a>
        </div>
      </section>
    </>
  );
}

export default Home;

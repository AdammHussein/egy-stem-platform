import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import RobotLab from "../components/RobotLab";
import { LoopLab, SensorLab } from "../components/TrackLab";
import { useI18n } from "../i18n/I18nProvider";
import { useAuth } from "../auth/AuthProvider";
import { LOGO_URL, WHATSAPP_URL } from "../lib/data";
import "../styles/home.css";

function Home() {
  const { t } = useI18n();
  const { user } = useAuth();

  return (
    <>
      <section className="hero holes">
        <div className="container hero-grid">
          <div className="hero-text">
            <h1>{t("home.title")}</h1>
            <p className="lead">{t("home.lead")}</p>
            <div className="row">
              <Link to="/courses" className="btn primary lg">{t("home.cta")}</Link>
              {!user && <Link to="/register" className="btn secondary lg">{t("home.ctaSecondary")}</Link>}
              {user && <Link to="/learn" className="btn secondary lg">{t("nav.myLearning")}</Link>}
            </div>
          </div>
          <RobotLab />
        </div>
      </section>

      <section className="home-section container">
        <h2>{t("home.tracksTitle")}</h2>
        <div className="tracks">
          {[["kids", LoopLab], ["stem", SensorLab]].map(([track, Lab]) => (
            <article key={track} className="track">
              <Lab />
              <h3>{t(`home.${track}Title`)}</h3>
              <p>{t(`home.${track}Body`)}</p>
              <Link className="btn secondary sm" to={`/courses?track=${track}`}>{t("home.cta")}</Link>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section container">
        <div className="join board">
          <img src={LOGO_URL} alt="" width="88" height="88" loading="lazy" />
          <div className="stack grow" style={{ gap: 8 }}>
            <h2>{t("home.join")}</h2>
            <p>{t("home.joinBody")}</p>
            <p className="small">{t("home.accredited")}</p>
          </div>
          <a className="btn signal" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
            <MessageCircle aria-hidden="true" />
            {t("home.whatsapp")}
          </a>
        </div>
      </section>
    </>
  );
}

export default Home;

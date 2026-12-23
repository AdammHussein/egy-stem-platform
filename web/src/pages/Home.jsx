import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import TrackSample from "../components/TrackSample";
import Zaki from "../components/Zaki";
import { useI18n } from "../i18n/I18nProvider";
import { useAuth } from "../auth/AuthProvider";
import { useBuddy } from "../lib/buddy";
import { LOGO_URL, WHATSAPP_URL } from "../lib/data";
import "../styles/home.css";

const COMMANDS = { wave: "hello", think: "thinking", celebrate: "celebrate" };

/** Zaki on his board. Clicking a line of code runs it, and his eyes follow the pointer. */
function ZakiStage() {
  const { buddy } = useBuddy();
  const ref = useRef(null);
  const [run, setRun] = useState({ cmd: "wave", n: 0 });

  useEffect(() => {
    if (!run.cmd) return undefined;
    const timer = setTimeout(() => setRun((r) => ({ ...r, cmd: null })), 3200);
    return () => clearTimeout(timer);
  }, [run]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches) return undefined;
    let frame = 0;
    const look = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        const reach = (d) => `${Math.max(-1, Math.min(1, d / 400)) * 7}px`;
        ref.current.style.setProperty("--look-x", reach(e.clientX - box.x - box.width / 2));
        ref.current.style.setProperty("--look-y", reach(e.clientY - box.y - box.height / 3));
      });
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", look);
    };
  }, []);

  return (
    <div className="stage" ref={ref}>
      <Zaki key={run.n} mood={COMMANDS[run.cmd] || "idle"} className="stage-zaki" />
      <div className="stage-code" dir="ltr">
        {Object.keys(COMMANDS).map((cmd) => (
          <button key={cmd} type="button" aria-pressed={run.cmd === cmd} onClick={() => setRun((r) => ({ cmd, n: r.n + 1 }))}>
            <span>{buddy}.</span>{cmd}<span>()</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Home() {
  const { t } = useI18n();
  const { user } = useAuth();

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-text">
            <h1>{t("home.title")}</h1>
            <p className="lead">{t("home.lead")}</p>
            <div className="row">
              <Link to="/courses" className="btn primary">{t("home.cta")}</Link>
              {!user && <Link to="/register" className="btn secondary">{t("home.ctaSecondary")}</Link>}
              {user && <Link to="/learn" className="btn secondary">{t("nav.myLearning")}</Link>}
            </div>
          </div>
          <ZakiStage />
        </div>
      </section>

      <section className="home-section container">
        <h2>{t("home.tracksTitle")}</h2>
        <div className="tracks">
          <Link to="/courses?track=kids" className="track">
            <TrackSample track="kids" />
            <h3>{t("home.kidsTitle")}</h3>
            <p>{t("home.kidsBody")}</p>
          </Link>
          <Link to="/courses?track=stem" className="track">
            <TrackSample track="stem" />
            <h3>{t("home.stemTitle")}</h3>
            <p>{t("home.stemBody")}</p>
          </Link>
        </div>
      </section>

      <section className="home-section container">
        <div className="join">
          <img src={LOGO_URL} alt="" width="88" height="88" loading="lazy" />
          <div className="stack grow" style={{ gap: 8 }}>
            <h2>{t("home.join")}</h2>
            <p>{t("home.joinBody")}</p>
            <p className="small muted">{t("home.accredited")}</p>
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

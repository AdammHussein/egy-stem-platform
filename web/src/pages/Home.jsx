import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import Zaki from "../components/Zaki";
import { useI18n } from "../i18n/I18nProvider";
import { useAuth } from "../auth/AuthProvider";
import { LOGO_URL, WHATSAPP_URL } from "../lib/data";
import "../styles/home.css";

const COMMANDS = { wave: "hello", think: "thinking", celebrate: "celebrate" };

/** Zaki on his board. Clicking a line of code runs it, and his eyes follow the pointer. */
function ZakiStage() {
  const { t } = useI18n();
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
      <p className="small">{t("home.zakiTry")}</p>
      <div className="stage-code" dir="ltr">
        {Object.keys(COMMANDS).map((cmd) => (
          <button key={cmd} type="button" aria-pressed={run.cmd === cmd} onClick={() => setRun((r) => ({ cmd, n: r.n + 1 }))}>
            <span>zaki.</span>{cmd}<span>()</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Adds "lit" once, when the element scrolls into view. */
function useLit() {
  const ref = useRef(null);
  const [lit, setLit] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (lit) return undefined;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setLit(true), { threshold: 0.4 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [lit]);
  return [ref, lit];
}

function Home() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [stepsRef, lit] = useLit();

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
            <div className="sample blocks" dir="ltr" aria-hidden="true">
              <span className="b-start">when start clicked</span>
              <span className="b-loop">repeat <i>4</i></span>
              <span className="b-move">move <i>10</i> steps</span>
              <span className="b-turn">turn <i>90</i> degrees</span>
            </div>
            <h3>{t("home.kidsTitle")}</h3>
            <p>{t("home.kidsBody")}</p>
          </Link>
          <Link to="/courses?track=stem" className="track">
            <pre className="sample code" dir="ltr" aria-hidden="true">
              <b>void</b>{" loop() {\n  "}<b>int</b>{" cm = readDistance();\n  "}<b>if</b>{" (cm < "}<em>20</em>{") turnLeft();\n  "}<b>else</b>{" moveForward();\n}"}
            </pre>
            <h3>{t("home.stemTitle")}</h3>
            <p>{t("home.stemBody")}</p>
          </Link>
        </div>
      </section>

      <section className="home-section container">
        <h2>{t("home.howTitle")}</h2>
        <ol className={`trace ${lit ? "lit" : ""}`} ref={stepsRef}>
          {[1, 2, 3, 4].map((n) => (
            <li key={n} style={{ "--n": n - 1 }}>
              <h3>{t(`home.step${n}`)}</h3>
              <p>{t(`home.step${n}Body`)}</p>
            </li>
          ))}
        </ol>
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

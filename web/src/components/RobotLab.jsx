import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Play, RotateCcw } from "lucide-react";
import { useI18n } from "../i18n/I18nProvider";
import { useBuddy } from "../lib/buddy";
import { addMove, COLS, DIRS, LEVELS, ROWS, runProgram } from "../lib/robotLab";
import Zaki from "./Zaki";

const ARROWS = { up: ArrowUp, left: ArrowLeft, down: ArrowDown, right: ArrowRight };
const MOODS = { idle: "idle", running: "thinking", win: "celebrate", bump: "sad", short: "confused" };
const STEP_MS = 380;
const cell = ([x, y]) => ({ gridColumn: x + 1, gridRow: y + 1 });

/** A circuit board the visitor programs: arrows write lines of code, and the robot runs them. */
export default function RobotLab() {
  const { t } = useI18n();
  const { buddy } = useBuddy();
  const [levelNo, setLevelNo] = useState(0);
  const [program, setProgram] = useState([]);
  const [status, setStatus] = useState("idle");
  const [step, setStep] = useState(0);
  const timer = useRef(0);
  const code = useRef(null);
  const level = LEVELS[levelNo];
  const run = runProgram(level, program);
  const walked = run.steps.slice(0, step);
  const at = walked[walked.length - 1]?.at || level.start;
  const running = status === "running";
  const last = levelNo === LEVELS.length - 1;

  useEffect(() => () => clearInterval(timer.current), []);
  // A long program scrolls: keep the line just written in view.
  useEffect(() => {
    if (code.current) code.current.scrollTop = code.current.scrollHeight;
  }, [program]);

  const reset = () => {
    clearInterval(timer.current);
    setStatus("idle");
    setStep(0);
  };
  const edit = (next) => {
    reset();
    setProgram(next);
  };
  const goTo = (n) => {
    edit([]);
    setLevelNo(n);
  };
  const play = () => {
    reset();
    setStatus("running");
    let i = 0;
    timer.current = setInterval(() => {
      i += 1;
      if (i <= run.steps.length) setStep(i);
      if (i >= run.steps.length) {
        clearInterval(timer.current);
        setStatus(run.end);
      }
    }, STEP_MS);
  };

  const message = status === "win" ? t(last ? "lab.done" : "lab.win") : status === "bump" ? t("lab.bump") : status === "short" ? t("lab.short") : t("lab.goal");

  return (
    <div className="lab board" role="group" aria-label={t("lab.title")}>
      <div className="lab-top">
        <p className={`lab-msg ${status}`} aria-live="polite">{message}</p>
        <div className="lab-levels" dir="ltr">
          {LEVELS.map((_, i) => (
            <button key={i} type="button" aria-label={t("lab.level", { n: i + 1 })} aria-pressed={i === levelNo} onClick={() => goTo(i)}>{i + 1}</button>
          ))}
        </div>
      </div>

      <div className="lab-grid" dir="ltr" aria-hidden="true" style={{ "--cols": COLS, "--rows": ROWS }}>
        {Array.from({ length: COLS * ROWS }, (_, i) => <i key={i} style={cell([i % COLS, Math.floor(i / COLS)])} />)}
        {[{ at: level.start }, ...walked].map((s, i) => <b key={i} className="lit" style={cell(s.at)} />)}
        {level.walls.map((w) => (
          <svg key={`${w}`} className="chip-part" style={cell(w)} viewBox="0 0 40 40">
            <path d="M11 6v28M20 6v28M29 6v28" /><rect x="6" y="11" width="28" height="18" rx="3" /><circle cx="12" cy="17" r="1.8" />
          </svg>
        ))}
        <svg className={`battery ${status === "win" ? "full" : ""}`} style={cell(level.goal)} viewBox="0 0 40 40">
          <rect x="15" y="4" width="10" height="5" rx="1.5" /><rect x="10" y="8" width="20" height="28" rx="4" /><path d="M22 13l-7 10h5l-2 8 7-10h-5z" />
        </svg>
        <div className="lab-bot" style={{ transform: `translate(${at[0] * 100}%, ${at[1] * 100}%)` }}>
          <Zaki key={status === "win" ? "win" : "on"} mood={MOODS[status]} />
        </div>
      </div>

      <div className="lab-desk" dir="ltr">
        <div className="lab-pad">
          {Object.keys(DIRS).map((dir) => {
            const Arrow = ARROWS[dir];
            return (
              <button key={dir} type="button" className={`key ${dir}`} disabled={running} aria-label={t(`lab.${dir}`)} onClick={() => edit(addMove(program, dir))}>
                <Arrow aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <ol className="lab-code" ref={code}>
          {program.length === 0 && <li className="note" dir="auto">{t("lab.empty")}</li>}
          {program.map((l, i) => (
            <li key={i}>
              <button type="button" disabled={running} aria-label={`${t("lab.remove")}: ${t(`lab.${l.dir}`)} ${l.n}`} className={running && walked[step - 1]?.line === i ? "now" : ""} onClick={() => edit(program.filter((_, j) => j !== i))}>
                <span>{buddy}.</span>{l.dir}(<em>{l.n}</em>);
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="lab-run">
        {status === "win" ? (
          last
            ? <Link className="btn signal" to="/courses">{t("home.cta")}</Link>
            : <button type="button" className="btn signal" onClick={() => goTo(levelNo + 1)}>{t("lab.next")}</button>
        ) : (
          <button type="button" className="btn signal" disabled={running || program.length === 0} onClick={play}>
            <Play aria-hidden="true" />{t("lab.run")}
          </button>
        )}
        <button type="button" className="btn on-board" disabled={program.length === 0} onClick={() => edit([])}>
          <RotateCcw aria-hidden="true" />{t("lab.clear")}
        </button>
      </div>
    </div>
  );
}

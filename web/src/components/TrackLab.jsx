import { useState } from "react";
import { useI18n } from "../i18n/I18nProvider";

const R = 58;
const shape = (n) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2 - (n % 2 ? 0 : Math.PI / n);
  return `${(80 + R * Math.cos(a)).toFixed(1)},${(75 + R * Math.sin(a)).toFixed(1)}`;
}).join(" ");

/** Blocks with one number to change: the pen draws whatever the loop says. */
export function LoopLab() {
  const { t } = useI18n();
  const [n, setN] = useState(4);
  return (
    <div className="tlab" dir="ltr">
      <div className="tlab-view">
        <div className="sample blocks" aria-hidden="true">
          <span className="b-start">when start clicked</span>
          <span className="b-loop">repeat <i>{n}</i></span>
          <span className="b-move">move <i>10</i> steps</span>
          <span className="b-turn">turn <i>{Math.round(360 / n)}</i> degrees</span>
        </div>
        <svg className="tlab-draw" viewBox="0 0 160 150" aria-hidden="true"><polygon key={n} points={shape(n)} pathLength="100" /></svg>
      </div>
      <label className="tlab-dial">
        <span className="sr-only">{t("lab.repeat")}</span>
        <code aria-hidden="true">repeat</code>
        <input type="range" min="3" max="10" value={n} onChange={(e) => setN(+e.target.value)} />
        <output className="num">{n}</output>
      </label>
    </div>
  );
}

/** An obstacle on a slider: the line of code that would run lights up. */
export function SensorLab() {
  const { t } = useI18n();
  const [cm, setCm] = useState(45);
  const near = cm < 20;
  return (
    <div className="tlab" dir="ltr">
      <div className="tlab-view">
        <pre className="sample code" aria-hidden="true">
          <span><b>int</b> cm = <em>{cm}</em>;</span>
          <span className={near ? "now" : ""}><b>if</b> (cm &lt; <em>20</em>)</span>
          <span className={near ? "now" : ""}>{"  turnLeft();"}</span>
          <span className={near ? "" : "now"}><b>else</b></span>
          <span className={near ? "" : "now"}>{"  moveForward();"}</span>
        </pre>
        <svg className={`tlab-draw sensor ${near ? "near" : ""}`} viewBox="0 0 160 150" aria-hidden="true">
          <g className="car"><rect x="10" y="60" width="34" height="30" rx="7" /><rect x="14" y="54" width="12" height="7" rx="2" /><rect x="14" y="89" width="12" height="7" rx="2" /><circle cx="39" cy="69" r="3" /><circle cx="39" cy="81" r="3" /></g>
          <path className="beam" d={`M50 75H${58 + cm * 1.35}`} />
          <rect className="wall" x={62 + cm * 1.35} y="42" width="9" height="66" rx="2" />
        </svg>
      </div>
      <label className="tlab-dial">
        <span className="sr-only">{t("lab.distance")}</span>
        <code aria-hidden="true">cm</code>
        <input type="range" min="5" max="60" value={cm} onChange={(e) => setCm(+e.target.value)} />
        <output className="num">{cm}</output>
      </label>
    </div>
  );
}

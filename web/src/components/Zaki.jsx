import { useId } from "react";
import { useBuddy } from "../lib/buddy";
import { HELD, WARDROBES } from "./ZakiOutfit";
import "../styles/zaki.css";

// Zaki's screen: every feeling is a few cyan lines. Drawn around (120, 92) in the 240 × 280 picture.
const line = { fill: "none", stroke: "currentColor", strokeWidth: 6, strokeLinecap: "round", strokeLinejoin: "round" };
const Eyes = ({ r = 7, h = 10 }) => (
  <g className="zk-blink" fill="currentColor">
    <ellipse cx="98" cy="86" rx={r} ry={h} />
    <ellipse cx="142" cy="86" rx={r} ry={h} />
  </g>
);
const HappyEyes = () => <path d="M88 90q10-13 20 0M132 90q10-13 20 0" {...line} />;

const FACES = {
  idle: <><Eyes /><path d="M108 107q12 9 24 0" {...line} /></>,
  hello: <><HappyEyes /><path d="M106 105q14 13 28 0" {...line} /></>,
  happy: <><HappyEyes /><path d="M106 104h28q-2 14-14 14t-14-14z" fill="currentColor" /></>,
  celebrate: <><path d="M88 80l13 7-13 7M152 80l-13 7 13 7" {...line} /><path d="M104 103h32q-2 17-16 17t-16-17z" fill="currentColor" /></>,
  thinking: (
    <>
      <g fill="currentColor"><ellipse cx="103" cy="80" rx="6" ry="7" /><ellipse cx="147" cy="80" rx="6" ry="7" /></g>
      <g className="zk-dots" fill="currentColor"><circle cx="105" cy="108" r="4" /><circle cx="120" cy="108" r="4" /><circle cx="135" cy="108" r="4" /></g>
    </>
  ),
  sad: <><path d="M85 74l17-8M155 74l-17-8" {...line} strokeWidth="5" /><Eyes r={6} h={7} /><path d="M108 113q12-10 24 0" {...line} /></>,
  confused: <><g fill="currentColor"><circle cx="98" cy="86" r="9" /><circle cx="142" cy="88" r="5" /></g><path d="M133 73q9-5 18 0" {...line} strokeWidth="5" /><path d="M106 109q5-6 10 0t10 0 8-2" {...line} strokeWidth="5" /></>,
  sleeping: <><path d="M88 88h20M132 88h20" {...line} /><circle cx="120" cy="108" r="4" fill="currentColor" /></>,
};

export const MOODS = Object.keys(FACES);

function Arm({ side, wear: { sleeve, cuff } }) {
  return (
    <g transform={side === "l" ? "translate(80 174)" : "translate(160 174)"}>
      <g className={`zk-arm zk-arm-${side}`}>
        <rect x="-8" y="2" width="16" height="30" rx="8" className="zk-shell" style={sleeve && { fill: sleeve, stroke: "none" }} />
        <rect x="-5" y="29" width="10" height="9" className="zk-joint" />
        {cuff && <><path d="M-8 20H8v15H-8z" fill={sleeve} /><rect x="-9" y="33" width="18" height="6" rx="3" fill={cuff} /></>}
        <path d="M-7 53a9 9 0 1 1 14 0" fill="none" className="zk-claw" />
        <circle r="8" className="zk-joint" style={cuff && { fill: sleeve }} />
      </g>
    </g>
  );
}

const BODY = "M120 150c29 0 45 20 45 45s-18 39-45 39-45-14-45-39 16-45 45-45z";

/** The logo's circuit ring around the flag. */
const Badge = ({ id }) => (
  <>
    <clipPath id={`${id}f`}><circle cx="120" cy="194" r="10" /></clipPath>
    <circle cx="120" cy="194" r="15" className="zk-ring" />
    <g clipPath={`url(#${id}f)`}>
      <path fill="#c8283c" d="M108 184h24v7h-24z" /><path fill="#fff" d="M108 191h24v6h-24z" /><path fill="#05080d" d="M108 197h24v8h-24z" />
    </g>
  </>
);

/** What makes Farida Farida: lashes, a blush, a bow and two bunches. */
const Bunches = () => (
  <g fill="#e58db2" stroke="#c9668f" strokeWidth="1.5">
    <path d="M46 104q-26 8-26 36 0 18 14 22 14-8 18-26 2-16 8-26zM194 104q26 8 26 36 0 18-14 22-14-8-18-26-2-16-8-26z" />
    <path d="M24 142q12 6 24-2M216 142q-12 6-24-2" fill="none" />
  </g>
);
const Lashes = () => (
  <g>
    <path d="M87 79l-8-5M91 74l-5-8M153 79l8-5M149 74l5-8" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    <g fill="#ff7fb0" opacity="0.55"><ellipse cx="82" cy="105" rx="8" ry="5" /><ellipse cx="158" cy="105" rx="8" ry="5" /></g>
  </g>
);
const Bow = () => (
  <g transform="translate(160 36) rotate(18)" fill="#ec5f99" stroke="#c43f78" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M0 0q-14-18-28-12-4 12 0 24Q-14 18 0 0zM0 0q14-18 28-12 4 12 0 24Q14 18 0 0z" /><circle r="7" />
  </g>
);

/** Zaki, the EGY STEM robot, or Farida (`who`; by default, the student's own). `head` shows only the head, for small places such as the chat header. */
export default function Zaki({ mood = "idle", head = false, outfit = "none", who, held = null, className = "", ...rest }) {
  const id = useId();
  const m = FACES[mood] ? mood : "idle";
  const chosen = useBuddy().buddy;
  const farida = (who || chosen) === "farida";
  const wear = WARDROBES[farida ? "farida" : "zaki"][outfit] || {};
  return (
    <svg className={`zaki zk-${m} ${farida ? "farida" : ""} ${className}`} viewBox={head ? "32 26 176 126" : "0 0 240 280"} aria-hidden="true" {...rest}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cfdce9" />
        </linearGradient>
      </defs>
      <g style={{ "--zk-fill": `url(#${id})` }}>
        {!head && <ellipse className="zk-shadow" cx="120" cy="266" rx="56" ry="7" />}
        <g className="zk-all">
          {!head && (
            <>
              <path className="zk-joint" d="M94 224h16v22H94zM130 224h16v22h-16z" />
              <path className="zk-shell zk-foot-l" d="M84 264v-8a17 17 0 0 1 34 0v8z" />
              <path className="zk-shell zk-foot-r" d="M122 264v-8a17 17 0 0 1 34 0v8z" />
              <rect className="zk-joint" x="106" y="138" width="28" height="18" />
              <path className="zk-shell" d={BODY} />
              {wear.body && <><clipPath id={`${id}b`}><path d={BODY} /></clipPath><g clipPath={`url(#${id}b)`}>{wear.body}</g></>}
              {wear.badge && <Badge id={id} />}
            </>
          )}
          {/* Clothes that hang past his body, still under his chin */}
          {!head && wear.over}
          {!head && wear.logo && <g transform="translate(143 192) scale(0.5) translate(-120 -194)"><Badge id={`${id}l`} /></g>}
          <g className="zk-head">
            {farida && !wear.back && <Bunches />}
            {wear.back}
            <rect className="zk-ear" x="38" y="68" width="24" height="46" rx="11" />
            <rect className="zk-ear" x="178" y="68" width="24" height="46" rx="11" />
            <rect className="zk-shell" x="50" y="32" width="140" height="114" rx="52" />
            <rect className="zk-visor" x="66" y="52" width="108" height="78" rx="32" />
            <g key={m} className="zk-face"><g className="zk-look">{farida && <Lashes />}{FACES[m]}</g></g>
            {farida && !wear.hat && !wear.back && <Bow />}
            {wear.hat}
          </g>
          {!head && <>{held === "laptop" && HELD.laptop}<Arm side="l" wear={wear} /><Arm side="r" wear={wear} />{held !== "laptop" && HELD[held]}</>}
        </g>
        {!head && m === "celebrate" && (
          <g className="zk-bits">
            <path className="b1" d="M34 60l-12 10 12 10M206 60l12 10-12 10" />
            <path className="b2" d="M58 14v14M51 21h14" />
            <path className="b3" d="M186 10v14M179 17h14" />
            <circle className="b2" cx="20" cy="112" r="5" /><circle className="b1" cx="222" cy="116" r="5" />
          </g>
        )}
        {!head && m === "confused" && <text className="zk-mark" x="196" y="40">?</text>}
        {!head && m === "sleeping" && <g className="zk-z"><text x="184" y="44">z</text><text x="202" y="26">z</text></g>}
      </g>
    </svg>
  );
}

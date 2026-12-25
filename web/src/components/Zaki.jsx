import { useId } from "react";
import { useBuddy } from "../lib/buddy";
import { HELD, WARDROBES } from "./ZakiOutfit";
import { HAIRS, readLook, tintsOf } from "./ZakiHair";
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
  shocked: (
    <>
      <path d="M86 67q10-7 20-2M154 67q-10-7-20-2" {...line} strokeWidth="5" />
      <g fill="none" stroke="currentColor" strokeWidth="5"><circle cx="98" cy="86" r="11" /><circle cx="142" cy="86" r="11" /></g>
      <g fill="currentColor"><circle cx="98" cy="86" r="4" /><circle cx="142" cy="86" r="4" /><ellipse cx="120" cy="113" rx="7" ry="9" /></g>
    </>
  ),
};

export const MOODS = Object.keys(FACES);

function Arm({ side, slim, wear: { sleeve, cuff } }) {
  const x = slim ? 36 : 40;
  return (
    <g transform={`translate(${side === "l" ? 120 - x : 120 + x} 174)${slim ? " scale(0.88 0.96)" : ""}`}>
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

// Farida is slimmer at the shoulders and has a rounder head and screen.
const BODIES = {
  zaki: "M120 150c29 0 45 20 45 45s-18 39-45 39-45-14-45-39 16-45 45-45z",
  farida: "M120 150c21 0 33 14 38 34 6 24 6 50-38 50s-44-26-38-50c5-20 17-34 38-34z",
};

/** His ears, or her small round headphones, which sit on her hair. */
const Ears = ({ round }) => [38, 178].map((x) => <rect key={x} className="zk-ear" x={x} y={round ? 76 : 68} width="24" height={round ? 32 : 46} rx={round ? 12 : 11} />);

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

/** Farida's face is a robot's screen, like Zaki's: glowing eyes with no pupils, two short lashes, a small smile and a blush. */
const GirlEyes = ({ ry = 11, look = 0 }) => (
  <g className="zk-blink" fill="currentColor">
    <ellipse cx={98 + look} cy={87 - look} rx="8" ry={ry} /><ellipse cx={142 + look} cy={87 - look} rx="8" ry={ry} />
  </g>
);
const smile = (d) => <path d={d} {...line} strokeWidth="4.5" />;
const GIRL_FACES = {
  ...FACES,
  idle: <><GirlEyes />{smile("M112 107q8 7 16 0")}</>,
  hello: <><HappyEyes />{smile("M110 105q10 9 20 0")}</>,
  happy: <><HappyEyes /><path d="M110 103h20q-1 12-10 12t-10-12z" fill="currentColor" /></>,
  thinking: <><GirlEyes look={5} /><g className="zk-dots" fill="currentColor"><circle cx="109" cy="110" r="3" /><circle cx="120" cy="110" r="3" /><circle cx="131" cy="110" r="3" /></g></>,
  sad: <><GirlEyes ry={10} />{smile("M88 71l12-4M152 71l-12-4")}{smile("M112 112q8-7 16 0")}</>,
};
const Lashes = () => (
  <>
    <path d="M89 79q-5-1-8-5M151 79q5-1 8-5M87 85q-5 0-8-2M153 85q5 0 8-2" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <g fill="#ff7fa8" opacity="0.6"><ellipse cx="84" cy="104" rx="7.5" ry="5" /><ellipse cx="156" cy="104" rx="7.5" ry="5" /></g>
  </>
);

/** Zaki, the EGY STEM robot, or Farida (`who`; by default, the student's own; `look` is her hair). `head` shows only the head, for small places such as the chat header. */
export default function Zaki({ mood = "idle", head = false, outfit = "none", who, held = null, look, dizzy = false, className = "", ...rest }) {
  const id = useId();
  const m = FACES[mood] ? mood : "idle";
  const mine = useBuddy();
  const farida = (who || mine.buddy) === "farida";
  const BODY = BODIES[farida ? "farida" : "zaki"];
  const { hair, tint } = readLook(look || mine.look);
  const style = farida ? HAIRS[hair] : {};
  const color = tintsOf(hair)[tint];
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
          {!wear.back && style.back && <g className="zk-head">{style.back(color)}</g>}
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
          {!head && !wear.back && style.under?.(color)}
          <g className="zk-head">
            {!wear.back && (!wear.hat || wear.open) && style.top?.(color)}
            {wear.back}
            {!farida && <Ears />}
            {style.hood ? style.hood(color) : <rect className="zk-shell" x="50" y="32" width="140" height="114" rx={farida ? 57 : 52} />}
            {farida ? <rect className="zk-visor" x="67" y="51" width="106" height="82" rx="41" /> : <rect className="zk-visor" x="66" y="52" width="108" height="78" rx="32" />}
            <g key={m} className="zk-face"><g className="zk-look">{farida && <Lashes />}{(farida ? GIRL_FACES : FACES)[m]}</g></g>
            {style.front?.(color)}
            {farida && !style.own && <Ears round />}
            {!(style.own && outfit === "gym") && wear.hat}
          </g>
          {!head && !wear.back && style.drape?.(color)}
          {!head && <>{held === "laptop" && HELD.laptop}<Arm side="l" slim={farida} wear={wear} /><Arm side="r" slim={farida} wear={wear} />{held !== "laptop" && HELD[held]}</>}
        </g>
        {!head && m === "celebrate" && (
          <g className="zk-bits">
            <path className="b1" d="M34 60l-12 10 12 10M206 60l12 10-12 10" />
            <path className="b2" d="M58 14v14M51 21h14" />
            <path className="b3" d="M186 10v14M179 17h14" />
            <circle className="b2" cx="20" cy="112" r="5" /><circle className="b1" cx="222" cy="116" r="5" />
          </g>
        )}
        {!head && dizzy && <g className="zk-stars">{[0, 120, 240].map((a) => <path key={a} transform={`rotate(${a} 120 26)`} d="M184 18l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" />)}</g>}
        {!head && m === "confused" && <text className="zk-mark" x="196" y="40">?</text>}
        {!head && m === "sleeping" && <g className="zk-z"><text x="184" y="44">z</text><text x="202" y="26">z</text></g>}
      </g>
    </svg>
  );
}

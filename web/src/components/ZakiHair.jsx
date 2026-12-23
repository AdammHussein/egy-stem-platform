/* eslint-disable react-refresh/only-export-components */
// Farida's hair, drawn over the 240 × 280 picture. `back` is behind all of her, `front` lies on it around the
// screen, `drape` falls over her shoulders, `under` lies on them below her chin, `hood` replaces her white head. `top` sticks up, so a hat hides it. c: { base, dark, light }.
export const TINTS = {
  brown: { base: "#5a3a2e", dark: "#3f271f", light: "#7d5443" },
  black: { base: "#2f2d3a", dark: "#1c1b24", light: "#4d4a5e" },
  caramel: { base: "#b0733f", dark: "#8a552a", light: "#cf965f" },
  pink: { base: "#e58db2", dark: "#c9668f", light: "#f5b7d0" },
};
const TIE = { fill: "#ec5f99", stroke: "#c43f78", strokeWidth: 1.5 };
const edge = (c) => ({ fill: c.base, stroke: c.dark, strokeWidth: 1.5, strokeLinejoin: "round" });
const strand = (c, w = 3) => ({ fill: "none", stroke: c.light, strokeWidth: w, strokeLinecap: "round" });

/** Hair on the head itself, parted on the left, with locks beside the screen. */
const Swept = ({ c }) => (
  <>
    <path d="M47 104C40 50 72 19 120 19s80 31 73 85c-9-2-14-8-16-18-2-15-9-26-22-33-22 8-46 5-63-9-15 9-25 23-28 42-2 10-8 16-17 18z" {...edge(c)} />
    <path d="M100 30q22 14 52 12M64 60q6-14 18-22M176 58q-5-10-13-16" {...strand(c)} />
  </>
);
/** A straight fringe. */
const Fringe = ({ c }) => (
  <>
    <path d="M47 104C40 50 72 19 120 19s80 31 73 85c-9-2-14-8-16-18-1-10-3-18-7-25q-50 9-100 0c-4 7-6 15-7 25-2 10-7 16-16 18z" {...edge(c)} />
    <path d="M97 34q-6 12-6 24M120 32v28M143 34q6 12 6 24" {...strand(c)} />
  </>
);
const Clip = ({ x, y, r = 0 }) => <path transform={`translate(${x} ${y}) rotate(${r})`} d="M0-9l2.6 5.6 6.1.7-4.5 4.2 1.2 6L0 3.5l-5.4 3 1.2-6-4.5-4.2 6.1-.7z" fill="#ffd166" stroke="#d9a02c" strokeWidth="1.2" strokeLinejoin="round" />;

const Bun = ({ c, x, flip }) => (
  <g transform={`translate(${x} 28) scale(${flip ? -1 : 1} 1)`}>
    <circle r="22" {...edge(c)} /><path d="M-11-6q10-12 20-2 6 9-4 15-10 3-10-6 1-5 6-4" {...strand(c)} />
    <path d="M-2 20q12 0 19-10" fill="none" stroke="#ec5f99" strokeWidth="6" strokeLinecap="round" />
  </g>
);
const Braid = ({ c, flip }) => (
  <g transform={flip ? "matrix(-1 0 0 1 240 0)" : undefined}>
    {[[48, 112, 13], [43, 127, 12.5], [47, 142, 12], [43, 156, 11], [46, 169, 10]].map(([x, y, r], i) => (
      <g key={y}><ellipse cx={x} cy={y} rx={r} ry={r * 0.86} transform={`rotate(${i % 2 ? -24 : 24} ${x} ${y})`} {...edge(c)} /><path d={`M${x - 5} ${y + (i % 2 ? 3 : -3)}l10 ${i % 2 ? -6 : 6}`} {...strand(c, 2.5)} /></g>
    ))}
    <path d="M39 182q-4 14 3 22 9-3 12-22z" {...edge(c)} /><rect x="37" y="176" width="18" height="8" rx="4" {...TIE} />
  </g>
);
const PUFFS = [[44, 132, 17], [36, 110, 19], [36, 84, 20], [46, 58, 21], [66, 36, 22], [92, 22, 22], [120, 17, 22], [148, 22, 22], [174, 36, 22], [194, 58, 21], [204, 84, 20], [204, 110, 19], [196, 132, 17]];
const CURLS = [[70, 60, 11], [84, 48, 13], [103, 43, 13], [122, 43, 12], [140, 44, 12], [157, 50, 12], [170, 61, 11]];

export const HAIRS = {
  buns: { top: (c) => <><Bun c={c} x={60} /><Bun c={c} x={180} flip /></>, front: (c) => <Fringe c={c} /> },
  braids: { front: (c) => <><Swept c={c} /><Clip x={158} y={44} r={14} /></>, drape: (c) => <><Braid c={c} /><Braid c={c} flip /></> },
  ponytail: {
    top: (c) => <><path d="M160 34c22-34 62-14 64 32 1 28-6 52-22 68-2-16-2-30-8-46-6-20-20-36-34-54z" {...edge(c)} /><path d="M182 30c18 8 26 30 23 60M174 36c14 10 22 24 26 44" {...strand(c)} /></>,
    front: (c) => <><Swept c={c} /><ellipse cx="167" cy="31" rx="8" ry="14" transform="rotate(-42 167 31)" {...TIE} /></>,
  },
  bob: {
    back: (c) => <><path d="M120 20c56 0 86 32 86 78 0 22 2 38-6 52-12 8-28 6-38-4H78c-10 10-26 12-38 4-8-14-6-30-6-52 0-46 30-78 86-78z" {...edge(c)} /><path d="M46 104q-3 22 2 36M194 104q3 22-2 36" {...strand(c)} /></>,
    front: (c) => <><Fringe c={c} /><Clip x={66} y={56} r={-16} /></>,
  },
  long: {
    back: (c) => <><path d="M120 20c56 0 86 32 86 80 0 40 10 66 2 104-14 10-30 8-40-2H72c-10 10-26 12-40 2-8-38 2-64 2-104 0-48 30-80 86-80z" {...edge(c)} /><path d="M45 118q-6 36-4 74M57 132q-5 32-4 62M195 118q6 36 4 74M183 132q5 32 4 62" {...strand(c)} /></>,
    front: (c) => <><Swept c={c} /><Clip x={158} y={44} r={14} /></>,
  },
  curly: {
    back: (c) => <>{PUFFS.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} {...edge(c)} />)}<ellipse cx="120" cy="88" rx="80" ry="66" fill={c.base} />{PUFFS.map(([x, y, r]) => <path key={`${x}+${y}`} d={`M${x - r * 0.45} ${y + 2}a${r * 0.45} ${r * 0.45} 0 1 1 ${r * 0.7} ${r * 0.3}`} {...strand(c, 2.5)} />)}</>,
    front: (c) => (
      <>
        {CURLS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} {...edge(c)} />)}<path d="M58 62Q66 26 120 24t62 38q-20-16-62-16T58 62z" fill={c.base} />
        {CURLS.map(([x, y, r]) => <path key={-x} d={`M${x - r * 0.4} ${y + 2}a${r * 0.42} ${r * 0.42} 0 1 1 ${r * 0.7} ${r * 0.2}`} {...strand(c, 2.2)} />)}
        <path d="M54 70Q66 24 120 22t66 48" fill="none" stroke="#ec5f99" strokeWidth="9" strokeLinecap="round" />
      </>
    ),
  },
  // A thin scarf: `hood` takes the place of her white head, so only a narrow band shows around the screen.
  // Then a snug wrap at the neck, one long end and one short one that leaves the logo clear.
  hijab: {
    own: true,
    hood: (c) => <><path d="M120 31c40 0 67 24 67 61 0 26-15 45-37 54H90c-22-9-37-28-37-54 0-37 27-61 67-61z" {...edge(c)} /><path d="M98 41q10-4 22-4M60 88q1-19 13-31" {...strand(c)} /></>,
    drape: (c) => (
      <>
        <path d="M90 156c-6 18-9 38-10 62 8 4 17 4 25 1 0-20 3-38 9-56z" {...edge(c)} />
        <path d="M134 160c5 8 7 15 7 23 7 1 14 0 20-3-1-10-5-19-11-27z" {...edge(c)} />
        <path d="M84 137c20 10 52 10 72 0 7 8 7 19-1 26-20 9-50 9-70 0-8-7-8-18-1-26z" {...edge(c)} />
        <path d="M88 150q32 13 64 1M96 160q22 6 40 2M95 172q-4 18-5 38" fill="none" stroke={c.dark} strokeWidth="2.5" strokeLinecap="round" />
      </>
    ),
  },
  // A fuller scarf: a wide band with an inner one, a fold crossing under the chin, and cloth over the shoulders.
  hijabWide: {
    own: true,
    hood: (c) => <><path d="M120 22c46 0 74 26 75 68 1 32-11 54-32 71H77c-21-17-33-39-32-71 1-42 29-68 75-68z" {...edge(c)} /><path d="M62 84q4-40 58-40t58 40" fill="none" stroke={c.dark} strokeWidth="8" opacity="0.55" /><path d="M84 38q14-9 36-9M54 88q-1-18 9-32M168 40q16 16 17 42" {...strand(c, 2.5)} /></>,
    front: (c) => (
      <>
        <path d="M194 98c-6 24-34 38-74 39-30 1-53-7-69-20 6 30 28 47 63 49 44 1 79-26 80-68z" {...edge(c)} />
        <path d="M182 123q-22 25-62 27M70 139q20 16 48 18" {...strand(c, 2.5)} />
        <Clip x={184} y={105} r={12} />
      </>
    ),
    under: (c) => (
      <>
        <path d="M78 144c-11 8-17 20-14 29 16 9 96 9 112 0 3-9-3-21-14-29z" {...edge(c)} />
        <path d="M82 152c-14 14-18 32-15 58 7 4 16 4 24 1-3-24 2-38 17-50z" {...edge(c)} />
        <path d="M85 168q-10 18-9 40M116 174q30 1 50-7" {...strand(c, 2.5)} />
      </>
    ),
  },
};
/** The scarf has its own colours: it's cloth, not hair. */
export const SCARVES = {
  beige: { base: "#c9a68a", dark: "#8f6d54", light: "#dfc4ae" },
  lavender: { base: "#c9a7e6", dark: "#9b76c2", light: "#e4d0f5" },
  cream: { base: "#f3e6d3", dark: "#cbb291", light: "#fffaf2" },
  sky: { base: "#9cc9ee", dark: "#6a9fcb", light: "#cde5f8" },
  navy: { base: "#3a4d74", dark: "#26355a", light: "#5d739e" },
};
/** The colours one style comes in. */
export const tintsOf = (hair) => (HAIRS[hair].own ? SCARVES : TINTS);
/** "hijab-navy" → { hair, tint }. Anything unknown becomes the first style or its first colour. */
export function readLook(look) {
  const [h, c] = String(look || "").split("-");
  const hair = Object.hasOwn(HAIRS, h) ? h : "buns";
  const tints = tintsOf(hair);
  return { hair, tint: Object.hasOwn(tints, c) ? c : Object.keys(tints)[0] };
}

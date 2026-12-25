/* eslint-disable react-refresh/only-export-components */
import { FEET, FUN_HATS, MORE, dots } from "./ZakiMoreOutfits";

// Zaki's and Farida's wardrobes, drawn over the 240 × 280 picture. `body` is clipped to the round body, `over`
// hangs outside it, `back` is behind the head and `hat` on it. `cuff` makes a sleeve full length.
const SPOTS = [[92, 176], [110, 166], [134, 170], [150, 186], [100, 200], [122, 190], [142, 210], [116, 220], [88, 212]];
const Beanie = ({ fill, band }) => (
  <g>
    <circle cx="120" cy="10" r="9" fill={band} />
    <path d="M66 50c0-26 22-38 54-38s54 12 54 38z" fill={fill} />
    <rect x="60" y="42" width="120" height="14" rx="7" fill={band} />
  </g>
);

const Joggers = ({ fill, line }) => (
  <>
    <path d="M79 208h82q5 18-2 38h-35l-4-12-4 12H81q-7-20-2-38z" fill={fill} />
    <path d="M79 208h82l1 7H78zM81 244h35v6H83zM124 244h35l-2 6h-33z" fill={line} />
    <path d="M114 212v14M126 212v12" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
  </>
);
const Skirt = ({ fill, line }) => (
  <>
    <path d="M92 230h20v18H92zM128 230h20v18h-20z" fill="#59636f" />
    <path d="M80 206h80l16 34q-56 10-112 0z" fill={fill} />
    <path d="M80 206h80l3 7H77z" fill={line} />
    <path d="M96 214l-8 28M112 214l-3 31M128 214l3 31M144 214l8 28" stroke={line} strokeWidth="2.5" strokeLinecap="round" />
  </>
);
/** The STEM student uniform: a full-sleeve polo with the logo on the chest. */
const polo = (fill, line, Bottom, bottom, bottomLine) => ({
  sleeve: fill, cuff: line, logo: true,
  body: <><path fill={fill} d="M70 146h100v92H70z" /><path d="M120 164v26" stroke={line} strokeWidth="9" />{dots([[120, 172], [120, 182]], "#fff", 2)}</>,
  over: <><Bottom fill={bottom} line={bottomLine} /><path d="M99 151l21 12-14 13q-9-8-7-25zM141 151l-21 12 14 13q9-8 7-25z" fill="#fff" stroke={line} strokeWidth="2" strokeLinejoin="round" /></>,
});
const hoodie = (fill, dark) => ({
  badge: true, sleeve: fill, cuff: dark,
  body: <><path fill={fill} d="M70 146h100v92H70z" /><path fill={dark} d="M94 214h52l-8 22h-36z" /></>,
  over: <path d="M108 156v18M132 156v18" stroke="#fff" strokeWidth="3" strokeLinecap="round" />,
});
const pajamas = (fill, cap) => ({
  sleeve: fill,
  body: <><path fill={fill} d="M70 146h100v92H70z" />{dots(SPOTS, "#fff", 3.5)}</>,
  hat: <><path d="M68 48c4-26 26-38 56-36 34 2 62 16 76 46-18-14-30-16-40-14 6 2 10 4 12 8z" fill={cap} /><rect x="60" y="42" width="120" height="13" rx="6.5" fill="#fff" /><circle cx="201" cy="62" r="9" fill="#fff" /></>,
});
const galabeya = (fill, edge, stitch) => ({
  sleeve: fill, cuff: stitch,
  over: (
    <>
      <path d="M86 166q34-22 68 0l16 84q-50 12-100 0z" fill={fill} stroke={edge} strokeWidth="1.5" />
      <path d="M120 156v34M106 157q14 14 28 0" fill="none" stroke={stitch} strokeWidth="3" strokeLinecap="round" />
      <path d="M96 200l-6 46M144 200l6 46" stroke={edge} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M73 243q47 10 94 0" fill="none" stroke={stitch} strokeWidth="3" />
    </>
  ),
});
const coat = (fill, dark, scarf, hat) => ({
  sleeve: fill, cuff: dark,
  over: (
    <>
      <path d="M82 164q38-20 76 0l10 78q-48 10-96 0z" fill={fill} stroke={dark} strokeWidth="1.5" /><path d="M120 168v76" stroke={dark} strokeWidth="3" />
      {dots([[130, 188], [130, 206], [130, 224]], "#e3b341", 3.5)}
      <rect x="88" y="148" width="64" height="15" rx="7.5" fill={scarf} /><path d="M98 156h16v32H98z" fill={scarf} /><path d="M98 180h16" stroke="#fff" strokeWidth="3" />
    </>
  ),
  hat: <Beanie fill={hat} band="#fff" />,
});
const raincoat = (fill, dark, boots) => ({
  sleeve: fill, cuff: dark,
  back: <path d="M36 92c0-48 34-72 84-72s84 24 84 72-34 66-84 66-84-18-84-66z" fill={fill} stroke={dark} strokeWidth="1.5" />,
  over: (
    <>
      <path d="M84 164q36-18 72 0l10 74q-46 10-92 0z" fill={fill} stroke={dark} strokeWidth="1.5" /><path d="M120 162v80" stroke={dark} strokeWidth="2.5" />
      <path d="M113 180h14M113 200h14M113 220h14" stroke="#5b3a14" strokeWidth="4" strokeLinecap="round" /><path d={FEET} fill={boots} />
    </>
  ),
});
const jersey = {
  sleeve: "#c8283c",
  body: <><path fill="#c8283c" d="M70 146h100v70H70z" /><path fill="#fff" d="M70 214h100v26H70z" /><path fill="#10151d" d="M70 211h100v4H70z" /></>,
  over: <text x="120" y="205" textAnchor="middle" fill="#fff" style={{ font: "600 32px var(--font)" }}>10</text>,
};

const zaki = {
  none: { badge: true },
  stem: polo("#a9d4f5", "#6fa9d6", Joggers, "#1f3558", "#152643"),
  hoodie: hoodie("#2a6fb5", "#1f568f"),
  suit: {
    sleeve: "#24344f", cuff: "#fff",
    body: (
      <>
        <path fill="#24344f" d="M70 146h100v92H70z" /><path fill="#fff" d="M100 146h40l-20 54z" />
        <path fill="#c8283c" d="M115 158h10l4 26-9 12-9-12z" /><path d="M99 148l21 54 21-54" fill="none" stroke="#172338" strokeWidth="4" />
        {dots([[120, 212], [120, 224]], "#e3b341", 3)}
      </>
    ),
  },
  gym: {
    badge: true,
    body: <><path fill="#e8773a" d="M92 146h12v20h32v-20h12v70H70v-40z" /><path fill="#24344f" d="M70 216h100v24H70z" /></>,
    hat: <path d="M61 52q59-16 118 0" fill="none" stroke="#e8773a" strokeWidth="10" />,
  },
  pajamas: pajamas("#a9cdf0", "#7fb0e0"),
  galabeya: galabeya("#efe6d4", "#d9ccb0", "#b09a6a"),
  jersey,
  coat: coat("#3b4d6b", "#2b3a53", "#c8283c", "#c8283c"),
  raincoat: raincoat("#f0b92d", "#d09c18", "#3f8f5a"),
  beach: {
    badge: true, sleeve: "#17a08c",
    body: <><path fill="#17a08c" d="M70 146h34l-6 92H70zM136 146h34v92h-28z" /><path fill="#e8773a" d="M70 218h100v24H70z" />{dots([[84, 180], [90, 204], [154, 178], [150, 202]], "#ffe08a", 4.5)}</>,
    hat: <path d="M74 38h38a4 4 0 0 1 4 4q-2 16-20 16T72 42zM168 38h-38a4 4 0 0 0-4 4q2 16 20 16t24-16zM110 40h20" fill="#10151d" stroke="#10151d" strokeWidth="3" />,
  },
};

const farida = {
  none: { badge: true },
  stem: polo("#f8b4cf", "#dc7ba4", Joggers, "#8b95a3", "#6f7987"),
  stemSkirt: polo("#f8b4cf", "#dc7ba4", Skirt, "#98a2b0", "#76808e"),
  hoodie: hoodie("#a58bd6", "#8468b8"),
  overalls: {
    sleeve: "#f6cf5f", cuff: "#fff",
    body: <><path fill="#f6cf5f" d="M70 146h100v92H70z" /><path d="M100 146v32M140 146v32" stroke="#4f7fb8" strokeWidth="9" /></>,
    over: <><Joggers fill="#4f7fb8" line="#3c6699" /><path d="M94 174h52v38H94z" fill="#4f7fb8" /><path d="M108 188h24v12q-12 8-24 0z" fill="#3c6699" />{dots([[100, 179], [140, 179]], "#e3b341", 3.5)}</>,
  },
  dress: {
    sleeve: "#8e6fc4", cuff: "#e9ddfa",
    body: <path fill="#8e6fc4" d="M70 146h100v92H70z" />,
    over: (
      <>
        <path d="M84 200q36-8 72 0l20 44q-56 12-112 0z" fill="#8e6fc4" /><path d="M66 239q54 12 108 0l2 5q-56 12-112 0z" fill="#e9ddfa" />
        <path d="M82 198q38-8 76 0v8q-38-8-76 0z" fill="#f8b4cf" /><path d="M120 202l-13-8v16zM120 202l13-8v16z" fill="#f8b4cf" stroke="#dc7ba4" strokeWidth="1.5" />
        {dots([[94, 222], [112, 230], [134, 226], [150, 234], [102, 178], [138, 178]], "#ffe9a8", 2.5)}
      </>
    ),
  },
  gym: {
    badge: true, sleeve: "#e05f97", cuff: "#fff",
    body: <><path fill="#e05f97" d="M70 146h100v70H70z" /><path fill="#3a3350" d="M70 214h100v26H70z" /></>,
    hat: <path d="M61 52q59-16 118 0" fill="none" stroke="#e05f97" strokeWidth="10" />,
  },
  pajamas: pajamas("#f9c6da", "#e58db2"),
  galabeya: galabeya("#2f8f94", "#24767a", "#f1cf7a"),
  jersey,
  coat: coat("#e07fa6", "#bb5c83", "#fdf1f6", "#c9557f"),
  raincoat: raincoat("#f48fb5", "#d2668f", "#8468b8"),
  beach: {
    sleeve: "#ffd98a",
    body: <path fill="#ffd98a" d="M70 146h100v92H70z" />,
    over: <><path d="M82 198h76l16 42q-54 10-108 0z" fill="#ffd98a" /><path d="M80 200h80" stroke="#ef8a6b" strokeWidth="6" />{dots([[92, 182], [146, 180], [120, 174], [94, 224], [120, 230], [146, 222]], "#ef8a6b", 4.5)}</>,
    hat: <><ellipse cx="120" cy="42" rx="88" ry="13" fill="#efd19a" /><path d="M74 40c0-26 18-36 46-36s46 10 46 36q-46 10-92 0z" fill="#f6deb0" /><path d="M74 32q46 10 92 0v8q-46 10-92 0z" fill="#e05f97" /></>,
  },
};

export const WARDROBES = {
  zaki: { ...zaki, ...MORE.zaki, party: { ...zaki.hoodie, hat: FUN_HATS.party("#0b5fd0", "#ffcf3f") }, cinema: { ...zaki.hoodie, hat: FUN_HATS.cinema() } },
  farida: { ...farida, ...MORE.farida, party: { ...farida.dress, hat: FUN_HATS.party("#e05f97", "#fff") }, cinema: { ...farida.hoodie, hat: FUN_HATS.cinema(), open: true } },
};

/** What the robot is holding. */
export const HELD = {
  coffee: (
    <g transform="translate(160 206)">
      <path className="zk-steam" d="M8-8q-4-6 0-11t0-10M18-8q-4-6 0-11t0-10" fill="none" stroke="#b7c6d8" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 4h6a6 6 0 0 1 0 14h-6" fill="none" stroke="#2c8fe0" strokeWidth="4" /><path d="M0 0h26v18a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6z" fill="#2c8fe0" />
    </g>
  ),
  laptop: <g><path d="M84 200h72a5 5 0 0 1 5 5v41H79v-41a5 5 0 0 1 5-5z" fill="#7d8fa6" /><path d="M66 246h108l6 10H60z" fill="#55667e" /><circle cx="120" cy="223" r="6" fill="#4cb3f5" /></g>,
  umbrella: <g><path d="M192 206V-6" stroke="#7d8fa6" strokeWidth="5" strokeLinecap="round" /><path d="M66 24C80-48 280-48 300 24q-19-14-39 0-19-14-39 0-19-14-39 0-19-14-39 0-19-14-39 0-19-14-39 0z" fill="#c8283c" /></g>,
};

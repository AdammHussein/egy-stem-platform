/* eslint-disable react-refresh/only-export-components */
// The bigger wardrobe: evening wear, Egyptian clothes, jobs and costumes. Same shape as in ZakiOutfit.jsx.
// `open` marks a hat that leaves the top of the head free, so Farida keeps her buns.
export const FEET = "M84 264v-8a17 17 0 0 1 34 0v8zM122 264v-8a17 17 0 0 1 34 0v8z";
const FILL = "M70 146h100v92H70z", LEGS = "M79 208h82q5 18-2 38h-35l-4-12-4 12H81q-7-20-2-38z";
const L = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" };
export const dots = (p, fill, r = 2.5) => p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill={fill} />);
const Feet = ({ c }) => <path d={FEET} fill={c} />;
const Legs = ({ c }) => <path d={LEGS} fill={c} />;
const Bow = ({ c, d, y = 158 }) => <path d={`M120 ${y}l-15-9v18zM120 ${y}l15-9v18z`} fill={c} stroke={d} strokeWidth="2" strokeLinejoin="round" />;
const HATS = {
  turban: (c = "#fff", d = "#c9d3df") => <><path d="M58 54C48 18 80 0 120 0s72 18 62 54q-62-20-124 0z" fill={c} stroke={d} strokeWidth="2" /><path d="M64 40Q110 4 172 24M60 50q56-34 118-14M84 14q40-6 84 18" {...L} stroke={d} strokeWidth="3.5" /></>,
  cap: (c = "#fff", d = "#c9a24a") => <><path d="M68 46c0-28 20-38 52-38s52 10 52 38q-52-14-104 0z" fill={c} stroke={d} strokeWidth="1.5" /><path d="M69 38q51-14 102 0" {...L} stroke={d} strokeWidth="3" strokeDasharray="5 5" /></>,
  chef: () => <><path d="M74 48V24C48 22 52-8 78-8c8-20 76-20 84 0 26 0 30 30 4 32v24q-46-10-92 0z" fill="#fff" stroke="#c9d3df" strokeWidth="2" /><path d="M74 34q46-10 92 0M100 6v18M140 6v18M120 2v20" {...L} stroke="#c9d3df" strokeWidth="3" /></>,
  hard: () => <><path d="M62 46c0-32 24-44 58-44s58 12 58 44z" fill="#ffcf3f" stroke="#c99a12" strokeWidth="2" /><path d="M108 3h24v40h-24z" fill="#ffe08a" /><rect x="50" y="40" width="140" height="12" rx="6" fill="#f0b92d" /></>,
  explorer: () => <><ellipse cx="120" cy="44" rx="88" ry="12" fill="#c79a5b" /><path d="M72 42c0-28 16-38 34-38 6 0 8 4 14 4s8-4 14-4c18 0 34 10 34 38q-48 10-96 0z" fill="#d9b071" /><path d="M72 32q48 10 96 0v9q-48 10-96 0z" fill="#7a4d22" /></>,
  party: (c, d) => <><path d="M88 34L120-28l32 62q-32 8-64 0z" fill={c} /><path d="M99 13l38-10M92 27l56-14" stroke={d} strokeWidth="6" /><circle cx="120" cy="-28" r="9" fill={d} /></>,
  tiara: () => <><path d="M82 34q38-14 76 0l-4-14-14 6-8-16-12-10-12 10-8 16-14-6z" fill="#ffe08a" stroke="#c99a12" strokeWidth="2" strokeLinejoin="round" />{dots([[120, 14], [104, 23], [136, 23]], "#ff8fb1", 3.5)}</>,
  flowers: () => <>{[[78, 34, "#ff8fb1"], [98, 25, "#ffcf3f"], [120, 21, "#fff"], [142, 25, "#ff8fb1"], [162, 34, "#ffcf3f"]].map(([x, y, c]) => <g key={x}>{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={x + 7 * Math.cos(a / 57.3)} cy={y + 7 * Math.sin(a / 57.3)} r="5.5" fill={c} />)}<circle cx={x} cy={y} r="4" fill="#d97706" /></g>)}</>,
  beret: (c = "#c8283c") => <><path d="M58 44C48 14 92 0 132 4s62 22 50 36q-60-16-124 4z" fill={c} /><path d="M124 4l4-12" {...L} stroke={c} strokeWidth="6" /></>,
  scout: () => <><path d="M66 48c0-30 22-40 54-40s54 10 54 40q-54-12-108 0z" fill="#3f7d58" /><path d="M66 48q54-14 108 0l14 10q-68-14-136 0z" fill="#2f6144" /><circle cx="120" cy="24" r="8" fill="#ffcf3f" /></>,
  dome: () => <><circle cx="120" cy="88" r="90" fill="#bfe6ff" fillOpacity=".2" stroke="#a9cbe8" strokeWidth="6" /><path d="M54 62q12-32 42-42" {...L} stroke="#fff" strokeWidth="8" opacity=".85" /></>,
  nemes: () => <><path d="M46 60C44 16 78 6 120 6s76 10 74 54l24 92-30 22-14-100q-54-34-108 0L52 174l-30-22z" fill="#f4c033" stroke="#b98a12" strokeWidth="2" /><path d="M36 100l24 8M31 118l26 10M27 138l27 14M204 100l-24 8M209 118l-26 10M213 138l-27 14M74 20l8 26M100 10l3 30M166 20l-8 26M140 10l-3 30" {...L} stroke="#0b5fd0" strokeWidth="8" /><path d="M120 42c-10-4-10-22 0-30 10 8 10 26 0 30z" fill="#0b7f70" stroke="#b98a12" strokeWidth="2" />{dots([[116, 20], [124, 20]], "#fff", 2)}</>,
  queen: () => <><path d="M52 58q68-34 136 0l-2 10q-66-30-132 0z" fill="#f4c033" stroke="#b98a12" strokeWidth="1.5" /><path d="M96 34C84 14 88-6 96-14c2 14 8 20 12 24M144 34c12-20 8-40 0-48-2 14-8 20-12 24" fill="#f4c033" stroke="#b98a12" strokeWidth="2" /><circle cx="120" cy="10" r="17" fill="#e8542f" stroke="#f4c033" strokeWidth="4" /></>,
  goggles: () => <><path d="M57 50l24-12M183 50l-24-12" stroke="#c2410c" strokeWidth="11" /><rect x="74" y="12" width="92" height="36" rx="17" fill="#8fd4f5" stroke="#ffcf3f" strokeWidth="7" /><path d="M92 34l10-10M106 36l14-14" {...L} stroke="#fff" strokeWidth="4" /></>,
  mask: (c) => <path d="M62 66q58-16 116 0l-4 40q-20 8-34-6h-40q-14 14-34 6z" fill="none" stroke={c} strokeWidth="9" strokeLinejoin="round" />,
  glasses3d: () => <g><path d="M60 84h120" stroke="#fff" strokeWidth="7" /><rect x="72" y="68" width="42" height="32" rx="7" fill="#e8475f" fillOpacity=".3" stroke="#fff" strokeWidth="6" /><rect x="126" y="68" width="42" height="32" rx="7" fill="#2c8fe0" fillOpacity=".3" stroke="#fff" strokeWidth="6" /></g>,
};
const tux = (c, d, tie) => ({ sleeve: c, cuff: "#fff", body: <><path fill={c} d={FILL} /><path fill="#fff" d="M98 146h44l-22 62z" /><path d="M96 146l24 62 24-62" {...L} stroke={d} strokeWidth="9" />{dots([[120, 180], [120, 192]], d, 2)}<path d="M136 186l14-4-1 10-12 3z" fill="#fff" /></>, over: <><Legs c="#161b26" /><Feet c="#0b0f18" /><Bow c={tie} d="#0b0f18" /></> });
const gown = (c, d, sash, spark = "#fff3c4") => ({ sleeve: c, cuff: sash, body: <path fill={c} d={FILL} />, over: <><path d="M88 196q32-9 64 0c8 26 24 44 38 62q-70 16-140 0c14-18 30-36 38-62z" fill={c} stroke={d} strokeWidth="1.5" /><path d="M106 210q-6 28-20 50M120 212v50M134 210q6 28 20 50" {...L} stroke={d} strokeWidth="3" opacity=".7" /><path d="M87 192q33-9 66 0v9q-33-9-66 0z" fill={sash} /><path d="M97 158q23 16 46 0" {...L} stroke={spark} strokeWidth="4" strokeDasharray="1 7" />{dots([[80, 240], [98, 226], [112, 246], [130, 230], [146, 248], [160, 236], [72, 254], [104, 176], [136, 178], [120, 184], [168, 254]], spark, 2.8)}</> });
const robe = (c, d, trim, extra) => ({ sleeve: c, cuff: d, over: <><path d="M86 164q34-22 68 0l20 92q-54 12-108 0z" fill={c} stroke={d} strokeWidth="1.5" /><path d="M120 156v40M104 156q16 16 32 0" {...L} stroke={trim} strokeWidth="4" /><path d="M94 200l-9 54M146 200l9 54M120 210v48" {...L} stroke={d} strokeWidth="2.5" /><path d="M68 249q52 12 104 0" {...L} stroke={trim} strokeWidth="4" />{extra}</> });
const flowers = (c1, c2) => [[92, 184], [146, 182], [84, 218], [108, 206], [136, 212], [158, 226], [98, 238], [126, 238], [148, 242], [76, 240]].map(([x, y], i) => <g key={i}>{[0, 90, 180, 270].map((a) => <circle key={a} cx={x + 3.6 * Math.cos(a / 57.3)} cy={y + 3.6 * Math.sin(a / 57.3)} r="3" fill={i % 2 ? c1 : c2} />)}<circle cx={x} cy={y} r="2" fill="#ffcf3f" /></g>);
const labCoat = (under) => ({ sleeve: "#fff", cuff: "#dbe5f0", over: <><Legs c="#33445c" /><path d="M82 164q38-20 76 0l11 74q-22 7-44 7l-5-60-5 60q-22 0-44-7z" fill="#fff" stroke="#b7c6d8" strokeWidth="2" /><path d="M100 154l20 40 20-40z" fill={under} /><path d="M98 153l22 42 22-42" {...L} stroke="#b7c6d8" strokeWidth="4" /><rect x="133" y="206" width="21" height="17" rx="3" fill="#eaf1f8" stroke="#b7c6d8" strokeWidth="2" /><path d="M139 206v-9M146 206v-7" {...L} stroke="#c8283c" strokeWidth="3" /></>, });
const chef = (n) => ({ sleeve: "#fff", cuff: n, body: <><path fill="#fff" d={FILL} />{dots([[108, 178], [108, 192], [132, 178], [132, 192]], n, 3)}</>, over: <><Legs c="#33445c" /><path d="M88 204h64l5 36q-37 8-74 0z" fill={n} /><path d="M98 150l22 14 22-14-6 18q-16 6-32 0z" fill={n} /></>, hat: HATS.chef() });
const astro = (c) => ({ sleeve: "#f3f6fa", cuff: c, body: <><path fill="#f3f6fa" d={FILL} /></>, over: <><Legs c="#dfe6ee" /><Feet c={c} /><path d="M80 206h80v8H80z" fill={c} /><rect x="99" y="172" width="42" height="28" rx="6" fill="#33445c" />{dots([[109, 181]], "#ff7f7f", 4)}{dots([[120, 181]], "#ffcf3f", 4)}{dots([[131, 181]], "#37c6b0", 4)}<path d="M106 192h28" stroke="#7fe3ff" strokeWidth="4" strokeLinecap="round" /></>, hat: HATS.dome() });
const collar = <><path d="M84 160q36 40 72 0l-6-10q-30 18-60 0z" fill="#f4c033" stroke="#b98a12" strokeWidth="2" /><path d="M90 164q30 28 60 0" {...L} stroke="#0b7f70" strokeWidth="5" strokeDasharray="6 5" /><path d="M94 158q26 18 52 0" {...L} stroke="#c8283c" strokeWidth="4" strokeDasharray="5 5" /></>;
const pharaoh = (queen) => ({ sleeve: queen ? "#fff" : undefined, cuff: queen ? "#f4c033" : undefined, over: <>{queen ? <path d="M88 170q32-10 64 0l14 86q-46 10-92 0z" fill="#fff" stroke="#d6dde6" strokeWidth="2" /> : <path d="M80 206h80l8 36q-48 9-96 0z" fill="#fff" stroke="#d6dde6" strokeWidth="2" />}<path d={queen ? "M85 196h70v11H85z" : "M79 202h82v11H79z"} fill="#f4c033" stroke="#b98a12" strokeWidth="1.5" /><path d={queen ? "M110 206h20l5 48h-30z" : "M108 212h24l4 32h-32z"} fill="#0b5fd0" stroke="#f4c033" strokeWidth="3" />{collar}</>, hat: queen ? HATS.queen() : HATS.nemes() });
const engineer = { sleeve: "#2f5f9e", cuff: "#234a7d", body: <path fill="#2f5f9e" d={FILL} />, over: <><Legs c="#24344f" /><path d="M84 160q10-8 20-10l6 58H78q0-26 6-48zM156 160q-10-8-20-10l-6 58h32q0-26-6-48z" fill="#ff8a2b" /><path d="M80 186h28M132 186h28M79 198h29M132 198h29" stroke="#f4ffb0" strokeWidth="6" /><path d="M78 206h84v9H78z" fill="#7a4d22" /></>, hat: HATS.hard() };
const explorer = { sleeve: "#d9b98a", cuff: "#b9935c", body: <path fill="#d9b98a" d={FILL} />, over: <><Legs c="#8a6a3e" /><path d="M98 150l22 14 22-14-4 20q-18 8-36 0z" fill="#c8283c" /><rect x="88" y="184" width="22" height="17" rx="3" fill="#c79a5b" /><rect x="130" y="184" width="22" height="17" rx="3" fill="#c79a5b" /><path d="M78 206h84v8H78z" fill="#5b3a14" /></>, hat: HATS.explorer() };
const scout = { sleeve: "#5e9c78", cuff: "#3f7d58", body: <path fill="#5e9c78" d={FILL} />, over: <><Legs c="#5b4a33" /><path d="M96 150l24 18 24-18 2 10-20 22 6 16h-24l6-16-20-22z" fill="#ffcf3f" stroke="#c99a12" strokeWidth="1.5" />{dots([[92, 188], [92, 198]], "#fff", 3)}</>, hat: HATS.scout() };
const doctor = (c, d) => ({ ...labCoat(c), over: <>{labCoat(c).over}<path d="M104 154q-4 34 10 40M136 154q4 22-4 30" {...L} stroke="#33445c" strokeWidth="4" /><circle cx="131" cy="188" r="6" fill={d} stroke="#33445c" strokeWidth="3" /></> });
const hero = (c, d, letter) => ({ sleeve: c, cuff: d, body: <path fill={c} d={FILL} />, over: <><Legs c={c} /><Feet c={d} /><path d="M78 206h84v9H78z" fill="#ffcf3f" /><path d="M100 172h40l6 12-26 22-26-22z" fill="#ffcf3f" stroke={d} strokeWidth="3" /><path d={letter} {...L} stroke={d} strokeWidth="4.5" /></> });
const artist = (c) => ({ sleeve: c, cuff: "#fff", body: <><path fill={c} d={FILL} /><path d="M70 170h100M70 186h100M70 202h100" stroke="#fff" strokeWidth="6" /></>, over: <><Legs c="#33445c" /><path d="M96 172h48v28l12 40q-36 8-72 0l12-40z" fill="#f6e3c0" stroke="#cbb07a" strokeWidth="1.5" /><path d="M96 174l-8-20M144 174l8-20" stroke="#cbb07a" strokeWidth="4" />{dots([[104, 212]], "#c8283c", 5)}{dots([[122, 224]], "#0b5fd0", 6)}{dots([[138, 208]], "#37c6b0", 5)}{dots([[110, 232]], "#ffcf3f", 4)}</>, hat: HATS.beret() });
const rock = (c) => ({ sleeve: "#20242c", cuff: "#c6d0db", body: <><path fill="#20242c" d={FILL} /><path fill={c} d="M102 146h36l-4 70h-28z" /><path d="M124 162l-12 20h10l-6 18 16-24h-10l8-14z" fill="#ffcf3f" /></>, over: <><Legs c="#3a4860" />{dots([[86, 176], [84, 188], [154, 176], [156, 188]], "#c6d0db", 2.5)}</> });
const diver = (c) => ({ sleeve: "#20303f", cuff: c, body: <><path fill="#20303f" d={FILL} /><path d="M92 146v92M148 146v92" stroke={c} strokeWidth="8" /></>, over: <><Legs c="#20303f" /><path d="M62 264q8-16 26-16h30v16zM178 264q-8-16-26-16h-30v16z" fill={c} /></>, hat: <><rect x="60" y="46" width="120" height="92" rx="42" fill="#9fe3ff" fillOpacity=".14" stroke={c} strokeWidth="9" /><path d="M186 120V22" {...L} stroke={c} strokeWidth="9" /><path d="M186 26V14" {...L} stroke="#fff" strokeWidth="9" /></> });
const sweater = (c, d) => ({ sleeve: c, cuff: d, body: <><path fill={c} d={FILL} /><path d="M70 186l10-9 10 9 10-9 10 9 10-9 10 9 10-9 10 9 10-9 10 9M70 202l10-9 10 9 10-9 10 9 10-9 10 9 10-9 10 9 10-9 10 9" {...L} stroke="#fff" strokeWidth="4" /></>, over: <><Legs c="#33445c" /><rect x="98" y="148" width="44" height="12" rx="6" fill={d} /></> });
const detective = { sleeve: "#6b4a32", cuff: "#4d3422", over: <><path d="M82 164q38-20 76 0l11 78q-49 10-98 0z" fill="#8a6244" stroke="#5f4029" strokeWidth="2" /><path d="M98 152l22 28 22-28M120 182v62" {...L} stroke="#5f4029" strokeWidth="4" /><path d="M76 206h88v9H76z" fill="#4d3422" /><rect x="112" y="203" width="16" height="15" rx="3" fill="none" stroke="#ffcf3f" strokeWidth="4" /></>, hat: <><ellipse cx="120" cy="44" rx="82" ry="10" fill="#5f4029" /><path d="M74 42c2-26 16-36 46-36s44 10 46 36q-46 9-92 0z" fill="#8a6244" /><path d="M74 33q46 9 92 0v8q-46 9-92 0z" fill="#2f1f14" /></> };

/** Worn with an outfit from the first wardrobe. */
export const FUN_HATS = { party: HATS.party, cinema: HATS.glasses3d };

export const MORE = {
  zaki: {
    sweater: sweater("#0b7f70", "#075c51"),
    tux: tux("#1d2433", "#0c111c", "#0c111c"),
    tuxRed: tux("#7d1f35", "#4f0f1f", "#0c111c"),
    tuxWhite: tux("#f6f1e6", "#1d2433", "#c8283c"),
    farm: { ...robe("#8fbfe6", "#5f93bf", "#fff"), hat: HATS.turban() },
    saidi: { ...robe("#6b4a32", "#4d3422", "#d9b071", <path d="M88 152q-14 40-10 72l16 2q-4-40 8-72z" fill="#f3e6d3" stroke="#cbb291" strokeWidth="1.5" />), hat: HATS.turban("#f3e6d3", "#cbb291") },
    olive: { ...robe("#7f9a5a", "#5f7840", "#f3e6d3"), hat: HATS.turban() },
    eid: { ...robe("#fff", "#ccd6e2", "#c9a24a"), hat: HATS.cap() },
    pharaoh: pharaoh(false),
    engineer,
    lab: { ...labCoat("#8fc3ee"), hat: HATS.goggles() },
    doctor: doctor("#37a89a", "#c6d0db"),
    chef: chef("#c8283c"),
    artist: artist("#0b5fd0"),
    astro: astro("#2c8fe0"),
    explorer,
    scout,
    detective,
    diver: diver("#ffcf3f"),
    hero: { ...hero("#0b5fd0", "#c8283c", "M112 180h16l-16 14h16"), hat: HATS.mask("#c8283c") },
    rock: rock("#c8283c"),
  },
  farida: {
    sweater: sweater("#c9557f", "#963a5b"),
    gold: gown("#e0a92e", "#a87812", "#fff3c4"),
    emerald: gown("#0f7a60", "#075040", "#f4c033", "#ffe9a8"),
    rose: gown("#d9588a", "#a83562", "#ffd7e6"),
    night: gown("#26356b", "#161f45", "#c9a7e6", "#dfe8ff"),
    ruby: gown("#b3203a", "#7a0f24", "#ffcf3f", "#ffe9a8"),
    princess: { ...gown("#8e6fc4", "#6b4ea3", "#ffd7e6"), hat: HATS.tiara(), open: true },
    farm: { ...robe("#f6d3de", "#d99ab0", "#c9557f", flowers("#e05f97", "#fff")), hat: HATS.flowers(), open: true },
    floral: robe("#2f8f94", "#1f6b70", "#f1cf7a", flowers("#ffd7e6", "#f1cf7a")),
    floralRed: robe("#c2414f", "#8f2836", "#ffe08a", flowers("#ffe9a8", "#fff")),
    abaya: robe("#26305a", "#171e3d", "#e3b341", flowers("#e3b341", "#c9a7e6")),
    eid: robe("#fff", "#dccfe8", "#a58bd6", flowers("#c9a7e6", "#f8b4cf")),
    pharaoh: pharaoh(true),
    engineer,
    lab: labCoat("#f8b4cf"),
    doctor: doctor("#e58db2", "#c6d0db"),
    chef: chef("#e05f97"),
    artist: { ...artist("#d9588a"), hat: HATS.beret("#5b2a86") },
    astro: astro("#e05f97"),
    explorer,
    scout,
    detective,
    diver: diver("#ff7fa8"),
    hero: { ...hero("#d6336c", "#5b2a86", "M129 180h-15v14M114 187h11"), hat: HATS.mask("#5b2a86"), open: true },
    rock: rock("#a21caf"),
  },
};

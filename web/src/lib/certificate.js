// Course certificates, drawn in the browser: no paid service, and no student name leaves for another site.
const W = 2000;
const H = 1414;
const DEEP = "#363b59";
const SKY = "#00aeef";
const LINES = "#cfdde2";
const HEAD = '"Readex Pro Variable", "IBM Plex Sans Arabic", "Segoe UI", sans-serif';

const picture = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = fail;
  img.src = src;
});

// The circuit lines behind the team's own certificates: [points..., end]. A ring closes each one.
const TRACES = [
  [[104, 0], [104, 85], [212, 200], [212, 420]], [[348, 60], [348, 200], [440, 300]], [[0, 880], [64, 815], [64, 470], [180, 340]], [[330, 200], [330, 520], [420, 620], [420, 760]],
  [[104, 340], [104, 980]], [[330, 1040], [330, 1130], [390, 1250], [390, 1414]], [[540, 880], [640, 1000], [640, 1150]], [[216, 1414], [216, 1230], [300, 1150]],
  [[660, 72], [790, 72], [910, 190], [1060, 190]], [[660, 300], [710, 300], [1030, 300], [1140, 400], [1300, 400]], [[2000, 30], [1770, 185]], [[2000, 170], [1960, 170], [1860, 265], [1700, 265]],
  [[2000, 495], [1750, 495], [1600, 345], [1320, 345]], [[1040, 72], [1650, 72]], [[660, 940], [735, 940], [830, 1058], [1000, 1058], [1060, 1106], [1320, 1106], [1385, 1035]], [[845, 1020], [990, 1020], [1070, 1125], [1280, 1125]],
  [[2000, 620], [1900, 620], [1840, 560], [1800, 540]], [[1440, 450], [1800, 450]],
];
function circuit(c) {
  c.save();
  c.strokeStyle = LINES;
  c.fillStyle = LINES;
  c.lineWidth = 3;
  for (const points of TRACES) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    const [x, y] = points.at(-1);
    c.beginPath(); c.arc(x, y, 12, 0, 7); c.stroke();
    c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill();
  }
  for (const [x, y, n, h] of [[1525, 32, 9, 28], [1050, 432, 9, 28], [770, 990, 7, 32], [30, 1230, 1, 28]]) {
    for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(x + i * 38, y); c.lineTo(x + 18 + i * 38, y); c.lineTo(x + 18 + h + i * 38, y - h); c.lineTo(x + h + i * 38, y - h); c.fill(); }
  }
  c.restore();
}

/** Draws one certificate in the look of the team's own design. { name, course, code, date } are ready to print. Returns a canvas. */
export async function drawCertificate({ name, course, code, date }) {
  await Promise.all([400, 600].map((w) => document.fonts.load(`${w} 40px "Readex Pro Variable"`, "Aأ")));
  const [logo, badges] = await Promise.all(["logo-wide.png", "stem-badges-dark.webp"].map((f) => picture(import.meta.env.BASE_URL + f)));
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, W, H);
  circuit(c);
  // The logos stand on their side in the left column, as on the printed certificate
  const upright = (img, x, bottom, length) => {
    c.save();
    c.translate(x, bottom);
    c.rotate(-Math.PI / 2);
    c.drawImage(img, 0, 0, length, (length * img.height) / img.width);
    c.restore();
  };
  upright(logo, 110, 1290, 1130);
  upright(badges, 385, 1130, 880);
  const shade = c.createLinearGradient(640, 0, 668, 0);
  shade.addColorStop(0, DEEP); shade.addColorStop(0.45, DEEP); shade.addColorStop(1, "rgba(54,59,89,0)");
  c.fillStyle = shade;
  c.fillRect(652, 0, 16, H);

  const X = 742;
  const line = (text, y, size, weight, color, { narrow = 1, max = 1190, font = HEAD, italic = "" } = {}) => {
    let s = size;
    do c.font = `${italic} ${weight} ${s}px ${font}`; while (c.measureText(text).width * narrow > max && --s > 24);
    c.save();
    c.translate(X, y);
    c.scale(narrow, 1);
    c.fillStyle = color;
    c.fillText(text, 0, 0);
    c.restore();
  };
  c.textAlign = "left";
  line("CERTIFICATE", 262, 196, 700, DEEP, { narrow: 0.68 });
  line("OF APPRECIATION", 396, 84, 700, SKY, { narrow: 0.68 });
  line("This is to certify that", 480, 38, 600, DEEP);
  // Arabic names have no slanted letters
  line(name, 690, 138, 400, DEEP, /[\u0600-\u06ff]/.test(name) ? {} : { font: '"Segoe Script", "Brush Script MT", "Snell Roundhand", Georgia, serif', italic: "italic" });
  line("has successfully completed training in EGY STEM", 830, 42, 400, "#2b2f3a");
  line("robotics and programming course", 890, 42, 400, "#2b2f3a");
  line(course, 965, 56, 600, "#2b2f3a");
  c.textAlign = "right";
  c.fillStyle = DEEP;
  c.font = `600 40px ${HEAD}`;
  c.fillText(date, 1900, 1175);
  if (code) { c.font = `400 32px ${HEAD}`; c.fillStyle = "#475569"; c.fillText(`Student code ${code}`, 1900, 1110); }
  // The name of the team, faint along the bottom
  c.save();
  c.globalAlpha = 0.16;
  c.textAlign = "left";
  c.fillStyle = "#0b6f9c";
  c.font = `700 210px ${HEAD}`;
  const wide = c.measureText("EGY STEM").width;
  c.translate(712, 1370);
  c.scale(1230 / wide, 1);
  c.fillText("EGY STEM", 0, 0);
  c.restore();
  return canvas;
}

/** A one-page PDF, as wide as A4 on its side and shaped like the picture, holding one JPEG. Pure bytes: a PDF can carry a JPEG as it is. */
export function jpegPdf(jpeg, width, height) {
  const enc = new TextEncoder();
  const parts = [];
  const at = [];
  let size = 0;
  const add = (x) => {
    const bytes = typeof x === "string" ? enc.encode(x) : x;
    parts.push(bytes);
    size += bytes.length;
  };
  const obj = (n, body) => { at[n] = size; add(`${n} 0 obj\n`); body(); add("\nendobj\n"); };
  const tall = Math.round((842 * height) / width);
  const draw = `q 842 0 0 ${tall} 0 0 cm /I Do Q`;
  add("%PDF-1.4\n");
  obj(1, () => add("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  obj(3, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 ${tall}] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => {
    add(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    add(jpeg);
    add("\nendstream");
  });
  obj(5, () => add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  const xref = size;
  add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(at[n]).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
}

export const base64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};

/** The certificate as an email carries it: a picture for the message and a PDF to keep, both base64. */
export async function certificateFiles(facts) {
  const canvas = await drawCertificate(facts);
  const jpeg = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", 0.88).split(",")[1]), (x) => x.charCodeAt(0));
  return { jpeg: base64(jpeg), pdf: base64(jpegPdf(jpeg, W, H)) };
}

// Course certificates, drawn in the browser: no paid service, and no student name leaves for another site.
const W = 2000;
const H = 1414;
const NAVY = "#14294a";
const BLUE = "#0b5fd0";
const LIT = "#ffcf3f";
const HEAD = '"Readex Pro Variable", "IBM Plex Sans Arabic", "Segoe UI", sans-serif';

const picture = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = fail;
  img.src = src;
});

function chip(c, x, y, s) {
  c.strokeStyle = "#7f93b2";
  c.lineWidth = s * 0.08;
  for (const i of [-1, 0, 1]) {
    c.beginPath();
    c.moveTo(x + i * s * 0.26, y - s * 0.5);
    c.lineTo(x + i * s * 0.26, y + s * 0.5);
    c.stroke();
  }
  c.fillStyle = "#0a1424";
  c.beginPath();
  c.roundRect(x - s * 0.45, y - s * 0.3, s * 0.9, s * 0.6, s * 0.08);
  c.fill();
  c.stroke();
}

/** Draws one certificate. { name, course, code, date } are ready to print. Returns a canvas. */
export async function drawCertificate({ name, course, code, date }) {
  await Promise.all([400, 600].map((w) => document.fonts.load(`${w} 40px "Readex Pro Variable"`, "Aأ")));
  const logo = await picture(`${import.meta.env.BASE_URL}logo-wide.png`);
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d");
  // The circuit board frame, with the white sheet on it
  c.fillStyle = NAVY;
  c.fillRect(0, 0, W, H);
  c.fillStyle = "rgba(255,255,255,0.12)";
  for (let y = 22; y < H; y += 44) for (let x = 22; x < W; x += 44) { c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); }
  c.fillStyle = "#fff";
  c.beginPath();
  c.roundRect(90, 90, W - 180, H - 180, 36);
  c.fill();
  c.strokeStyle = LIT;
  c.lineWidth = 6;
  c.stroke();
  for (const [x, y] of [[45, 45], [W - 45, 45], [45, H - 45], [W - 45, H - 45]]) chip(c, x, y, 56);

  const lw = 560;
  c.drawImage(logo, (W - lw) / 2, 160, lw, (lw * logo.height) / logo.width);
  c.textAlign = "center";
  const line = (text, y, size, weight, color, max = 1560) => {
    let s = size;
    do c.font = `${weight} ${s}px ${HEAD}`; while (c.measureText(text).width > max && --s > 24);
    c.fillStyle = color;
    c.fillText(text, W / 2, y);
  };
  line("Certificate of Completion", 480, 84, 600, "#0f1b2d");
  line("This certifies that", 590, 38, 400, "#475569");
  line(name, 745, 112, 600, BLUE);
  line("has successfully completed the course", 860, 38, 400, "#475569");
  line(course, 965, 64, 600, "#0f1b2d");
  // A lit path, as on the site: the student reached the battery
  const n = 8, step = 74, x0 = W / 2 - ((n - 1) * step) / 2;
  c.lineWidth = 5;
  c.strokeStyle = LIT;
  c.beginPath(); c.moveTo(x0, 1060); c.lineTo(x0 + (n - 1) * step, 1060); c.stroke();
  for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x0 + i * step, 1060, 17, 0, 7); c.fillStyle = LIT; c.fill(); c.strokeStyle = "#c08f00"; c.lineWidth = 3; c.stroke(); }
  const fact = (label, value, x) => {
    c.font = `400 30px ${HEAD}`; c.fillStyle = "#475569"; c.fillText(label, x, 1180);
    c.font = `600 40px ${HEAD}`; c.fillStyle = "#0f1b2d"; c.fillText(value, x, 1236);
  };
  fact("Date", date, code ? W / 2 - 330 : W / 2);
  if (code) fact("Student code", code, W / 2 + 330);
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

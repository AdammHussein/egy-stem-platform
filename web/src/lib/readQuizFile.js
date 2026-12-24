import { unzip } from "./unzip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const all = (el, name) => (el ? [...el.getElementsByTagNameNS(W, name)] : []);
const val = (el, name) => all(el, name)[0]?.getAttributeNS(W, "val") ?? null;
const on = (el, name) => {
  const x = all(el, name)[0];
  return Boolean(x) && !["0", "false", "none"].includes(x.getAttributeNS(W, "val"));
};

/**
 * A Word file's text, one line per paragraph. Word keeps "1)" and "A)" of its own lists out of the text, so they
 * are put back: numbers as "1) ", letters and bullets as "• ". A bold, coloured or highlighted line gets a ✓,
 * which counts as the right answer only when it is the one marked option (quizImport.js).
 */
export function docxText(documentXml, numberingXml = "") {
  const parse = (xml) => new DOMParser().parseFromString(xml, "application/xml");
  const formats = {};
  if (numberingXml) {
    const doc = parse(numberingXml);
    const abstract = Object.fromEntries(all(doc, "abstractNum").map((a) => [a.getAttributeNS(W, "abstractNumId"), Object.fromEntries(all(a, "lvl").map((l) => [l.getAttributeNS(W, "ilvl"), val(l, "numFmt")]))]));
    for (const n of all(doc, "num")) formats[n.getAttributeNS(W, "numId")] = abstract[val(n, "abstractNumId")] || {};
  }
  const counts = {};
  return all(parse(documentXml), "p").map((p) => {
    let text = "";
    let marked = 0;
    let letters = 0;
    for (const run of all(p, "r")) {
      const words = [...run.childNodes].map((n) => (n.localName === "t" ? n.textContent : n.localName === "tab" ? " " : n.localName === "br" || n.localName === "cr" ? "\n" : "")).join("");
      text += words;
      const props = all(run, "rPr")[0];
      const color = val(props, "color");
      const strong = on(props, "b") || on(props, "bCs") || on(props, "highlight") || (color && !/^(auto|0{6})$/i.test(color));
      letters += words.trim().length;
      if (strong) marked += words.trim().length;
    }
    if (!text.trim()) return "";
    const list = all(all(p, "pPr")[0], "numPr")[0];
    const id = list && val(list, "numId");
    const level = (list && val(list, "ilvl")) || "0";
    const format = id && id !== "0" ? formats[id]?.[level] : null;
    let lead = "";
    if (format && /^decimal/.test(format) && level === "0") lead = `${(counts[id] = (counts[id] || 0) + 1)}) `;
    else if (format) lead = "• ";
    return `${lead}${text.trim()}${letters && marked >= letters * 0.8 ? " ✓" : ""}`;
  }).join("\n");
}

/**
 * One page's pieces of text as lines. A PDF places words, often without the spaces between them, so a gap counts as one.
 * Arabic "لا" is stored as one letter that comes out backwards after an alef: "اإلجابة" is "الإجابة".
 */
export function pdfLines(items) {
  let out = "";
  let last = null;
  for (const it of items) {
    if (it.str) {
      const [x, y] = [it.transform[4], it.transform[5]];
      if (last && Math.abs(y - last.y) > 3) out += out.endsWith("\n") ? "" : "\n";
      else if (last && !/\s$/.test(out) && !/^\s/.test(it.str)) {
        const gap = Math.max(x - last.end, last.x - (x + it.width));
        if (gap > (it.height || 10) * 0.12) out += " ";
      }
      out += it.str;
      last = { x, y, end: x + it.width };
    }
    if (it.hasEOL && !out.endsWith("\n")) out += "\n";
  }
  return out.replace(/ا([اأإآ])ل/g, "ال$1");
}

/** Opens a PDF. Await .promise for the document, and call .destroy() when done. */
export async function loadPdf(buffer) {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({ data: buffer });
}

async function pdfText(buffer) {
  const task = await loadPdf(buffer);
  const pdf = await task.promise;
  let out = "";
  for (let n = 1; n <= Math.min(pdf.numPages, 40); n++) out += pdfLines((await (await pdf.getPage(n)).getTextContent()).items) + "\n";
  await task.destroy();
  return out;
}

/** The text of a .docx, .pdf, .txt or .md. Throws Error("type" | "size" | "unreadable" | "scanned"). */
export async function readQuizFile(file) {
  const kind = /\.(docx|pdf|txt|md)$/i.exec(file.name)?.[1].toLowerCase();
  if (!kind) throw new Error("type");
  if (file.size > 15 * 1024 * 1024) throw new Error("size");
  let text;
  try {
    if (kind === "txt" || kind === "md") text = await file.text();
    else if (kind === "pdf") text = await pdfText(await file.arrayBuffer());
    else {
      const parts = await unzip(await file.arrayBuffer(), ["word/document.xml", "word/numbering.xml"]);
      text = docxText(parts["word/document.xml"], parts["word/numbering.xml"]);
    }
  } catch {
    throw new Error("unreadable");
  }
  if (!text.trim()) throw new Error(kind === "pdf" ? "scanned" : "unreadable");
  return text;
}

// Certificates the team designs itself: whose file is this, whose link is this, and is anything missing.

export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export const PART_BYTES = 900_000; // a database record holds under 1 MB, so a PDF is kept in parts

const plain = (s) => String(s || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[\u064b-\u0652\u0640]/g, "");
const tight = (s) => plain(s).replace(/[^\p{L}\p{N}]/gu, "");
const only = (list) => (list.length === 1 ? list[0] : null);

/** The student a piece of text is about: by code anywhere in it, then email, then the exact full name. null when none or several fit. */
export function studentIn(text, students) {
  // EG26-0001, eg260001 or EG26_0001, but not part of a longer number or keyword
  const byCode = students.filter((r) => r.code && new RegExp(`${/^\d/.test(r.code) ? "(?<!\\d)" : ""}${[...tight(r.code)].join("[^a-z0-9]?")}${/\d$/.test(r.code) ? "(?!\\d)" : "(?![a-z0-9])"}`, "i").test(text));
  if (byCode.length) return only(byCode);
  const words = String(text).toLowerCase().split(/[\s,;"<>]+/);
  const byEmail = students.filter((r) => r.email && words.includes(r.email.toLowerCase()));
  if (byEmail.length) return only(byEmail);
  const cells = String(text).split(/[\t,;]/).map((c) => tight(c.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/certificate|شهاد[ةه]|\d+/gi, "")));
  return only(students.filter((r) => [r.nameEn, r.nameAr, r.name].some((n) => n && cells.includes(tight(n)))));
}

/** Rows copied from a sheet -> { links: { uid: url }, problems: [{ line, why: "student" | "link" }] }. The columns may be in any order. */
export function readLinks(text, students) {
  const links = {};
  const problems = [];
  String(text).split(/\r?\n/).filter((l) => l.trim()).forEach((line, i) => {
    // A link may hold commas, unless commas are what separates the columns.
    const url = line.match(line.includes("\t") ? /https:\/\/[^\s"]+/ : /https:\/\/[^\s",;]+/)?.[0];
    const who = studentIn(url ? line.replace(url, "") : line, students);
    if (i === 0 && !url && !who) return; // the sheet's own headings
    if (!who) problems.push({ line, why: "student" });
    else if (!url || url.length > 500 || !URL.canParse(url)) problems.push({ line, why: "link" });
    else links[who.uid] = new URL(url).href;
  });
  return { links, problems };
}

/** What a certificate still needs before it can be sent: "picture", "pdf", or "" when complete. A picture file also makes the PDF. */
export function certificateGap(c) {
  if (!c?.imageUrl && !c?.jpeg) return "picture";
  return c.pdf || c.jpeg ? "" : "pdf";
}

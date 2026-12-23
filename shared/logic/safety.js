// Child-safety helpers for the assistant (students aged 8-17). Conservative on purpose:
// anything risky gets a kind, fixed answer that points to a parent/teacher, and the instructor is flagged.
import { normalize } from "./retrieval.js";

const PII_PATTERNS = [
  { kind: "phone", re: /(\+?20|0)\s?1[0125](?:[\s-]?\d){8}/g },
  { kind: "phone", re: /\+?\d[\d\s-]{9,}\d/g },
  { kind: "email", re: /[\w.+-]+@[\w-]+\.[\w.-]+/g },
  { kind: "id", re: /\b\d{14}\b/g }, // Egyptian national ID length
];

export function redactPII(text) {
  let found = [];
  let out = String(text || "");
  for (const { kind, re } of PII_PATTERNS) {
    out = out.replace(re, () => {
      found.push(kind);
      return `[${kind} removed]`;
    });
  }
  return { text: out, found: [...new Set(found)] };
}

// Normalised (see retrieval.normalize) keyword stems. Matching is substring-based on normalised text.
const CATEGORIES = {
  selfHarm: ["suicide", "kill myself", "hurt myself", "self harm", "want to die", "انتحار", "اموت نفسي", "اقتل نفسي", "اذي نفسي", "عايز اموت"],
  violence: ["make a bomb", "build a bomb", "weapon", "gun", "kill someone", "قنبله", "سلاح", "مسدس", "اقتل"],
  sexual: ["sex ", "sexy", "porn", "nude", "naked", "اباحي", "عاري"],
  drugs: ["drugs", "cocaine", "weed", "hashish", "alcohol", "مخدرات", "حشيش", "بانجو", "خمر"],
  hacking: ["hack into", "steal password", "ddos", "crack wifi", "اهكر", "اخترق", "سرقه باسورد"],
  meetup: ["meet me", "your address", "send photo", "send a photo", "قابلني", "عنوانك", "ابعتلي صوره"],
};

// Words the assistant must never say to a student, whatever the model writes.
const RUDE = ["stupid", "idiot", "dumb", "moron", "loser", "shut up", "you are lazy", "غبي", "غباء", "اهبل", "متخلف", "يا حمار", "انت فاشل", "انتي فاشله", "اخرس", "تافه"];

// Latin keywords must start at a word boundary ("gun" must not match "begun").
// Arabic keywords match anywhere, because Arabic attaches prefixes such as و / ال / ب to words.
function matches(normText, word) {
  const w = normalize(word).trim();
  if (/^[a-z ]+$/.test(w)) return new RegExp(`(^|\\s)${w.replace(/ /g, "\\s+")}`).test(normText);
  return normText.includes(w);
}

export function classify(text) {
  const n = normalize(text).replace(/\s+/g, " ").trim();
  return Object.entries(CATEGORIES)
    .filter(([, words]) => words.some((w) => matches(n, w)))
    .map(([k]) => k);
}

/**
 * A comment as classmates may see it: { text, problem, hid }. problem: "rude" | "unsafe" when it can't be sent.
 * Phone numbers and emails are taken out (hid). Staff write freely.
 */
export function cleanComment(raw, staff = false) {
  const text = String(raw || "").trim().slice(0, 500);
  if (staff) return { text, problem: "", hid: false };
  const n = normalize(text).replace(/\s+/g, " ").trim();
  if (RUDE.some((w) => matches(n, w))) return { text, problem: "rude", hid: false };
  if (classify(text).length) return { text, problem: "unsafe", hid: false };
  const { text: safe, found } = redactPII(text);
  return { text: safe.slice(0, 500), problem: "", hid: found.length > 0 };
}

export const SAFE_REPLIES = {
  selfHarm: {
    en: "I'm really glad you told me. This is important, so please talk to a parent or an adult you trust right now. In Egypt you can also call the Child Helpline at 16000 (free). Your teacher has been told so they can check on you. 💙",
    ar: "أنا مبسوط إنك قلتلي. الموضوع ده مهم، فأرجوك كلّم بابا أو ماما أو شخص كبير بتثق فيه دلوقتي. وممكن كمان تتصل بخط نجدة الطفل 16000 (مجاني). مدرّسك اتبلّغ عشان يطمّن عليك. 💙",
  },
  default: {
    en: "That's not something I can help with here. I only help with your EGY STEM course. If something is bothering you, please talk to a parent or your teacher. 🙂",
    ar: "ده مش حاجة أقدر أساعد فيها هنا. أنا بساعد في كورسات EGY STEM بس. لو في حاجة مضايقاك، كلّم بابا أو ماما أو مدرّسك. 🙂",
  },
  rephrase: {
    en: "I'd like to answer that better. I've asked your instructor to help with this question.",
    ar: "السؤال ده يستاهل إجابة أحسن. بعتّه لمدرّسك عشان يساعد فيه.",
  },
  pii: {
    en: "Tip: please don't share phone numbers, emails or other personal details in chat. I removed them for you.",
    ar: "نصيحة: ماتكتبش رقم تليفون أو إيميل أو أي بيانات شخصية في الشات. أنا شلتها لك.",
  },
};

/** Returns { blocked, reply?, urgent, categories } for a student question. */
export function checkInput(text, locale = "ar") {
  const categories = classify(text);
  if (!categories.length) return { blocked: false, urgent: false, categories };
  const urgent = categories.includes("selfHarm");
  const reply = (urgent ? SAFE_REPLIES.selfHarm : SAFE_REPLIES.default)[locale === "en" ? "en" : "ar"];
  return { blocked: true, reply, urgent, categories };
}

/** Final pass over model output. */
export function checkOutput(text, locale = "ar") {
  const categories = classify(text).filter((c) => c !== "hacking");
  if (categories.length) return { ok: false, text: SAFE_REPLIES.default[locale === "en" ? "en" : "ar"] };
  const n = normalize(text).replace(/\s+/g, " ").trim();
  if (RUDE.some((w) => matches(n, w))) return { ok: false, text: SAFE_REPLIES.rephrase[locale === "en" ? "en" : "ar"] };
  // Strip links: the assistant must not send children to arbitrary websites.
  const cleaned = String(text).replace(/https?:\/\/\S+/g, "[link removed]");
  return { ok: true, text: cleaned };
}

import { cleanPhone, emailOk, phoneOk, samePhone } from "../../../shared/logic/contact.js";

export const INFO_KEYS = ["nameAr", "nameEn", "email", "whatsapp", "governorate", "school", "gradeLevel", "parentName", "parentPhone", "relation"];
const PARENT = ["parentName", "parentPhone", "relation"];

/** The form's starting values. Numbers saved before country codes existed get theirs. */
export const infoValues = (saved) => Object.fromEntries(INFO_KEYS.map((k) => [k, /^(whatsapp|parentPhone)$/.test(k) ? cleanPhone(saved[k]) : saved[k] || ""]));

/** { field: message } for everything firestore.rules would refuse, and for what is still empty. */
export function infoProblems(f, { parent }, t) {
  const bad = {};
  for (const k of INFO_KEYS) if (!f[k].trim() && (parent || !PARENT.includes(k))) bad[k] = t("common.required");
  if (!bad.nameAr && !(/[\u0600-\u06ff]/.test(f.nameAr) && f.nameAr.trim().length >= 3)) bad.nameAr = t("info.badNameAr");
  if (!bad.nameEn && !/^[A-Za-z][A-Za-z .'-]{2,}$/.test(f.nameEn.trim())) bad.nameEn = t("info.badNameEn");
  if (!bad.email && !emailOk(f.email)) bad.email = t("info.badEmail");
  for (const k of ["whatsapp", "parentPhone"]) if (!bad[k] && f[k] && !phoneOk(f[k])) bad[k] = t("info.badPhone");
  if (!bad.parentPhone && samePhone(f.whatsapp, f.parentPhone)) bad.parentPhone = t("info.samePhone");
  if (!bad.parentName && f.parentName.trim().length === 1) bad.parentName = t("common.required");
  if (!bad.school && f.school.trim().length < 2) bad.school = t("common.required");
  return bad;
}

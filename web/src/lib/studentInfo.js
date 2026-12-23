export const INFO_KEYS = ["nameAr", "nameEn", "email", "whatsapp", "governorate", "school", "gradeLevel", "parentName", "parentPhone", "relation"];
const PARENT = ["parentName", "parentPhone", "relation"];
const PHONE = /^[+0-9 ]{8,20}$/;

/** { field: message } for everything firestore.rules would refuse, and for what is still empty. */
export function infoProblems(f, { parent }, t) {
  const bad = {};
  for (const k of INFO_KEYS) if (!f[k].trim() && (parent || !PARENT.includes(k))) bad[k] = t("common.required");
  if (!bad.nameAr && !(/[\u0600-\u06ff]/.test(f.nameAr) && f.nameAr.trim().length >= 3)) bad.nameAr = t("info.badNameAr");
  if (!bad.nameEn && !/^[A-Za-z][A-Za-z .'-]{2,}$/.test(f.nameEn.trim())) bad.nameEn = t("info.badNameEn");
  if (!bad.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) bad.email = t("info.badEmail");
  for (const k of ["whatsapp", "parentPhone"]) if (!bad[k] && f[k].trim() && !PHONE.test(f[k].trim())) bad[k] = t("info.badPhone");
  if (!bad.school && f.school.trim().length < 2) bad.school = t("common.required");
  return bad;
}

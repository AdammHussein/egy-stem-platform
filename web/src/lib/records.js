import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase/config";
import { giveStudentCodes, listUsers, savePhoneCopies, setAccountNames } from "../firebase/api";
import { accountName, firstTwoNames } from "../../../shared/logic/names.js";
import { isEnrollmentActive, toMillis } from "./data";
import { governorateName } from "./governorates";
import { maxScore, sessionPoints } from "../../../shared/logic/score.js";

const round = (n) => Math.round(n * 100) / 100;

/** Admin only (the rules refuse anyone else): every student with their saved details and active courses. */
export async function loadStudentRecords() {
  const all = (name) => getDocs(collection(db, name)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
  const [users, infos, contacts, enrollments, ids, copies, logins] = await Promise.all([listUsers(), all("studentInfo"), all("contacts"), all("enrollments"), all("studentIds"), all("phones"), all("loginEmails")]);
  const codes = Object.fromEntries(ids.map((x) => [x.id, x.code]));
  const info = Object.fromEntries(infos.map((x) => [x.id, x]));
  const login = Object.fromEntries(logins.map((x) => [x.id, x.email]));
  const phone = Object.fromEntries(contacts.map((x) => [x.id, x.whatsapp]));
  const list = users.filter((u) => u.role === "student").map((u) => ({
    ...u, ...(info[u.uid] || {}), uid: u.uid, whatsapp: phone[u.uid] || "", complete: Boolean(info[u.uid] && phone[u.uid]), code: codes[u.uid] || "", loginEmail: login[u.uid] || "",
    courseIds: enrollments.filter((e) => e.uid === u.uid && isEnrollmentActive(e)).map((e) => e.courseId),
  }));
  await tidy(list, Object.fromEntries(copies.map((x) => [x.id, x.whatsapp]))).catch(() => {}); // the list is still right if this fails
  return { list, users, enrollments, records: Object.fromEntries(list.map((r) => [r.uid, r])) };
}

/** Students accepted before IDs, reminders and English names existed get theirs the first time an admin looks. */
async function tidy(list, copies) {
  const renamed = list.filter((r) => accountName(r.nameEn) && accountName(r.nameEn) !== r.name).map((r) => ({ uid: r.uid, name: accountName(r.nameEn) }));
  renamed.forEach((x) => (list.find((r) => r.uid === x.uid).name = x.name));
  if (renamed.length) await setAccountNames(renamed);
  const accepted = list.filter((r) => r.courseIds.length);
  const rows = accepted.filter((r) => r.whatsapp).flatMap((r) => r.courseIds.map((courseId) => ({ uid: r.uid, courseId, whatsapp: r.whatsapp })))
    .filter((x) => copies[`${x.uid}_${x.courseId}`] !== x.whatsapp);
  const need = accepted.filter((r) => !r.code).sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt)).map((r) => r.uid);
  const given = {};
  if (need.length) {
    const courses = Object.fromEntries((await getDocs(collection(db, "courses"))).docs.map((d) => [d.id, d.data()]));
    const first = Object.groupBy(need, (uid) => list.find((r) => r.uid === uid).courseIds[0]);
    for (const [courseId, uids] of Object.entries(first)) Object.assign(given, await giveStudentCodes(uids, courses[courseId]));
  }
  list.forEach((r) => (r.code ||= given[r.uid] || ""));
  if (rows.length) await savePhoneCopies(rows);
}

/** File 1: who the students are. */
export function studentSheet({ list, courseTitle, t, locale, fmtDate }) {
  const head = ["code", "nameEn", "nameAr", "email", "whatsapp", "governorate", "school", "gradeLevel", "age", "parentName", "relation", "parentPhone", "courses", "joined"];
  return {
    name: t("info.sheet"), rtl: locale === "ar",
    rows: [
      head.map((k) => t(`info.${k}`)),
      ...list.map((r) => [
        r.code, r.nameEn || r.name, r.nameAr, r.email, r.whatsapp, governorateName(r.governorate, locale), r.school, r.gradeLevel, r.ageGroup,
        r.parentName, r.relation ? t(`consent.${r.relation}`) : "", r.parentPhone, r.courseIds.map(courseTitle).join(", "),
        fmtDate(r.createdAt, { dateStyle: "medium" }),
      ]),
    ],
  };
}

/** For making certificates: Student ID in order, and the first and second name. Students get an ID once they are in a course. */
export function certificateSheet(list) {
  const ready = list.filter((r) => r.code).sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
  return { name: "Certificates", rtl: false, rows: [["Student ID", "Name"], ...ready.map((r) => [r.code, firstTwoNames(r.nameEn || r.name)])] };
}

/** File 2, the course's final sheet: every student's details, then every mark, one row each. A second sheet has the attendance in words. */
export function finalSheets({ rows, records, scoring: s, sessions, t, locale }) {
  const rtl = locale === "ar";
  const list = (n) => Array.from({ length: n }, (_, i) => i);
  const quizzes = list(s.quizCount);
  const days = list(s.workshopCount);
  const sorted = [...rows].sort((a, b) => (records[a.uid]?.code || "~").localeCompare(records[b.uid]?.code || "~", "en", { numeric: true }));
  const of = (label, max) => `${label} /${max}`;
  const workshop = (r, i) => {
    if (r.mode === "online") return round(s.workshop / s.workshopCount);
    if (r.mode !== "full") return "";
    if (r.manual?.workshopDays?.length) return r.manual.workshopDays[i] ? round(s.workshop / s.workshopCount) : 0;
    return i === 0 ? r.score.parts.workshop.got : ""; // one mark typed for all of it
  };
  const person = (r) => {
    const x = records[r.uid] || {};
    return [x.code || "", x.nameEn || r.name, x.nameAr || "", x.whatsapp || "", x.email || x.loginEmail || "", r.mode ? t(`feed.${r.mode}`) : ""];
  };
  const details = (r) => {
    const x = records[r.uid] || {};
    return [governorateName(x.governorate, locale) || "", x.school || "", x.gradeLevel || "", x.ageGroup || "", x.parentName || "", x.relation ? t(`consent.${x.relation}`) : "", x.parentPhone || ""];
  };
  return [
    {
      name: t("final.sheet"), rtl, freeze: 2,
      rows: [
        [
          ...["code", "nameEn", "nameAr", "whatsapp", "email"].map((k) => t(`info.${k}`)), t("score.mode"),
          ...sessions.map((_, i) => of(t("att.session", { n: i + 1 }), s.sessionPoints)), of(t("final.sessions"), s.sessionCount * s.sessionPoints),
          ...s.tasks.map((p, i) => of(t("score.task", { n: i + 1 }), p)), of(t("score.tasks"), s.tasks.reduce((a, b) => a + b, 0)),
          ...quizzes.map((i) => of(t("score.quiz", { n: i + 1 }), s.quizPoints)),
          ...days.map((i) => of(t("final.workshop", { n: i + 1 }), round(s.workshop / s.workshopCount))),
          of(t("score.project"), s.project), t("score.bonus"), of(t("score.total"), maxScore(s)), "%",
          ...["governorate", "school", "gradeLevel", "age", "parentName", "relation", "parentPhone"].map((k) => t(`info.${k}`)),
        ],
        ...sorted.map((r) => [
          ...person(r),
          ...r.cells.map((c) => (c.status === "pending" ? "" : sessionPoints(c.status, s))), r.score.parts.sessions.got,
          ...r.score.tasks.map((x) => x.got ?? ""), r.score.parts.tasks.got,
          ...quizzes.map((i) => r.manual?.quizzes?.[i] ?? ""),
          ...days.map((i) => workshop(r, i)),
          r.manual?.project ?? "", r.score.bonus, r.score.total, r.score.pct,
          ...details(r),
        ]),
      ],
    },
    {
      name: t("att.title"), rtl, freeze: 2,
      rows: [
        [t("info.code"), t("info.nameEn"), ...sessions.map((x, i) => `${i + 1}. ${x.title}`)],
        ...sorted.map((r) => [...person(r).slice(0, 2), ...r.cells.map((c) => t(`att.${c.status}`) + (c.minutes !== null ? ` (${t("att.liveMin", { n: c.minutes, of: c.durationMin })})` : "") + (c.watched ? ` (${t("att.recMin", { n: c.watched.minutes, pct: c.watched.pct })})` : ""))]),
      ],
    },
  ];
}

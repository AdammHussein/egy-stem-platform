import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase/config";
import { giveStudentCodes, listUsers, savePhoneCopies, setAccountNames } from "../firebase/api";
import { accountName, firstTwoNames } from "../../../shared/logic/names.js";
import { isEnrollmentActive, toMillis } from "./data";
import { governorateName } from "./governorates";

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
  const given = need.length ? await giveStudentCodes(need) : {};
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

/** File 2: one course's scores, with a second sheet for attendance. */
export function scoreSheets({ rows, records, scoring: s, sessions, t, rtl }) {
  const who = (r) => [records[r.uid]?.code || "", records[r.uid]?.nameEn || r.name, records[r.uid]?.nameAr || "", records[r.uid]?.email || ""];
  const names = ["code", "nameEn", "nameAr", "email"].map((k) => t(`info.${k}`));
  const quizzes = Array.from({ length: s.quizCount }, (_, i) => i);
  return [
    {
      name: t("score.title"), rtl,
      rows: [
        [...names, t("score.mode"), t("score.sessions"), ...s.tasks.map((_, i) => t("score.task", { n: i + 1 })), t("score.tasks"), t("score.workshop"), ...quizzes.map((i) => t("score.quiz", { n: i + 1 })), t("score.project"), t("score.bonus"), t("score.total"), t("score.max"), "%"],
        ...rows.map((r) => {
          const p = r.score.parts;
          return [...who(r), r.mode ? t(`feed.${r.mode}`) : "", p.sessions.got, ...r.score.tasks.map((x) => x.got ?? ""), p.tasks.got, r.mode ? p.workshop.got : "", ...quizzes.map((i) => r.manual?.quizzes?.[i] ?? ""), r.manual?.project ?? "", r.score.bonus, r.score.total, r.score.max, r.score.pct];
        }),
      ],
    },
    {
      name: t("att.title"), rtl,
      rows: [
        [...names, ...sessions.map((x, i) => `${i + 1}. ${x.title}`)],
        ...rows.map((r) => [...who(r), ...r.cells.map((c) => t(`att.${c.status}`) + (c.minutes !== null ? ` (${t("att.liveMin", { n: c.minutes, of: c.durationMin })})` : "") + (c.watched ? ` (${t("att.recMin", { n: c.watched.minutes, pct: c.watched.pct })})` : ""))]),
      ],
    },
  ];
}

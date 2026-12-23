import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase/config";
import { listUsers } from "../firebase/api";
import { isEnrollmentActive } from "./data";
import { governorateName } from "./governorates";

/** Admin only (the rules refuse anyone else): every student with their saved details and active courses. */
export async function loadStudentRecords() {
  const all = (name) => getDocs(collection(db, name)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
  const [users, infos, contacts, enrollments] = await Promise.all([listUsers(), all("studentInfo"), all("contacts"), all("enrollments")]);
  const info = Object.fromEntries(infos.map((x) => [x.id, x]));
  const phone = Object.fromEntries(contacts.map((x) => [x.id, x.whatsapp]));
  const list = users.filter((u) => u.role === "student").map((u) => ({
    ...u, ...(info[u.uid] || {}), uid: u.uid, whatsapp: phone[u.uid] || "", complete: Boolean(info[u.uid] && phone[u.uid]),
    courseIds: enrollments.filter((e) => e.uid === u.uid && isEnrollmentActive(e)).map((e) => e.courseId),
  }));
  return { list, records: Object.fromEntries(list.map((r) => [r.uid, r])) };
}

/** File 1: who the students are. */
export function studentSheet({ list, courseTitle, t, locale, fmtDate }) {
  const head = ["nameAr", "nameEn", "email", "whatsapp", "governorate", "school", "gradeLevel", "age", "parentName", "relation", "parentPhone", "courses", "joined"];
  return {
    name: t("info.sheet"), rtl: locale === "ar",
    rows: [
      head.map((k) => t(`info.${k}`)),
      ...list.map((r) => [
        r.nameAr || r.name, r.nameEn, r.email, r.whatsapp, governorateName(r.governorate, locale), r.school, r.gradeLevel, r.ageGroup,
        r.parentName, r.relation ? t(`consent.${r.relation}`) : "", r.parentPhone, r.courseIds.map(courseTitle).join(", "),
        fmtDate(r.createdAt, { dateStyle: "medium" }),
      ]),
    ],
  };
}

/** File 2: one course's scores, with a second sheet for attendance. */
export function scoreSheets({ rows, records, scoring: s, sessions, t, rtl }) {
  const who = (r) => [records[r.uid]?.nameAr || r.name, records[r.uid]?.nameEn || "", records[r.uid]?.email || ""];
  const names = ["nameAr", "nameEn", "email"].map((k) => t(`info.${k}`));
  const quizzes = Array.from({ length: s.quizCount }, (_, i) => i);
  return [
    {
      name: t("score.title"), rtl,
      rows: [
        [...names, t("score.sessions"), t("score.tasks"), t("score.workshop"), ...quizzes.map((i) => t("score.quiz", { n: i + 1 })), t("score.project"), t("score.bonus"), t("score.total"), t("score.max"), "%"],
        ...rows.map((r) => {
          const p = r.score.parts;
          return [...who(r), p.sessions.got, p.tasks.got, p.workshop ? p.workshop.got : "–", ...quizzes.map((i) => r.manual?.quizzes?.[i] ?? ""), r.manual?.project ?? "", r.score.bonus, r.score.total, r.score.max, r.score.pct];
        }),
      ],
    },
    {
      name: t("att.title"), rtl,
      rows: [
        [...names, ...sessions.map((x, i) => `${i + 1}. ${x.title}`)],
        ...rows.map((r) => [...who(r), ...r.cells.map((c) => t(`att.${c.status}`) + (c.minutes !== null ? ` (${t("common.minutes", { n: c.minutes })})` : ""))]),
      ],
    },
  ];
}

// The message about one student that staff send to a parent on WhatsApp. Published scores only, and never another student.

/** What the report says, from a student's records in one course. grades or attendance off: that half is left out. */
export function reportFacts({ cells = null, tasks = [], quizzes = [], score = null }) {
  const having = (...states) => (cells || []).filter((c) => states.includes(c.status)).length;
  const marked = tasks.filter((x) => x.state === "published" && x.grade);
  const sum = (key) => Math.round(marked.reduce((n, x) => n + (Number(x.grade[key]) || 0), 0) * 4) / 4;
  return {
    attendance: cells && having("present", "partial", "recording", "absent") > 0 ? { came: having("present", "partial"), recording: having("recording"), missed: having("absent") } : null,
    late: tasks.filter((x) => x.state === "late").map(({ title, dueAt }) => ({ title, dueAt })),
    marks: marked.length ? { count: marked.length, got: sum("score"), max: sum("maxScore") } : null,
    quizzes: { done: quizzes.filter((q) => q.state === "done").length, missed: quizzes.filter((q) => q.state === "missed").map((q) => q.title) },
    score,
  };
}

export function parentReport({ name, parent, course, facts, locale = "ar", now }) {
  const ar = locale === "ar";
  const day = (ms) => new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: "Africa/Cairo", day: "numeric", month: "long" }).format(new Date(ms));
  const { attendance: a, late, marks, quizzes, score } = facts;
  const lines = ar ? [
    parent ? `أهلاً ${parent}،` : "أهلاً بحضرتك،",
    `مع حضرتك فريق EGY STEM. ده تقرير متابعة ${name} في كورس ${course} لحد يوم ${day(now)}:`, "",
    a && `*الحضور:* ${a.came}، *الغياب:* ${a.missed}${a.recording ? `، *من التسجيل:* ${a.recording}` : ""}`,
    marks && `*درجات المهام:* ${marks.got} من ${marks.max} (عدد المهام: ${marks.count})`,
    quizzes.done > 0 && `*الكويزات اللي اتحلّت:* ${quizzes.done}`,
    quizzes.missed.length > 0 && `*كويزات فاتت:* ${quizzes.missed.join("، ")}`,
    score && `*مجموع الكورس لحد دلوقتي:* ${score.total} من ${score.max}`,
    late.length ? "\n*مهام لسه ما اتسلّمتش:*" : marks && "مفيش مهام متأخرة.",
    ...late.map((x) => `\u200f• ${x.title} (كان ميعادها ${day(x.dueAt)})`),
    "", "لو فيه أي سؤال أو ملاحظة، الرد هنا وإحنا معاكم.",
  ] : [
    parent ? `Hello ${parent},` : "Hello,",
    `This is the EGY STEM team. Here is how ${name} is doing in ${course}, up to ${day(now)}:`, "",
    a && `*Attendance:* ${a.came} attended, ${a.missed} missed${a.recording ? `, ${a.recording} from the recording` : ""}`,
    marks && `*Task scores:* ${marks.got} out of ${marks.max} (tasks: ${marks.count})`,
    quizzes.done > 0 && `*Quizzes taken:* ${quizzes.done}`,
    quizzes.missed.length > 0 && `*Quizzes missed:* ${quizzes.missed.join(", ")}`,
    score && `*Course total so far:* ${score.total} out of ${score.max}`,
    late.length ? "\n*Tasks not handed in yet:*" : marks && "No late tasks.",
    ...late.map((x) => `• ${x.title} (was due ${day(x.dueAt)})`),
    "", "If you have any questions, reply here and we'll be glad to help.",
  ];
  return lines.filter((x) => typeof x === "string").join("\n").replace(/\n{3,}/g, "\n\n");
}

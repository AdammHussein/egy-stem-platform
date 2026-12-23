// The EGY STEM recruitment form: a committee first, then that committee's own questions on their own pages.
// The page, the admin's lists and the Excel file are all built from here. After adding, renaming or removing a
// question, change the same key in firestore.rules (applications): tests/rules checks that the two agree.
//   kind: "text" (a long answer), "choice" (one of `options`; `other` adds a free answer), "link"
const YES_NO = ["yes", "no"];
const ask = (key, en, ar, more) => ({ key, kind: "text", required: true, label: { en, ar }, ...more });

export const COMMITTEES = [
  {
    id: "marketing",
    name: { en: "Marketing Committee", ar: "لجنة الماركتينج" },
    about: {
      en: "The Marketing Committee is responsible for promoting the team, managing social media platforms, designing posts, writing captions, and creating strategies to attract new students. The team focuses on communication, creativity, and building a strong identity for all courses and events.",
      ar: "لجنة الماركتينج مسؤولة عن الترويج للفريق، إدارة منصات السوشيال ميديا، تصميم البوستات، كتابة المحتوى، ووضع استراتيجيات لجذب طلاب جدد. تركّز اللجنة على التواصل والإبداع وبناء هوية قوية للكورسات والفعاليات.",
    },
    pages: [
      [
        ask("why", "Why do you want to join the Marketing Committee?", "لماذا تريد الانضمام للجنة الماركتينج؟"),
        ask("experience", "Do you have any previous experience in content creation or design?", "هل لديك خبرة سابقة في صناعة المحتوى أو التصميم؟"),
      ],
      [
        ask("skill", "What marketing skill are you most confident about?", "ما هي أكثر مهارة تسويقية واثق فيها؟", { required: false }),
        ask("commit", "Can you commit to weekly tasks and deadlines?", "هل يمكنك الالتزام بالمهام الأسبوعية والمواعيد النهائية؟"),
      ],
    ],
  },
  {
    id: "technical",
    name: { en: "Technical & Operations Committee", ar: "لجنة التقنية والعمليات" },
    about: {
      en: "The Technical & Operations Committee is responsible for managing the practical side of projects, supporting students during technical work, organizing the workflow inside the team, and ensuring smooth communication and coordination between all members.",
      ar: "تتولى لجنة التقنية والعمليات مسؤولية إدارة الجانب العملي للمشاريع، ومساعدة الطلاب أثناء العمل التقني، وتنظيم سير العمل داخل الفريق، وضمان التواصل والتنسيق بين جميع الأعضاء.",
    },
    areas: [
      { en: "Technical Support: guiding students, reviewing projects, solving errors.", ar: "الدعم التقني: توجيه الطلاب، مراجعة المشاريع، حل الأخطاء." },
      { en: "Project Management: planning sessions, tracking progress, organizing timelines.", ar: "إدارة المشاريع: تخطيط الجلسات، متابعة التقدم، تنظيم الخطط الزمنية." },
      { en: "HR Tasks: helping in selecting committed members and maintaining a positive team environment.", ar: "مهام الموارد البشرية: المساعدة في اختيار الأعضاء الملتزمين والحفاظ على بيئة عمل إيجابية." },
    ],
    pages: [
      [
        ask("skills", "What skills do you have in technical work or project organizing?", "ما المهارات التي تمتلكها في العمل التقني أو تنظيم المشاريع؟"),
        ask("projects", "Have you worked on any projects before? If yes, mention one.", "هل شاركت في أي مشاريع من قبل؟ إذا نعم، اذكر مثالًا واحدًا."),
        ask("beginners", "Can you help beginners understand technical or project steps?", "هل يمكنك مساعدة المبتدئين في فهم الخطوات التقنية أو خطوات المشروع؟"),
      ],
      [
        ask("pressure", "How do you handle deadlines or pressure during teamwork?", "كيف تتعامل مع المواعيد النهائية أو الضغط أثناء العمل الجماعي؟"),
        ask("teamwork", "Do you communicate well and work efficiently with a team?", "هل تتواصل بشكل جيد وتعمل بكفاءة ضمن فريق؟"),
        ask("hr", "Are you open to taking roles in HR tasks such as evaluating members?", "هل لديك استعداد للمشاركة في مهام الموارد البشرية مثل تقييم الأعضاء؟", { kind: "choice", options: YES_NO, other: true }),
      ],
    ],
  },
  {
    id: "media",
    name: { en: "Media Committee", ar: "لجنة الميديا" },
    about: {
      en: "The Media Committee focuses on creating visual content, including photography, videography, editing, and producing media for events and courses. They ensure that all visuals match the brand identity and look professional.",
      ar: "تهتم لجنة الميديا بصناعة المحتوى المرئي مثل التصوير، الفيديو، المونتاج، وإنتاج المواد الخاصة بالفعاليات والكورسات. وتركّز على أن يكون كل المحتوى متوافق مع الهوية البصرية وبمظهر احترافي.",
    },
    pages: [
      [
        ask("experience", "Do you have experience in photography or video editing?", "هل لديك خبرة في التصوير أو المونتاج؟"),
        ask("tools", "What tools or software do you use?", "ما هي البرامج أو الأدوات التي تستخدمها؟"),
      ],
      [
        ask("events", "Can you work during events when needed?", "هل يمكنك العمل أثناء الفعاليات عند الحاجة؟", { kind: "choice", options: YES_NO }),
        ask("sample", "A sample of your work", "نموذج من شغلك", { kind: "link", required: false }),
      ],
    ],
  },
  {
    id: "it",
    name: { en: "IT & Platform Development Committee", ar: "لجنة الـ IT وتطوير المنصة" },
    about: {
      en: "The IT Committee manages technical infrastructure, solves technical issues, supports website or system development, and handles any tools needed during events or sessions. They ensure everything runs smoothly on the technical side.",
      ar: "تدير لجنة الـ IT البنية التقنية، وتحل المشاكل الفنية، وتدعم تطوير المواقع أو الأنظمة، وتتعامل مع الأدوات المطلوبة أثناء الجلسات أو الفعاليات. وهي المسؤولة عن ضمان سير كل شيء تقنيًا بدون مشاكل.",
    },
    pages: [
      [
        ask("skills", "What IT skills do you have?", "ما هي مهارات الـ IT التي تمتلكها؟"),
        ask("experience", "Do you have experience with websites or technical support?", "هل لديك خبرة في المواقع أو الدعم الفني؟"),
      ],
      [
        ask("languages", "Which programming languages do you know?", "ما هي لغات البرمجة التي تعرفها؟"),
        ask("pressure", "Can you solve technical problems under pressure?", "هل يمكنك حل مشاكل تقنية تحت الضغط؟"),
      ],
    ],
  },
];

export const GRADES = ["10", "11", "12"];
export const LEVELS = ["1", "2"];
export const committeeOf = (id) => COMMITTEES.find((c) => c.id === id);
export const questionsOf = (id) => committeeOf(id)?.pages.flat() || [];

/** School addresses stop working after graduation, and the form asks for a personal one. */
export const isSchoolEmail = (email) => /@(.+\.)?edu(\.[a-z]{2})?$|\.edu(\.[a-z]{2})?$/i.test(String(email || "").trim());

/** What is wrong with the "your details" page: { field: message key }. */
export function detailErrors(f) {
  const bad = {};
  for (const k of ["name", "email", "whatsapp", "school"]) if (f[k].trim().length < 2) bad[k] = "common.required";
  if (!bad.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) bad.email = "info.badEmail";
  else if (!bad.email && isSchoolEmail(f.email)) bad.email = "join.schoolEmail";
  if (!bad.whatsapp && !/^[+0-9 ]{8,20}$/.test(f.whatsapp.trim())) bad.whatsapp = "info.badPhone";
  if (!GRADES.includes(f.grade)) bad.grade = "join.pick";
  if (!YES_NO.includes(f.enrolled)) bad.enrolled = "join.pick";
  return bad;
}

/** What is wrong with one page of a committee's questions. */
export function answerErrors(page, answers) {
  const bad = {};
  for (const q of page) {
    const v = (answers[q.key] || "").trim();
    if (!v) {
      if (q.required) bad[q.key] = q.kind === "choice" ? "join.pick" : "common.required";
    } else if (q.kind === "link" && !/^https:\/\/\S+\.\S+$/.test(v)) bad[q.key] = "join.badLink";
  }
  return bad;
}

/** The application as it is saved: only this committee's answers, and no levels for someone new. */
export const toApplication = (f) => ({
  ...Object.fromEntries(["name", "email", "whatsapp", "school"].map((k) => [k, f[k].trim()])),
  grade: f.grade, enrolled: f.enrolled, levels: f.enrolled === "yes" ? LEVELS.filter((x) => f.levels.includes(x)) : [],
  committee: f.committee,
  answers: Object.fromEntries(questionsOf(f.committee).map((q) => [q.key, (f.answers[q.key] || "").trim()])),
});

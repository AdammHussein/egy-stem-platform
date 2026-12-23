import { EMAILS, SITE } from "./emailTemplates.js";

/**
 * Templates every admin starts with. They live in the code until someone edits one; the edited copy is
 * then saved under the same id and used instead. *Stars* are bold in WhatsApp, and WhatsApp shows the
 * site's picture (index.html, og:image) above the first link.
 */
export const STARTERS = [
  ...EMAILS,
  {
    id: "wa-welcome", channel: "whatsapp", name: "واتساب: ترحيب وكود الطالب", subject: "",
    body: `أهلاً {{NameAr}} 👋
نوّرت عيلة *EGY STEM* في كورس *{{Course}}*.

🔢 كود الطالب: *{{SCODE}}*
📅 أول حصة: *{{StartAr}}*
💻 الدخول للمنصة: ${SITE}/login

الدخول بالإيميل والباسورد بتوع التسجيل. ياريت الاحتفاظ بالكود، ولو فيه أي سؤال إحنا هنا.`,
  },
  {
    id: "wa-details", channel: "whatsapp", name: "واتساب: تكملة البيانات", subject: "",
    body: `أهلاً {{NameAr}}،
معاك فريق *EGY STEM*. فاضل شوية بيانات في حسابك على المنصة، وبتاخد دقيقتين:

📝 ${SITE}/my-info

شكراً جزيلاً.`,
  },
  {
    id: "wa-live", channel: "whatsapp", name: "واتساب: تذكير باللايف", subject: "",
    body: `أهلاً {{NameAr}}،
عندنا حصة لايف في كورس *{{Course}}*:

🔴 *{{LiveAr}}*
💻 ${SITE}/learn

الحصة بتفتح من مشغّل الويندوز أو تطبيق الأندرويد، فياريت تجهيزهم قبل الميعاد. مستنيينك.`,
  },
  {
    id: "wa-missed", channel: "whatsapp", name: "واتساب: اطمئنان بعد غياب", subject: "",
    body: `أهلاً {{NameAr}}،
وحشتنا في حصة *{{Course}}* اللي فاتت، وبنتطمن عليك. التسجيل والمهام على المنصة:

💻 ${SITE}/learn

لو فيه أي حاجة نقدر نساعد فيها، الرد هنا وإحنا معاك.`,
  },
];

/** Saved templates, plus the starters nobody has edited yet. */
export const withStarters = (saved) => [
  ...saved.map((x) => ({ ...x, saved: true })),
  ...STARTERS.filter((s) => !saved.some((x) => x.id === s.id)),
];

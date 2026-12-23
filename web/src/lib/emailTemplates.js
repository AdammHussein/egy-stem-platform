// The starting emails, in the site's own style. Admins edit their own copies on the Messages page.
// Mail apps ignore stylesheets, so every style is inline, the layout is tables, and pictures are PNG links.
export const SITE = "https://adammhussein.github.io/egy-stem-platform";

const FONT = "'Segoe UI',Tahoma,Arial,sans-serif";
const MONO = "Consolas,Menlo,'Courier New',monospace";
const INK = "#0f1b2d";
const SOFT = "#475569";
const NAVY = "#14294a";
const BLUE = "#0b5fd0";
const LIT = "#ffcf3f";

const row = (html, pad = "0 32px 20px") => `      <tr><td style="padding:${pad}">${html}</td></tr>`;
const para = (html) => row(`<p style="margin:0;font-size:16px;line-height:1.7;color:${INK}">${html}</p>`);
const title = (html) => row(`<h1 style="margin:0;font-size:26px;line-height:1.35;color:${INK}">${html}</h1>`, "28px 32px 16px");
/** A navy strip like the site's circuit board, with one value lit up. */
const lamp = (label, value, mono) => `<td bgcolor="${NAVY}" align="center"${mono ? ` width="42%"` : ""} style="background-color:${NAVY};border-radius:14px;padding:16px 10px;color:#b8c7dc;font-size:13px;line-height:1.5">${label}<br><strong style="color:${LIT};font-size:${mono ? 20 : 17}px;line-height:1.6;${mono ? "white-space:nowrap;" : ""}font-family:${mono ? MONO : FONT}">${value}</strong></td>`;
const lamps = (a, b) => row(`<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${a}<td width="12" style="width:12px;font-size:0">&nbsp;</td>${b}</tr></table>`);
const heading = (html, color = INK) => `<h2 style="margin:0 0 10px;font-size:20px;line-height:1.4;color:${color}">${html}</h2>`;
const list = (items, dir) => `<table cellpadding="0" cellspacing="0" border="0" style="margin:14px 0">${items.map((x) => `<tr><td valign="top" style="padding:5px 0;font-size:12px;line-height:1.9;color:${LIT}">&#9679;</td><td style="padding:5px ${dir === "rtl" ? "10px 5px 0" : "0 5px 10px"};font-size:15px;line-height:1.6;color:#ffffff">${x}</td></tr>`).join("")}</table>`;
const push = (text, href, lit) => `<table cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${lit ? LIT : BLUE}" style="background-color:${lit ? LIT : BLUE};border-radius:10px;border-bottom:4px solid ${lit ? "#c08f00" : "#084391"}"><a href="${href}" style="display:inline-block;padding:14px 28px;color:${lit ? "#1d1600" : "#ffffff"};font-size:16px;font-weight:bold;text-decoration:none">${text}</a></td></tr></table>`;
/** A box inside the message: light like the site's panels, or navy like its circuit board. */
const box = (html, navy) => row(`<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${navy ? NAVY : "#e9eff8"}" style="background-color:${navy ? NAVY : "#e9eff8"};border-radius:14px;padding:24px">${html}</td></tr></table>`);
const inBox = (html, navy, last) => `<p style="margin:0 0 ${last ? 0 : 16}px;font-size:15px;line-height:1.7;color:${navy ? "#b8c7dc" : INK}">${html}</p>`;
/** The site's push button: a flat face on a darker edge. */
const button = (text, href) => row(push(text, href), "4px 32px 24px");

function email({ lang, picture, alt, rows, help, helpLink, tagline }) {
  const dir = lang === "ar" ? "rtl" : "ltr";
  const start = lang === "ar" ? "right" : "left";
  return `<table dir="${dir}" lang="${lang}" width="100%" bgcolor="#e9eff8" cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;background-color:#e9eff8;font-family:${FONT}">
  <tr><td align="center" style="padding:24px 10px">
    <table dir="${dir}" width="600" bgcolor="#ffffff" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:18px;overflow:hidden;text-align:${start}">
      <tr><td align="center" style="padding:18px 32px"><img src="${SITE}/logo-wide.png" alt="EGY STEM" width="180" style="display:block;width:180px;height:auto;border:0"></td></tr>
      <tr><td bgcolor="${NAVY}" style="background-color:${NAVY};font-size:0;line-height:0"><img src="${SITE}/mail/${picture}.png" alt="${alt}" width="600" style="display:block;width:100%;height:auto;border:0;color:#ffffff;font-size:16px"></td></tr>
${rows.join("\n")}
      <tr><td style="padding:18px 32px 24px;border-top:1px solid #d6e0eb;font-size:14px;line-height:1.7;color:${SOFT}"><img src="https://ik.imagekit.io/plze1lhzv/STEM%20Logos1.png" alt="STEM.org Accredited, STEM.org Certified" width="150" style="display:block;width:150px;height:auto;border:0;margin:0 0 12px">${help} <a href="https://wa.me/201554883300" style="color:${BLUE};font-weight:bold">${helpLink}</a></td></tr>
      <tr><td align="center" bgcolor="${NAVY}" style="background-color:${NAVY};padding:18px 32px;font-size:13px;line-height:1.7;color:#b8c7dc">
        ${tagline}<br>
        <a href="https://www.facebook.com/EGY.STEM.EDU/" style="color:#ffffff">Facebook</a> &nbsp; <a href="https://instagram.com/egystem" style="color:#ffffff">Instagram</a> &nbsp; <a href="https://www.linkedin.com/company/egystem/" style="color:#ffffff">LinkedIn</a><br>
        © {{Year}} EGY STEM
      </td></tr>
    </table>
  </td></tr>
</table>`;
}

const en = { lang: "en", help: "Need help?", helpLink: "Message us on WhatsApp", tagline: "Learn. Build. Innovate." };
const ar = { lang: "ar", help: "لو فيه أي سؤال،", helpLink: "إحنا معاكم على واتساب", tagline: "اتعلّم. ابنِ. ابتكر." };

// "cid:certificate" is the student's own certificate: the site draws it when the email is sent (lib/certificate.js).
const certificate = (alt) => row(`<img src="cid:certificate" alt="${alt}" width="536" style="display:block;width:100%;height:auto;border:0;border-radius:10px">`);
const score = (label) => row(`<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${lamp(label, '<span dir="ltr">{{Score}} / {{Max}}</span>', true)}</tr></table>`);

const note = (html) => row(`<p style="margin:0;font-size:14px;line-height:1.7;color:${SOFT}">${html}</p>`);

/**
 * The "change your password" email. Firebase sends it, so an admin pastes it once into the Firebase console.
 * Firebase keeps one message for everybody, so it is in both languages. It fills in %EMAIL% and %LINK% itself.
 */
export const RESET_PAGE = `${SITE}/reset-password`;
export const RESET_EMAIL = {
  sender: "EGY STEM",
  subject: "تغيير كلمة المرور | Change your EGY STEM password",
  body: email({
    ...ar, picture: "reset", alt: "EGY STEM",
    rows: [
      title("تغيير كلمة المرور"),
      para('وصلنا طلب لتغيير كلمة المرور للحساب <strong dir="ltr">%EMAIL%</strong>. الزرار ده بيفتح صفحة على موقعنا لاختيار كلمة مرور جديدة.'),
      button("اختيار كلمة مرور جديدة", "%LINK%"),
      note("الزرار بيشتغل مرة واحدة ولوقت قصير. ولو الطلب ده مش منك، ممكن تجاهل الإيميل وكلمة المرور هتفضل زي ما هي."),
      row(`<table dir="ltr" lang="en" width="100%" cellpadding="0" cellspacing="0" border="0" style="text-align:left"><tr><td bgcolor="#e9eff8" style="background-color:#e9eff8;border-radius:14px;padding:24px">${
        heading("Change your password") + inBox('We received a request to change the password for <strong>%EMAIL%</strong>. The button opens a page on our site where you choose a new one.') + push("Choose a new password", "%LINK%")
      }<p style="margin:16px 0 0;font-size:14px;line-height:1.7;color:${SOFT}">The button works once, for a short time. If you didn't ask for this, ignore this email and your password stays the same.</p></td></tr></table>`),
    ],
  }).replace("© {{Year}} EGY STEM", "EGY STEM"),
};

export const EMAILS = [
  {
    id: "welcome", channel: "email", name: "إيميل: ترحيب (إنجليزي)",
    subject: "Welcome to EGY STEM Level 1, {{Name}}",
    body: email({
      ...en, picture: "welcome", alt: "Zaki and Farida, the EGY STEM robots",
      rows: [
        title("Welcome to Level 1 Arduino &amp; Robotics, {{Name}}"),
        para("You're part of the EGY STEM family now, and this is your first step into Arduino, electronics and programming."),
        lamps(lamp("Your student code", "{{SCODE}}", true), lamp("First session", "{{Start}}")),
        para("In Level 1 you'll build hands-on projects with LEDs, sensors, motors, displays and more. You don't need any experience: we'll guide you step by step."),
        button("Open the platform", `${SITE}/login`),
        para("Log in with your own email and password to watch sessions, hand in tasks and see your progress. Keep your student code, and mention it whenever you contact us."),
        para("We can't wait to see what you'll build."),
      ],
    }),
  },
  {
    id: "welcome-ar", channel: "email", name: "إيميل: ترحيب (عربي)",
    subject: "أهلاً بيك في EGY STEM يا {{NameAr}}",
    body: email({
      ...ar, picture: "welcome", alt: "ذكي وفريدة، روبوتات EGY STEM",
      rows: [
        title("أهلاً بيك في عيلة EGY STEM يا {{NameAr}}"),
        para("انضمامك لكورس <strong>{{Course}}</strong> اتأكد، ودي أول خطوة في عالم البرمجة والإلكترونيات والروبوتات."),
        lamps(lamp("كود الطالب", "{{SCODE}}", true), lamp("أول حصة", "{{StartAr}}")),
        para("هنبني مشاريع بإيدينا بالليدات والحساسات والمواتير والشاشات. ومش لازم أي خبرة قبل كده، هنمشي خطوة بخطوة سوا."),
        button("الدخول للمنصة", `${SITE}/login`),
        para("الدخول بالإيميل والباسورد بتوع التسجيل. وهناك الحصص والمهام والدرجات. ياريت الاحتفاظ بكود الطالب، وكتابته في أي رسالة لينا."),
        para("مستنيين نشوف أول مشروع."),
      ],
    }),
  },
  {
    id: "live-ar", channel: "email", name: "إيميل: ميعاد اللايف الجاي",
    subject: "الحصة اللايف الجاية: {{LiveAr}}",
    body: email({
      ...ar, picture: "live", alt: "حصة لايف مع EGY STEM",
      rows: [
        title("عندنا حصة لايف يا {{NameAr}}"),
        row(`<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${lamp("كورس {{Course}}", "{{LiveAr}}")}</tr></table>`),
        para("الحصة بتفتح من مشغّل الويندوز أو تطبيق الأندرويد. ياريت تجهيزه وتجربته قبل الميعاد بربع ساعة."),
        button("صفحة الحصة", `${SITE}/learn`),
      ],
    }),
  },
  {
    id: "final", channel: "email", name: "إيميل: نهاية الكورس والشهادة (إنجليزي)",
    subject: "Congratulations, {{Name}}! Your EGY STEM certificate",
    body: email({
      ...en, picture: "final", alt: "Zaki and Farida celebrate",
      rows: [
        title("Congratulations, {{Name}}!"),
        para("You've successfully completed <strong>{{Course}}</strong>. Your dedication, creativity and determination have been inspiring, and we're proud of everything you've built."),
        certificate("Your EGY STEM certificate"),
        score("Your final score"),
        para("Your certificate is attached to this email as a PDF, ready to print or share."),
        box(heading("The journey doesn't end here", LIT) + inBox("This is only the beginning. We're working on the next level: more advanced robots, artificial intelligence, computer vision, IoT, competitions and real engineering projects. You'll be the first to know when it opens.", true, true), true),
        box(heading("We'd love your feedback") + inBox("Your opinion helps us improve every course we make. It takes one minute.") + push("Give your feedback", `${SITE}/feedback`)),
        box(heading("Join the EGY STEM team", LIT) + inBox("Outstanding students are always welcome in our growing team. Members get:", true) + list(["Special team certificates", "Discounts on future courses", "Recommendation letters", "Priority in future events and workshops", "International STEM endorsements"], "ltr") + push("Apply to join the team", `${SITE}/join-team`, true), true),
        para("We wish you every success in your engineering journey."),
      ],
    }),
  },
  {
    id: "final-ar", channel: "email", name: "إيميل: نهاية الكورس والشهادة (عربي)",
    subject: "مبروك يا {{NameAr}}! شهادتك من EGY STEM",
    body: email({
      ...ar, picture: "final", alt: "ذكي وفريدة بيحتفلوا",
      rows: [
        title("مبروك يا {{NameAr}}!"),
        para("كورس <strong>{{Course}}</strong> خلص بنجاح. المجهود والإبداع والإصرار طول الرحلة كانوا ملهمين فعلاً، وفخورين بكل مشروع اتعمل."),
        certificate("شهادة EGY STEM"),
        score("الدرجة النهائية"),
        para("الشهادة مرفقة مع الإيميل ده كملف PDF، جاهزة للطباعة أو المشاركة."),
        box(heading("الرحلة لسه ما خلصتش", LIT) + inBox("دي البداية بس. بنجهّز المستوى الجاي: روبوتات متقدمة، وذكاء اصطناعي، ورؤية حاسوبية، وإنترنت الأشياء، ومسابقات، ومشاريع هندسية حقيقية. وأول ما يفتح هنبعت لك.", true, true), true),
        box(heading("رأيك يهمنا") + inBox("رأيك بيساعدنا نحسّن كل كورس جاي. مش هياخد أكتر من دقيقة.") + push("صفحة التقييم", `${SITE}/feedback`)),
        box(heading("انضم لفريق EGY STEM", LIT) + inBox("الطلاب المتميزين دايماً مكانهم موجود في فريقنا. أعضاء الفريق ليهم:", true) + list(["شهادات خاصة بالفريق", "خصومات على الكورسات الجاية", "خطابات توصية", "أولوية في الفعاليات والورش", "اعتمادات STEM دولية"], "rtl") + push("طلب الانضمام للفريق", `${SITE}/join-team`, true), true),
        para("بالتوفيق في كل خطوة جاية."),
      ],
    }),
  },
];

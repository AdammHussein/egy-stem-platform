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

/** The pictures an email can use, all on the site under mail/. The template editor offers them too. */
export const PICTURES = [["uno", "Zaki, Arduino"], ["code", "Farida, code"], ["car", "Zaki + Farida, robot car"], ["grad", "Certificate"], ["horn", "Farida, megaphone"], ["welcome", "Welcome"], ["live", "Live"], ["final", "Celebration"]].map(([id, name]) => ({ id, name, src: `${SITE}/mail/${id}.png` }));
export const pictureCode = (src, alt) => `<img src="${src}" alt="${alt}" width="600" style="display:block;width:100%;height:auto;border:0">`;

function email({ lang, picture, alt, rows, help, helpLink, tagline }) {
  const dir = lang === "ar" ? "rtl" : "ltr";
  const start = lang === "ar" ? "right" : "left";
  return `<table dir="${dir}" lang="${lang}" width="100%" bgcolor="#e9eff8" cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;background-color:#e9eff8;font-family:${FONT}">
  <tr><td align="center" style="padding:24px 10px">
    <table dir="${dir}" width="600" bgcolor="#ffffff" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#ffffff;border-radius:18px;overflow:hidden;text-align:${start}">
      <tr><td align="center" style="padding:18px 32px"><img src="${SITE}/logo-wide.png" alt="EGY STEM" width="180" style="display:block;width:180px;height:auto;border:0"></td></tr>
${picture ? `      <tr><td bgcolor="${NAVY}" style="background-color:${NAVY};font-size:0;line-height:0"><img src="${SITE}/mail/${picture}.png" alt="${alt}" width="600" style="display:block;width:100%;height:auto;border:0;color:#ffffff;font-size:16px"></td></tr>\n` : ""}${rows.join("\n")}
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

// ---- The certificate's own look: white, navy and sky blue, with its circuit lines ----
const DEEP = "#363b59";
const SKY = "#0284b8";
const center = (html, pad) => row(`<div style="text-align:center">${html}</div>`, pad);
const middle = (html) => center(`<table align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr><td>${html}</td></tr></table>`, "4px 32px 28px");
const big = (html, color = DEEP, size = 34) => center(`<h1 style="margin:0;font-size:${size}px;line-height:1.25;color:${color}">${html}</h1>`, "24px 32px 8px");
const lead = (html) => center(`<p style="margin:0;font-size:16px;line-height:1.7;color:${INK}">${html}</p>`);
/** The certificate as wide as the message, between two strips of its circuit lines. */
const strip = `<img src="${SITE}/mail/circuit.png" alt="" width="600" style="display:block;width:100%;height:auto;border:0">`;
const showpiece = (alt) => [row(strip, "0"), row(`<img src="cid:certificate" alt="${alt}" width="568" style="display:block;width:100%;height:auto;box-sizing:border-box;border:3px solid ${DEEP};border-radius:8px">`, "0 14px"), row(strip, "0 0 12px")];
const image = (id, alt, pad = "0 0 8px") => row(`<img src="${SITE}/mail/${id}.png" alt="${alt}" width="600" style="display:block;width:100%;height:auto;border:0">`, pad);
/** One value under its label, for a card's bottom row. */
const fact = (label, value, line) => `<td width="50%" align="center" style="padding:14px 8px;border-top:2px solid #d6e0eb;${line}font-size:13px;line-height:1.6;color:${SOFT}">${label}<br><strong style="font-size:15px;color:${INK}">${value}</strong></td>`;
/** A score's bar. The filled cell's width is the percentage itself, so it works in every mail app. */
const bar = (label, name, color, rtl) => `<tr><td style="padding:7px 0;font-size:14px;color:#ffffff;white-space:nowrap">${label}</td><td width="60%" style="padding:7px 12px"><table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#2b4672" style="background-color:#2b4672;border-radius:6px"><tr><td style="font-size:0;line-height:0"><table width="{{${name}Pct}}%" cellpadding="0" cellspacing="0" border="0"${rtl ? ' align="right"' : ""}><tr><td height="10" bgcolor="${color}" style="height:10px;background-color:${color};border-radius:6px;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr></table></td><td align="${rtl ? "left" : "right"}" style="padding:7px 0;font-size:14px;font-weight:bold;color:#ffffff;white-space:nowrap"><span dir="ltr">{{${name}}}</span></td></tr>`;
const WHATSAPP = "https://wa.me/201554883300";

const badge = (x, w) => ({
  id: `badge-${x.lang}`, channel: "email", name: w.name, subject: w.subject,
  body: email({ ...x, rows: [
    row(`<table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#e9eff8" style="background-color:#e9eff8"><tr><td align="center" style="padding:0 16px 28px">
        <table cellpadding="0" cellspacing="0" border="0"><tr><td width="20" height="44" bgcolor="${BLUE}" style="background-color:${BLUE};font-size:0">&nbsp;</td><td width="50" style="font-size:0">&nbsp;</td><td width="20" bgcolor="${BLUE}" style="background-color:${BLUE};font-size:0">&nbsp;</td></tr></table>
        <table width="400" bgcolor="#ffffff" cellpadding="0" cellspacing="0" border="0" style="max-width:400px;width:100%;background-color:#ffffff;border:3px solid ${NAVY};border-radius:20px;overflow:hidden">
          <tr><td colspan="2" align="center" style="padding:12px"><table cellpadding="0" cellspacing="0" border="0"><tr><td width="76" height="10" bgcolor="#d6e0eb" style="background-color:#d6e0eb;border:2px solid ${NAVY};border-radius:9px;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>
          <tr><td colspan="2" style="font-size:0;line-height:0"><img src="${SITE}/mail/uno.png" alt="${w.alt}" width="400" style="display:block;width:100%;height:auto;border:0"></td></tr>
          <tr><td colspan="2" align="center" style="padding:18px 12px 14px"><strong style="font-size:24px;line-height:1.4;color:${INK}">{{${w.who}}}</strong><br><span style="font-size:14px;line-height:1.7;color:${SOFT}">{{Course}}</span><br><strong dir="ltr" style="font-family:${MONO};font-size:26px;line-height:1.5;color:${BLUE};white-space:nowrap">{{SCODE}}</strong></td></tr>
          <tr>${fact(w.first, `{{${w.start}}}`, x.lang === "ar" ? "border-left:2px solid #d6e0eb;" : "border-right:2px solid #d6e0eb;")}${fact(w.team, "EGY STEM", "")}</tr>
        </table></td></tr></table>`, "0"),
    big(w.title, INK, 26), lead(w.text), middle(push(w.button, `${SITE}/login`)), center(`<p style="margin:0;font-size:14px;line-height:1.7;color:${SOFT}">${w.note}</p>`),
  ] }),
});

const gauge = (x, w) => ({
  id: `gauge-${x.lang}`, channel: "email", name: w.name, subject: w.subject,
  body: email({ ...x, picture: "grad", alt: w.alt, rows: [
    big(w.title, DEEP, 28), lead(w.text), ...showpiece(w.cert),
    middle(`<table cellpadding="0" cellspacing="0" border="0"><tr><td width="190" height="190" align="center" valign="middle" background="${SITE}/mail/ring-{{Ring}}.png" style="width:190px;height:190px;background-image:url('${SITE}/mail/ring-{{Ring}}.png');background-size:190px 190px;background-repeat:no-repeat;color:${INK}"><strong style="font-size:44px;line-height:1.1">{{Score}}</strong><br><span style="font-size:14px;color:${SOFT}">${w.of} {{Max}}</span></td></tr></table>`),
    middle(push(w.button, `${SITE}/grades`)), center(`<p style="margin:0;font-size:14px;line-height:1.7;color:${SOFT}">${w.note}</p>`),
  ] }),
});

const LAMPS = `<table align="center" dir="ltr" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr>${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<td style="padding:0 4px"><table cellpadding="0" cellspacing="0" border="0"><tr><td width="28" height="28" align="center" bgcolor="${LIT}" style="width:28px;height:28px;background-color:${LIT};border:2px solid #c08f00;border-radius:18px;font-size:13px;font-weight:bold;color:#1d1600">${n}</td></tr></table></td>`).join("")}</tr></table>`;
const board = (x, w) => ({
  id: `board-${x.lang}`, channel: "email", name: w.name, subject: w.subject,
  body: email({ ...x, rows: [
    ...showpiece(w.cert),
    big(w.title, DEEP, 40), center(`<p style="margin:0;font-size:20px;line-height:1.4;font-weight:bold;color:${SKY}">{{Course}}</p>`, "0 32px 18px"),
    center(LAMPS, "0 12px 18px"), lead(w.text), image("grad", w.alt),
    middle(push(w.button, `${SITE}/grades`, true)), center(`<p style="margin:0;font-size:14px;line-height:1.7;color:${SOFT}">${w.note}</p>`),
  ] }),
});

const hero = (x, w) => ({
  id: `hero-${x.lang}`, channel: "email", name: w.name, subject: w.subject,
  body: email({ ...x, rows: [
    big(w.title, DEEP, 28), lead(w.text),
    row(`<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${LIT}" style="background-color:${LIT};border-radius:22px;padding:12px"><table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${NAVY}" style="background-color:${NAVY};border-radius:14px;overflow:hidden">
        <tr><td style="font-size:0;line-height:0"><img src="${SITE}/mail/code.png" alt="${w.alt}" width="512" style="display:block;width:100%;height:auto;border:0"></td></tr>
        <tr><td style="padding:16px 18px 0"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="font-size:21px;font-weight:bold;color:#ffffff">{{${w.who}}}</td><td align="${x.lang === "ar" ? "left" : "right"}" style="font-size:24px;font-weight:bold;color:${LIT};white-space:nowrap"><span dir="ltr">{{Score}}/{{Max}}</span></td></tr></table></td></tr>
        <tr><td style="padding:8px 18px 16px"><table width="100%" cellpadding="0" cellspacing="0" border="0">${[["Sessions", "#7fe3ff"], ["Tasks", "#9ae6b4"], ["Quizzes", "#ff9db8"], ["Workshop", "#ffb27a"], ["Project", LIT]].map(([k, c], i) => bar(w.parts[i], k, c, x.lang === "ar")).join("")}</table></td></tr>
      </table></td></tr></table>`),
    ...showpiece(w.cert), middle(push(w.button, `${SITE}/grades`)), center(`<p style="margin:0;font-size:14px;line-height:1.7;color:${SOFT}">${w.note}</p>`),
  ] }),
});

const launch = (x, w) => ({
  id: `launch-${x.lang}`, channel: "email", name: w.name, subject: w.subject,
  body: email({ ...x, picture: "horn", alt: w.alt, rows: [
    row(`<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${LIT}" style="background-color:${LIT};padding:24px 32px 28px">
        <h1 style="margin:0;font-size:38px;line-height:1.2;color:#1d1600">${w.title}</h1>
        <p style="margin:10px 0 18px;font-size:17px;line-height:1.7;color:#1d1600">${w.text}</p>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="background-color:#ffffff;border-radius:14px;margin:0 0 20px"><tr>${[[w.course, "{{NewCourse}}"], [w.starts, "{{StartsOn}}"]].map(([l, v]) => `<td width="50%" style="padding:14px 18px;font-size:13px;line-height:1.6;color:${SOFT}">${l}<br><strong style="font-size:17px;color:${INK}">${v}</strong></td>`).join("")}</tr></table>
        <table cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${NAVY}" style="background-color:${NAVY};border-radius:10px;border-bottom:4px solid #081429"><a href="${SITE}/courses" style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">${w.button}</a></td></tr></table>
      </td></tr></table>`, "0 0 24px"),
    para(w.more),
  ] }),
});

const friends = (x, w) => ({
  id: `friends-${x.lang}`, channel: "email", name: w.name, subject: w.subject,
  body: email({ ...x, picture: "car", alt: w.alt, rows: [
    title(w.title), para(w.text),
    row(`<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#0b7f70" style="background-color:#0b7f70;border-radius:${x.lang === "ar" ? "0 16px 16px 0" : "16px 0 0 16px"};padding:18px 22px;font-size:14px;line-height:1.7;color:#ffffff">${w.code}<br><strong dir="ltr" style="font-family:${MONO};font-size:26px">{{Coupon}}</strong><br>${w.until} {{Until}}</td><td width="36%" align="center" bgcolor="${LIT}" style="background-color:${LIT};border-radius:${x.lang === "ar" ? "16px 0 0 16px" : "0 16px 16px 0"};border-${x.lang === "ar" ? "right" : "left"}:4px dashed #ffffff;padding:14px 8px;font-size:18px;line-height:1.3;font-weight:bold;color:#1d1600">${w.off}<br><span dir="ltr" style="font-size:36px">{{Discount}}</span></td></tr></table>`),
    button(w.button, `${WHATSAPP}?text=${encodeURIComponent(w.message)}`),
  ] }),
});

const DESIGNED = [
  badge(ar, { name: "إيميل 4: كارنيه الفريق (عربي)", subject: "كارنيه EGY STEM بتاعك جاهز يا {{NameAr}}", alt: "ذكي ماسك بورد أردوينو", who: "NameAr", start: "StartAr", first: "أول حصة", team: "الفريق", title: "أهلاً بيك في الفريق يا {{NameAr}}", text: "ده الكارنيه بتاعك وعليه كود الطالب. هنبني سوا إشارة مرور وعربية روبوت ومشاريع تانية، خطوة بخطوة.", button: "الدخول للمنصة", note: "الدخول بالإيميل والباسورد بتوع التسجيل. وياريت كتابة كود الطالب في أي رسالة لينا." }),
  badge(en, { name: "إيميل 4: كارنيه الفريق (إنجليزي)", subject: "Your EGY STEM badge is ready, {{Name}}", alt: "Zaki holding an Arduino board", who: "Name", start: "Start", first: "First session", team: "Team", title: "Welcome to the team, {{Name}}", text: "This is your badge, with your student code. Together we'll build a traffic light, a robot car and more, step by step.", button: "Open the platform", note: "Log in with the email and password you signed up with, and mention your student code whenever you write to us." }),
  gauge(ar, { name: "إيميل 6: عدّاد الدرجة والشهادة (عربي)", subject: "شهادتك ودرجتك في {{Course}} يا {{NameAr}}", alt: "ذكي وفريدة ماسكين الشهادة", title: "مبروك يا {{NameAr}}، الكورس خلص بنجاح", text: "دي شهادة <strong>{{Course}}</strong>، وتحتها الدرجة النهائية.", cert: "شهادة EGY STEM", of: "من", button: "كل الدرجات", note: "الشهادة مرفقة مع الإيميل كملف PDF للطباعة أو المشاركة." }),
  gauge(en, { name: "إيميل 6: عدّاد الدرجة والشهادة (إنجليزي)", subject: "Your {{Course}} certificate and score, {{Name}}", alt: "Zaki and Farida holding the certificate", title: "Congratulations, {{Name}}. You finished the course", text: "Here is your certificate for <strong>{{Course}}</strong>, with your final score below it.", cert: "Your EGY STEM certificate", of: "out of", button: "See all your grades", note: "Your certificate is attached as a PDF, ready to print or share." }),
  board(ar, { name: "إيميل 7: لوحة التخرّج والشهادة (عربي)", subject: "مبروك التخرّج يا {{NameAr}}", alt: "ذكي وفريدة ماسكين الشهادة", cert: "شهادة EGY STEM", title: "مبروك يا {{NameAr}}", text: "كل اللمبات نوّرت، والكورس خلص بنجاح. الدرجة النهائية: <strong dir=\"ltr\">{{Score}} / {{Max}}</strong>", button: "كل الدرجات", note: "الشهادة مرفقة مع الإيميل كملف PDF للطباعة أو المشاركة." }),
  board(en, { name: "إيميل 7: لوحة التخرّج والشهادة (إنجليزي)", subject: "You graduated, {{Name}}", alt: "Zaki and Farida holding the certificate", cert: "Your EGY STEM certificate", title: "Congratulations, {{Name}}", text: "Every lamp is lit and the course is complete. Your final score: <strong>{{Score}} / {{Max}}</strong>", button: "See all your grades", note: "Your certificate is attached as a PDF, ready to print or share." }),
  hero(ar, { name: "إيميل 8: كارت البطل والشهادة (عربي)", subject: "كارت البطل بتاعك يا {{NameAr}}", alt: "فريدة بتكتب كود", who: "NameAr", title: "كارت البطل بتاعك يا {{NameAr}}", text: "ده كل اللي اتعمل في <strong>{{Course}}</strong>، جزء جزء، وتحته الشهادة.", cert: "شهادة EGY STEM", parts: ["الحصص", "المهام", "الكويزات", "الورشة", "المشروع"], button: "كل الدرجات", note: "الشهادة مرفقة مع الإيميل كملف PDF للطباعة أو المشاركة." }),
  hero(en, { name: "إيميل 8: كارت البطل والشهادة (إنجليزي)", subject: "Your hero card, {{Name}}", alt: "Farida writing code", who: "Name", title: "Your hero card, {{Name}}", text: "Everything you did in <strong>{{Course}}</strong>, part by part, with your certificate below.", cert: "Your EGY STEM certificate", parts: ["Sessions", "Tasks", "Quizzes", "Workshop", "Project"], button: "See all your grades", note: "Your certificate is attached as a PDF, ready to print or share." }),
  launch(ar, { name: "إيميل 9: التسجيل مفتوح (عربي)", subject: "التسجيل فتح: {{NewCourse}}", alt: "فريدة بتعلن عن الكورس", title: "التسجيل فتح", text: "أهلاً {{NameAr}}، كورس جديد بدأ التسجيل فيه: برمجة وإلكترونيات ومشاريع حقيقية بإيدك.", course: "الكورس", starts: "يبدأ", button: "احجز مكانك", more: "الأماكن بتتفعّل بترتيب الحجز. ولو فيه أخ أو صاحب مهتم، ممكن يوصله الإيميل ده كمان." }),
  launch(en, { name: "إيميل 9: التسجيل مفتوح (إنجليزي)", subject: "Registration is open: {{NewCourse}}", alt: "Farida announcing the course", title: "Registration is open", text: "Hi {{Name}}, a new course is open: programming, electronics and real projects you build yourself.", course: "Course", starts: "Starts", button: "Book your place", more: "Places are confirmed in booking order. If a friend or a sibling is interested, feel free to forward this email." }),
  friends(ar, { name: "إيميل 12: كوبون الأصحاب (عربي)", subject: "كوبون خصم ليك ولصاحبك يا {{NameAr}}", alt: "ذكي وفريدة بيبنوا عربية روبوت", title: "التعلّم مع الأصحاب أحلى يا {{NameAr}}", text: "الكوبون ده ليك ولصاحبك على الكورس الجاي. كل اللي محتاجينه الكود اللي تحت وقت الحجز.", code: "كود الكوبون", until: "لحد", off: "خصم", button: "احجز على واتساب", message: "أهلاً، عاوز أحجز بكوبون الأصحاب" }),
  friends(en, { name: "إيميل 12: كوبون الأصحاب (إنجليزي)", subject: "A coupon for you and a friend, {{Name}}", alt: "Zaki and Farida building a robot car", title: "Learning is better with a friend, {{Name}}", text: "This coupon is for you and a friend on the next course. Just mention the code when you book.", code: "Coupon code", until: "Until", off: "Save", button: "Book on WhatsApp", message: "Hi, I'd like to book with the friends coupon" }),
];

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
  ...DESIGNED,
];

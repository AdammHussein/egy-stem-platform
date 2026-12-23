// The starting welcome email. Admins edit their own copy on the Messages page.
const SITE = "https://adammhussein.github.io/egy-stem-platform/login";

export const WELCOME_EMAIL = {
  name: "Welcome to Level 1",
  channel: "email",
  subject: "Welcome to EGY STEM Level 1, {{Name}}",
  body: `<table width="100%" bgcolor="#0b3c49" cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;font-family:Arial,sans-serif">
  <tr><td align="center" style="padding:24px 8px">
    <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:#82c8e5;border-radius:10px;overflow:hidden;color:#000000">
      <tr><td style="padding:20px">
        <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td align="left" width="50%"><img src="https://ik.imagekit.io/plze1lhzv/Eg%20stem%2002%20small.png?updatedAt=1752767446503" alt="EGY STEM" style="max-width:250px;width:100%;height:auto"></td>
          <td align="right" width="50%"><img src="https://ik.imagekit.io/plze1lhzv/STEM%20Logos1.png" alt="STEM schools" style="max-width:250px;width:100%;height:auto"></td>
        </tr></table>
      </td></tr>
      <tr><td align="center" style="padding:0 20px"><h2 style="color:#000000;margin:0;font-size:24px">WELCOME TO LEVEL 1 ARDUINO &amp; ROBOTICS – JULY 2026!</h2></td></tr>
      <tr><td style="padding:20px;font-size:15px;line-height:1.8;color:#000000">
        Hi <strong>{{Name}}</strong>,<br><br>
        Welcome to the beginning of your robotics journey! We're excited to have you join the EGY STEM family and take your first step into the fascinating world of Arduino, electronics, and programming.<br><br>
        Throughout Level 1, you'll learn the essential foundations of robotics by building exciting hands-on projects using Arduino, LEDs, sensors, motors, displays, and many other electronic components.<br><br>
        No previous experience is required. We'll guide you step by step as you develop programming skills, engineering thinking, creativity, and problem-solving abilities in a fun and practical learning environment.
      </td></tr>
      <tr><td align="center" style="padding:20px">
        <table cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr>
          <td align="center" style="background-color:#ff6f3c;color:#000000;font-weight:bold;font-size:16px;padding:15px 28px;border-radius:8px">Student Code<br><span style="font-size:22px">{{SCODE}}</span></td>
        </tr></table>
      </td></tr>
      <tr><td align="center" style="padding:0 20px 20px"><a href="${SITE}" style="background-color:#0b3c49;color:#ffffff;padding:14px 28px;text-decoration:none;font-weight:bold;border-radius:6px;display:inline-block">Open the platform</a></td></tr>
      <tr><td style="padding:0 20px 20px;font-size:14px;line-height:1.7;color:#000000">
        Please keep your student code in a safe place, and mention it whenever you contact us. To watch sessions, submit assignments, and track your progress, open the platform and log in with your own email and password.<br><br>
        Get ready to explore, build, experiment, and discover how exciting engineering can be. <strong>Welcome to Level 1.</strong> We can't wait to see what you'll create!
      </td></tr>
      <tr><td align="center" style="padding:20px">
        <a href="https://wa.me/201554883300" style="background-color:#ffffff;color:#0b3c49;padding:12px 22px;text-decoration:none;font-weight:bold;border-radius:6px;display:inline-block">Need Help? Contact Us on WhatsApp</a><br><br>
        <a href="https://www.facebook.com/EGY.STEM.EDU/" style="color:#000000;text-decoration:none;font-weight:bold">Visit our Facebook Page</a>
      </td></tr>
      <tr><td align="center" style="background:#0b3c49;color:#ffffff;padding:18px;font-size:13px">© 2026 EGY STEM • Inspiring the Next Generation of Engineers &amp; Innovators</td></tr>
    </table>
  </td></tr>
</table>`,
};

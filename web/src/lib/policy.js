// The privacy page and the terms, word for word in both languages. Keep it true: change it when the site changes what it stores.

export const CONTACT = { email: "info@egystem.org", phone: "0155 4883300", tel: "+201554883300" };
export const POLICY_DATE = "2026-12-26";

export const POLICY = {
  ar: {
    title: "الخصوصية والشروط",
    lead: "الصفحة دي مكتوبة لولي الأمر والطالب: بنجمع إيه، وليه، ومين بيشوفه، وإيه الاتفاق بينا.",
    updated: "آخر تحديث: {date}",
    privacy: "الخصوصية",
    terms: "شروط الاشتراك",
    contact: "كلّمنا",
    contactLead: "لأي سؤال عن البيانات أو الاشتراك، أو لو عايز تشوف بياناتك أو تعدّلها أو تمسحها:",
    email: "الإيميل",
    phone: "التليفون والواتساب",
    privacySections: [
      { h: "بنجمع إيه", list: [
        "بيانات الطالب: الاسم، والإيميل، ورقم الواتساب، والمرحلة العمرية، والمحافظة، والمدرسة أو الكلية، والسنة الدراسية.",
        "بيانات ولي الأمر لو الطالب أقل من 18 سنة: الاسم، والرقم، وصلة القرابة.",
        "شغل الطالب في الكورس: الحضور، والمهام وملفاتها، والكويزات، والدرجات، والكومنتات.",
        "محادثات المساعد الذكي (ذكي أو فريدة).",
        "الجهاز المسجّل منه الدخول، عشان الحساب يفضل لصاحبه.",
      ] },
      { h: "بنستخدمها في إيه", list: [
        "تشغيل الكورس، ومتابعة مستوى الطالب، وعمل الشهادة.",
        "التواصل مع الطالب وولي الأمر عن الحصص والمهام والمستوى.",
        "مش بنبيع البيانات لأي حد، ومش بنستخدمها عشان نوجّه إعلانات للطلاب.",
      ] },
      { h: "مين بيشوفها", list: [
        "المينتور بيشوف شغل الطلاب اللي معاه بس.",
        "المحاضر بيشوف طلاب الكورسات بتاعته.",
        "بيانات ولي الأمر بتشوفها الإدارة بس.",
        "باقي الطلاب ما بيشوفوش درجات الطالب ولا كومنتاته. الاسم والنقاط بيظهروا في لوحة المتصدرين لو الطالب اختار يشارك فيها.",
      ] },
      { h: "الأطفال وموافقة ولي الأمر", list: [
        "الطالب الأقل من 18 سنة لازم يكتب بيانات ولي أمره قبل ما يطلب أي كورس.",
        "المساعد الذكي ما بيشتغلش معاه غير بعد ما نتأكد من موافقة ولي الأمر.",
      ] },
      { h: "المساعد الذكي", list: [
        "المساعد برنامج مش إنسان، وممكن يغلط. راجع المعلومة المهمة مع المحاضر.",
        "المحادثات بتتحفظ، والمحاضر والإدارة يقدروا يراجعوها.",
        "ما تكتبش فيها رقمك أو عنوانك أو كلمة المرور.",
      ] },
      { h: "بنحتفظ بيها قد إيه", list: [
        "بنحتفظ ببيانات الطالب وشغله سنة بعد نهاية الكورس، وبعدها بنمسحها.",
        "الشهادة واسم صاحبها وكوده بيفضلوا موجودين بعد السنة.",
      ] },
      { h: "حقوقك", p: "تقدر تطلب تشوف بياناتك أو بيانات ابنك أو بنتك، أو تعدّلها، أو تمسحها، أو تسحب موافقتك في أي وقت. لو سحبت الموافقة أو مسحت البيانات أثناء الكورس، ممكن الطالب ما يقدرش يكمّل على المنصة." },
    ],
    termsSections: [
      { h: "الحساب", list: [
        "الحساب لطالب واحد، وبيفتح على جهاز واحد في نفس الوقت.",
        "كلمة المرور مسؤولية صاحب الحساب، وما تتشاركش مع حد.",
        "البيانات لازم تكون صحيحة. الاسم بالإنجليزي هو اللي بيتكتب على الشهادة.",
      ] },
      { h: "الدفع والاسترجاع", list: [
        "الاشتراك بيتفعّل بعد ما الإدارة تتأكد من الدفع. مش بنطلب بيانات كروت على الموقع.",
        "تقدر تسترجع فلوسك لو طلبت ده قبل بداية الكورس، أو خلال أول أسبوع من بدايته.",
        "بعد أول أسبوع، الفلوس ما بترجعش.",
      ] },
      { h: "محتوى الكورس", list: [
        "الحصص والملازم متاحة طول الكورس، ولمدة أسبوع بعد نهايته، وبعدها بتتشال.",
        "الحصص والملفات ملك EGY STEM. ممنوع تسجيلها أو تصويرها أو نشرها أو بيعها.",
      ] },
      { h: "الاحترام", p: "الكلام في الكومنتات والرسايل والمحادثات لازم يكون محترم. لو حد أساء لغيره أو نشر محتوى الكورس أو شارك حسابه، من حقنا نوقف الحساب." },
    ],
  },
  en: {
    title: "Privacy and terms",
    lead: "Written for parents and students: what we collect, why, who sees it, and what we agree on.",
    updated: "Last updated: {date}",
    privacy: "Privacy",
    terms: "Terms",
    contact: "Contact us",
    contactLead: "For any question about your data or your course, or to see, correct or delete your data:",
    email: "Email",
    phone: "Phone and WhatsApp",
    privacySections: [
      { h: "What we collect", list: [
        "About the student: name, email, WhatsApp number, age group, governorate, school or college, and grade.",
        "About the parent or guardian of a student under 18: name, phone number and relation.",
        "The student's work in the course: attendance, tasks and their files, quizzes, grades and comments.",
        "Conversations with the AI assistant (Zaki or Farida).",
        "The device you are logged in on, so the account stays with its owner.",
      ] },
      { h: "What we use it for", list: [
        "Running the course, following the student's progress and making the certificate.",
        "Contacting the student and parent about sessions, tasks and progress.",
        "We don't sell this data, and we don't use it to target ads at students.",
      ] },
      { h: "Who sees it", list: [
        "A mentor sees the work of their own students only.",
        "An instructor sees the students of their own courses.",
        "Parent and guardian details are seen by the administration only.",
        "Other students don't see a student's grades or comments. A name and points show on the leaderboard only if the student chooses to take part.",
      ] },
      { h: "Children and parental consent", list: [
        "A student under 18 has to give a parent's or guardian's details before asking to join a course.",
        "The AI assistant works for them only after we confirm that the parent agrees.",
      ] },
      { h: "The AI assistant", list: [
        "The assistant is a program, not a person, and it can be wrong. Check anything important with your instructor.",
        "Conversations are saved, and instructors and the administration can review them.",
        "Don't write your phone number, address or password in it.",
      ] },
      { h: "How long we keep it", list: [
        "We keep a student's details and work for one year after the course ends, then delete them.",
        "The certificate, with its owner's name and code, stays after that year.",
      ] },
      { h: "Your rights", p: "You can ask to see, correct or delete your data or your child's, or take back your consent, at any time. If you do this during a course, the student may not be able to continue on the platform." },
    ],
    termsSections: [
      { h: "Your account", list: [
        "An account is for one student and opens on one device at a time.",
        "The password is the owner's responsibility and must not be shared.",
        "Your details must be correct. Your name in English is what goes on the certificate.",
      ] },
      { h: "Payment and refunds", list: [
        "A course opens after the administration confirms the payment. We never ask for card details on this site.",
        "You can get your money back if you ask before the course starts or during its first week.",
        "After the first week there are no refunds.",
      ] },
      { h: "Course content", list: [
        "Sessions and handouts are available during the course and for one week after it ends. Then they are removed.",
        "Sessions and files belong to EGY STEM. Recording, filming, sharing or selling them is not allowed.",
      ] },
      { h: "Respect", p: "Comments, messages and conversations must be respectful. We may close the account of anyone who insults others, shares course content or shares their account." },
    ],
  },
};

// Everything Zaki and Farida say on their own. Each entry is { en, ar, f? }: `f` is the Arabic Farida uses,
// where she speaks as a girl to a girl. House rule: always kind and polite. Never tease, blame, compare or
// order a student about; the readers can be 8 years old.
export const LINES = [
  { en: "Every small step moves the robot forward", ar: "كل خطوة صغيرة بتحرّك الروبوت لقدام" },
  { en: "I counted to ten. In binary, that's 1010", ar: "عدّيت لحد عشرة. بالثنائي تبقى 1010" },
  { en: "Code not running? A missing semicolon is a common reason", ar: "الكود مش شغال؟ ساعات بتبقى فاصلة منقوطة ناقصة" },
  { en: "Bugs are puzzles waiting for you", ar: "الأخطاء ألغاز مستنياك تحلها", f: "الأخطاء ألغاز مستنياكي تحليها" },
  { en: "I drew a square with one loop today", ar: "رسمت مربع بلوب واحدة النهارده" },
  { en: "If it blinks, it works", ar: "لو بتنوّر وتطفي يبقى شغالة" },
  { en: "Clear variable names make code easy to read", ar: "أسماء المتغيرات الواضحة بتسهّل قراية الكود" },
  { en: "Error messages are there to help", ar: "رسالة الخطأ موجودة عشان تساعدك" },
  { en: "Every try teaches us something new", ar: "كل محاولة بتعلّمنا حاجة جديدة" },
  { en: "A photo of your circuit helps before you change it", ar: "صورة للدايرة قبل التعديل بتساعد كتير" },
  { en: "My sensors say you're doing great", ar: "الحساسات بتاعتي بتقول إنك ماشي ممتاز", f: "الحساسات بتاعتي بتقول إنك ماشية ممتاز" },
  { en: "Explaining an idea to a friend helps you both", ar: "لما تشرح الفكرة لصاحبك، إنتوا الاتنين بتستفيدوا", f: "لما تشرحي الفكرة لصاحبتك، إنتوا الاتنين بتستفيدوا" },
  { en: "Saving your work often is a great habit", ar: "حفظ الشغل أول بأول عادة جميلة" },
  { en: "One motor turns me around. Two take me anywhere", ar: "موتور واحد يلفّني، واتنين يودّوني أي مكان" },
  { en: "Loops do the repeating, so you can do the thinking", ar: "اللوب بتكرر، وإنت بتفكر", f: "اللوب بتكرر، وإنتي بتفكري" },
  { en: "Changing one thing at a time makes testing easier", ar: "تغيير حاجة واحدة كل مرة بيسهّل التجربة" },
  { en: "I hugged a magnet once. We got very attached", ar: "مرة حضنت مغناطيس، ومن ساعتها وإحنا متعلقين ببعض" },
  { en: "Every expert started with one blinking light", ar: "كل خبير بدأ بلمبة بتنوّر وتطفي" },
  { en: "Asking a question is a smart move", ar: "السؤال خطوة ذكية" },
  { en: "I like building things with you", ar: "بحب أبني حاجات معاك", f: "بحب أبني حاجات معاكي" },
];

/** While the student holds them in the air, one after another. */
export const LIFTED = [
  { en: "Whoa! I'm flying", ar: "إيه ده! أنا بطير", f: "إيه ده! أنا بطير" },
  { en: "I can see the whole page from here", ar: "أنا شايف الصفحة كلها من هنا", f: "أنا شايفة الصفحة كلها من هنا" },
  { en: "Gently, please. My screws are new", ar: "بالراحة لو سمحت، المسامير لسه جديدة", f: "بالراحة لو سمحتي، المسامير لسه جديدة" },
  { en: "Is this what a drone feels like?", ar: "هو ده إحساس الدرون؟" },
  { en: "My feet are looking for the floor", ar: "رجلي بتدوّر على الأرض" },
  { en: "Altitude: high. Courage: medium", ar: "الارتفاع: عالي. الشجاعة: نص نص" },
  { en: "I forgot to install wings", ar: "نسيت أركّب جناحات" },
  { en: "Hold on tight, please", ar: "امسكني كويس لو سمحت", f: "امسكيني كويس لو سمحتي" },
  { en: "Hello, clouds", ar: "أهلاً يا سحاب" },
  { en: "Tell the robots on the ground I said hi", ar: "سلّملي على الروبوتات اللي تحت", f: "سلّميلي على الروبوتات اللي تحت" },
  { en: "Is there a landing button somewhere?", ar: "هو في زرار هبوط هنا؟" },
  { en: "Best elevator ever", ar: "أحلى أسانسير ركبته", f: "أحلى أسانسير ركبته" },
];
/** After a real fall. Never blames the student. */
export const FELL = [
  { en: "Ouch! No parts missing. I'm fine", ar: "آي! كل القطع في مكانها. أنا تمام" },
  { en: "Gravity works. Test passed", ar: "الجاذبية شغالة. الاختبار نجح" },
  { en: "Restarting… and I'm back", ar: "بعيد التشغيل… ورجعت" },
  { en: "Four stars. The landing needs work", ar: "أربع نجوم. الهبوط محتاج تظبيط" },
  { en: "Everything is spinning, like my motors", ar: "الدنيا بتلف زي المواتير بتاعتي" },
  { en: "Good thing I wear rubber feet", ar: "الحمد لله إن رجلي كاوتش" },
  { en: "One more time? Maybe with a parachute", ar: "مرة كمان؟ بس بباراشوت" },
  { en: "Shock sensor: working perfectly", ar: "حساس الصدمات شغال ممتاز" },
];
/** After being put down gently. */
export const SET_DOWN = [
  { en: "Smooth landing. Thank you", ar: "هبوط ناجح. شكراً" },
  { en: "I like this spot", ar: "المكان ده حلو" },
  { en: "Thanks for the ride", ar: "شكراً على اللفة" },
];

export const JOKES = [
  [{ en: "Why did the robot go on holiday?", ar: "الروبوت سافر ليه؟" }, { en: "To recharge his batteries", ar: "عشان يشحن بطاريته" }],
  [{ en: "What do you call a robot who takes the long way?", ar: "تسمّي إيه الروبوت اللي بياخد السكة الطويلة؟" }, { en: "R2 detour", ar: "روبوت محتاج GPS" }],
  [{ en: "Why was the computer cold?", ar: "الكمبيوتر كان بردان ليه؟" }, { en: "It left its Windows open", ar: "ساب الويندوز مفتوح" }],
  [{ en: "What is a robot's favourite snack?", ar: "إيه أكتر أكلة الروبوت بيحبها؟" }, { en: "Computer chips", ar: "شيبس. كمبيوتر شيبس" }],
  [{ en: "Where do websites keep their biscuits?", ar: "المواقع بتشيل البسكويت فين؟" }, { en: "In the cookies folder", ar: "في فولدر الـ cookies" }],
  [{ en: "Why do bees make good programmers?", ar: "النحل شاطر في البرمجة ليه؟" }, { en: "They work so well together", ar: "بيشتغل خلية واحدة" }],
  [{ en: "What did the LED say to the battery?", ar: "اللمبة قالت إيه للبطارية؟" }, { en: "You light up my day", ar: "نوّرتي يومي" }],
  [{ en: "Why did the maths book call a friend?", ar: "كتاب الرياضة كلّم صاحبه ليه؟" }, { en: "It had so many problems to share", ar: "عنده مسائل كتير" }],
  [{ en: "How does a robot eat salsa?", ar: "الروبوت بياكل الشيبسي إزاي؟" }, { en: "With microchips", ar: "بالمايكروشيب" }],
  [{ en: "Why did the computer mouse visit the doctor?", ar: "ماوس الكمبيوتر راح للدكتور ليه؟" }, { en: "It kept clicking", ar: "كان بيطقطق" }],
  [{ en: "What does a calm wire say?", ar: "السلك الهادي بيقول إيه؟" }, { en: "I like to stay grounded", ar: "أنا موصّل بالأرضي" }],
  [{ en: "Why did the resistor leave the party early?", ar: "المقاومة مشيت من الحفلة بدري ليه؟" }, { en: "The current was too strong", ar: "التيار كان عالي عليها" }],
];

// `do` is what happens after a yes.
export const QUESTIONS = [
  { q: { en: "Would you like to hear a joke?", ar: "تحب تسمع نكتة؟", f: "تحبي تسمعي نكتة؟" }, no: { en: "No problem. Another time", ar: "ولا يهمك، وقت تاني" }, do: "joke" },
  { q: { en: "Would you like to see me dance?", ar: "تحب تشوفني وأنا برقص؟", f: "تحبي تشوفيني وأنا برقص؟" }, yes: { en: "Music, please", ar: "مزيكا لو سمحت", f: "مزيكا لو سمحتي" }, no: { en: "That's fine", ar: "تمام، مفيش مشكلة" }, do: "dance" },
  { q: { en: "Shall I do five push-ups?", ar: "ألعب 5 ضغط؟" }, no: { en: "My motors thank you", ar: "الموتورات بتشكرك" }, do: "pushups" },
  { q: { en: "May I have a snack?", ar: "ممكن حاجة آكلها؟" }, no: { en: "That's okay, I'm charged", ar: "ولا يهمك، أنا مشحون", f: "ولا يهمك، أنا مشحونة" }, do: "feed" },
  { q: { en: "Would you like a quick game?", ar: "تحب نلعب لعبة سريعة؟", f: "تحبي نلعب لعبة سريعة؟" }, no: { en: "Okay, maybe later", ar: "تمام، ممكن بعدين" }, do: "game" },
  { q: { en: "Shall we focus together for 25 minutes?", ar: "نركّز سوا 25 دقيقة؟" }, no: { en: "Okay. I'm here when you're ready", ar: "تمام، أنا موجود وقت ما تحب", f: "تمام، أنا موجودة وقت ما تحبي" }, do: "focus" },
  { q: { en: "Did you drink some water today?", ar: "شربت مية النهارده؟", f: "شربتي مية النهارده؟" }, yes: { en: "Well done", ar: "برافو عليك", f: "برافو عليكي" }, no: { en: "A glass of water would be lovely now", ar: "كوباية مية دلوقتي هتبقى حلوة" } },
  { q: { en: "May I take a short nap?", ar: "ممكن أنام شوية؟" }, yes: { en: "Thank you. Five minutes", ar: "شكراً، خمس دقايق بس" }, no: { en: "Okay, I'll stay with you", ar: "حاضر، هفضل معاك", f: "حاضر، هفضل معاكي" }, do: "nap" },
];

export const SCENE_QUESTIONS = {
  snow: { q: { en: "Shall we build a snowman?", ar: "نبني راجل تلج سوا؟" }, no: { en: "Okay, let's enjoy the snow", ar: "تمام، نتفرج على التلج" }, do: "build" },
  rain: { q: { en: "May I jump in the puddle?", ar: "ممكن أنط في المية؟" }, no: { en: "Okay, I'll stay dry", ar: "حاضر، هفضل ناشف", f: "حاضر، هفضل ناشفة" }, do: "puddle" },
  beach: { q: { en: "Shall we build a sandcastle?", ar: "نبني قلعة رمل سوا؟" }, no: { en: "Okay, let's enjoy the sun", ar: "تمام، نستمتع بالشمس" }, do: "build" },
};

export const MOOD_LINES = {
  sleepy: [{ en: "Good morning. Starting up slowly", ar: "صباح الخير. بفتح واحدة واحدة" }, { en: "Good morning. It's nice to see you", ar: "صباح النور. مبسوط إني شفتك", f: "صباح النور. مبسوطة إني شفتك" }],
  hungry: [{ en: "Is it nearly lunch time?", ar: "قرّب ميعاد الغدا؟" }, { en: "I think I smell koshari", ar: "شامم ريحة كشري", f: "شامة ريحة كشري" }],
  hyped: [{ en: "Full battery. Let's build something", ar: "البطارية مليانة. يلا نبني حاجة" }, { en: "Best time of day to build things", ar: "أحلى وقت نبني فيه حاجة" }],
  tired: [{ en: "It's late. A good sleep helps you remember", ar: "الوقت اتأخر. النوم الكويس بيساعد على التذكّر" }, { en: "My battery is low. A rest would do us both good", ar: "بطاريتي قربت تخلص. الراحة هتفيدنا إحنا الاتنين" }],
};

export const SCENE_LINES = {
  snow: [{ en: "This coat is so warm", ar: "البالطو ده دافي أوي" }, { en: "Snow in Cairo. Only on this website", ar: "تلج في القاهرة. في الموقع ده بس" }],
  rain: [{ en: "I love the sound of rain", ar: "بحب صوت المطر" }, { en: "I brought an umbrella", ar: "جبت الشمسية معايا" }],
  beach: [{ en: "There's sand in my gears", ar: "الرمل دخل في التروس" }, { en: "Sun, sea and circuits", ar: "شمس وبحر ودواير" }],
};

export const SAY = {
  woken: { en: "Hello again. I had a lovely dream", ar: "أهلاً تاني. كنت بحلم حلم حلو" },
  hi: { en: "Hi there", ar: "أهلاً بيك", f: "أهلاً بيكي" },
  looking: { en: "That looks interesting. May I see?", ar: "شكلها حاجة حلوة. ممكن أشوف معاك؟", f: "شكلها حاجة حلوة. ممكن أشوف معاكي؟" },
  fit: { en: "New outfit. Thank you, I like it", ar: "لبس جديد. شكراً، عجبني" },
  joke: { en: "Ba dum tss", ar: "طراخ تش" },
  yum: { en: "Delicious. Thank you", ar: "طعمها حلو، شكراً" },
  battery: { en: "9 volts, my favourite. Thank you", ar: "9 فولت، المفضلة عندي. شكراً" },
  full: { en: "Thank you, I'm full now", ar: "شكراً، أنا شبعت" },
  hungryNow: { en: "Thank you. What should I try?", ar: "شكراً ليك. تختارلي إيه؟", f: "شكراً ليكي. تختاريلي إيه؟" },
  pushupsDone: { en: "Five. That was good exercise", ar: "خمسة. تمرين جميل" },
  focusOn: { en: "Let's focus. 25 minutes together", ar: "يلا نركّز. 25 دقيقة سوا" },
  focusDone: { en: "Well done, 25 minutes. Time for a nice break", ar: "برافو، 25 دقيقة كاملة. وقت راحة حلوة" },
  focusOff: { en: "Okay, good work so far", ar: "تمام، شغل جميل لحد هنا" },
  breakTime: { en: "An hour of good work. A little stretch would feel nice", ar: "ساعة شغل جميلة. شوية راحة وفرد ضهر هيفرقوا" },
  signOn: { en: "I'll hold on to that for you", ar: "همسكهالك" },
  signDone: { en: "All done. Great job", ar: "خلصت. شغل ممتاز" },
  snowman: { en: "Our snowman looks happy", ar: "راجل التلج بتاعنا شكله مبسوط" },
  castle: { en: "What a lovely castle", ar: "قلعة جميلة" },
  smash: { en: "We can build another one", ar: "نقدر نبني واحد تاني" },
  splash: { en: "Splash", ar: "طرطشة" },
  goal: { en: "Goal", ar: "جول" },
  tan: { en: "Solar charging", ar: "بشحن بالطاقة الشمسية" },
  game: { en: "{n} caught. Well played. Your best is {best}", ar: "لمّيت {n}. لعب حلو. أحسن نتيجة ليك {best}", f: "لمّيتي {n}. لعب حلو. أحسن نتيجة ليكي {best}" },
  record: { en: "{n} caught. That's your new record", ar: "لمّيت {n}. ده رقمك القياسي الجديد", f: "لمّيتي {n}. ده رقمك القياسي الجديد" },
};

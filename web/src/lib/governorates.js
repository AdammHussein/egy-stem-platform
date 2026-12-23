// Egypt's 27 governorates: [saved value (English), Arabic].
export const GOVERNORATES = [
  ["Cairo", "القاهرة"], ["Giza", "الجيزة"], ["Alexandria", "الإسكندرية"], ["Qalyubia", "القليوبية"], ["Sharqia", "الشرقية"],
  ["Dakahlia", "الدقهلية"], ["Gharbia", "الغربية"], ["Monufia", "المنوفية"], ["Beheira", "البحيرة"], ["Kafr El Sheikh", "كفر الشيخ"],
  ["Damietta", "دمياط"], ["Port Said", "بورسعيد"], ["Ismailia", "الإسماعيلية"], ["Suez", "السويس"], ["Fayoum", "الفيوم"],
  ["Beni Suef", "بني سويف"], ["Minya", "المنيا"], ["Assiut", "أسيوط"], ["Sohag", "سوهاج"], ["Qena", "قنا"], ["Luxor", "الأقصر"],
  ["Aswan", "أسوان"], ["Red Sea", "البحر الأحمر"], ["New Valley", "الوادي الجديد"], ["Matrouh", "مطروح"],
  ["North Sinai", "شمال سيناء"], ["South Sinai", "جنوب سيناء"],
];
export const governorateName = (value, locale) => (locale === "ar" && GOVERNORATES.find(([v]) => v === value)?.[1]) || value || "";

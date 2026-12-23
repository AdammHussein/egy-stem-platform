/** One application's fields and answers as text, the same for its owner, the admin and the Excel file. */
export function answerText(t) {
  const word = (v) => (v === "yes" || v === "no" ? t(`zaki.${v}`) : v || "");
  return {
    word,
    grade: (x) => (/^1[0-2]$/.test(x.grade) ? t("join.gradeN", { n: x.grade }) : x.grade || ""),
    levels: (x) => (x.levels || []).map((n) => t("join.levelN", { n })).join(t("common.comma")),
  };
}

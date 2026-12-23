// The name a student goes by across the site, and the short name for certificates.

/** The full English name, as kept on the account (which holds up to 80 characters). */
export const accountName = (nameEn) => String(nameEn || "").trim().replace(/\s+/g, " ").slice(0, 80).trim();

const JOINS_NEXT = /^(abd|abdel|abdul|abdal|abou|abu|abo|el|al|bin|ben|ibn|om|um|umm)$/i; // "Abd El Rahman", "El Sayed", "Abu Bakr"
const JOINS_BACK = /^((el|al)[- ]?)?(din|deen|dine|eldin|aldin|eldeen|aldeen)$/i; // "Nour El Din"

/** First and second name: "Mariam Ahmed Ali" -> "Mariam Ahmed". Names written in parts stay whole: "Abd El Rahman Mohamed". */
export function firstTwoNames(full) {
  const names = [];
  let open = "";
  for (const w of String(full || "").trim().split(/\s+/).filter(Boolean)) {
    const part = open ? `${open} ${w}` : w;
    open = "";
    if (JOINS_NEXT.test(w)) open = part;
    else if (names.length && JOINS_BACK.test(part)) names[names.length - 1] += ` ${part}`;
    else names.push(part);
  }
  if (open) names.push(open);
  return names.slice(0, 2).join(" ").replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
}

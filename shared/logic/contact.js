// Phone numbers and email addresses, checked the same way on every form. firestore.rules repeat the shape.

/** [country, dialling code]. Arab countries first; pages show the names in the visitor's language. */
export const COUNTRIES = `EG20 SA966 AE971 KW965 QA974 BH973 OM968 JO962 PS970 LB961 SY963 IQ964 YE967 LY218 SD249 TN216 DZ213 MA212 MR222 SO252 DJ253 KM269
AF93 AL355 AD376 AO244 AR54 AM374 AU61 AT43 AZ994 BD880 BY375 BE32 BZ501 BJ229 BT975 BO591 BA387 BW267 BR55 BN673 BG359 BF226 BI257 KH855 CM237 CA1 CV238 CF236 TD235 CL56 CN86 CO57
CG242 CD243 CR506 CI225 HR385 CU53 CY357 CZ420 DK45 EC593 SV503 GQ240 ER291 EE372 SZ268 ET251 FJ679 FI358 FR33 GA241 GM220 GE995 DE49 GH233 GR30 GT502 GN224 GW245 GY592 HT509 HN504
HK852 HU36 IS354 IN91 ID62 IR98 IE353 IL972 IT39 JP81 KZ7 KE254 XK383 KG996 LA856 LV371 LS266 LR231 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MU230 MX52 MD373 MC377 MN976
ME382 MZ258 MM95 NA264 NP977 NL31 NZ64 NI505 NE227 NG234 MK389 NO47 PK92 PA507 PG675 PY595 PE51 PH63 PL48 PT351 KR82 RO40 RU7 RW250 WS685 SM378 SN221 RS381 SC248 SL232 SG65 SK421 SI386
ZA27 SS211 ES34 LK94 SR597 SE46 CH41 TW886 TJ992 TZ255 TH66 TL670 TG228 TO676 TR90 TM993 UG256 UA380 GB44 US1 UY598 UZ998 VE58 VN84 ZM260 ZW263`
  .split(/\s+/).map((x) => [x.slice(0, 2), x.slice(2)]);
const dialOf = Object.fromEntries(COUNTRIES);
const FIRST = { 1: "US", 7: "RU" }; // codes two countries share

/** Digits only, with Arabic and Persian digits turned into 0-9. */
export const digits = (v) => String(v ?? "").replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6f0).replace(/\D/g, "");

/** Any saved number, old ones without a country code included (those are Egyptian): { country, number }. */
export function readPhone(v) {
  const d = digits(v);
  const s = String(v ?? "").trim();
  if (!s.startsWith("+") && !d.startsWith("00") && !/^201\d{9}$/.test(d)) return { country: "EG", number: d.replace(/^0+/, "") };
  const all = d.replace(/^00/, "");
  const dial = [3, 2, 1].map((n) => all.slice(0, n)).find((x) => COUNTRIES.some(([, y]) => y === x));
  if (!dial) return { country: "EG", number: all };
  return { country: FIRST[dial] || COUNTRIES.find(([, y]) => y === dial)[0], number: all.slice(dial.length) };
}

/** How a number is saved: +201001234567. The 0 people write before a local number is dropped. Empty stays empty. */
export function writePhone(country, number) {
  const n = digits(number).replace(country === "IT" ? /^$/ : /^0+/, "");
  return n ? `+${dialOf[country]}${n}` : "";
}
export const cleanPhone = (v) => { const p = readPhone(v); return writePhone(p.country, p.number); };

/** Egyptian mobiles are checked exactly, other countries by length. */
export const phoneOk = (v) => (/^\+20/.test(v) ? /^\+201[0125]\d{8}$/ : /^\+[1-9]\d{7,14}$/).test(v);
export const samePhone = (a, b) => Boolean(cleanPhone(a)) && cleanPhone(a) === cleanPhone(b);

/** What an email box accepts while typing: no spaces and no Arabic letters. */
export const emailText = (v) => String(v).replace(/[^\x21-\x7e]/g, "");
export const emailOk = (v) => /^[A-Za-z0-9._%+'-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(String(v).trim());

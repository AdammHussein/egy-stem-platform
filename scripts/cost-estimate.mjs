#!/usr/bin/env node
// Video infrastructure cost estimate (spec section 3: must stay under $200/year).
//   npm run cost                       defaults below
//   npm run cost -- --hours 20000      what-if: more viewing
//
// Prices: Cloudflare R2 standard storage, list prices as of Dec 2026. Check
// https://developers.cloudflare.com/r2/pricing/ before relying on them.
// Assumptions are the spec's numbers plus the bitrates video/encode.mjs produces.

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};

const A = {
  contentHoursPerYear: arg("content", 50),   // ~3 courses x 16 h, rounded up
  viewingHoursPerYear: arg("hours", 12000),  // spec minimum
  share720: arg("share720", 0.6),           // fraction of viewing at 720p (rest 480p)
  years: arg("years", 1),                    // content accumulates; year N stores N years of video
};

// Total bits per second of each rendition (video + 96k audio) from encode.mjs.
const KBPS = { r480: 800 + 96, r720: 1400 + 96 };
const SEGMENT_SEC = 6;

const R2 = {
  storagePerGbMonth: 0.015,
  classAPerMillion: 4.5,   // writes (uploads)
  classBPerMillion: 0.36,  // reads (segment + playlist GETs)
  egressPerGb: 0,          // R2 has no egress fees
  free: { storageGb: 10, classAMillionPerMonth: 1, classBMillionPerMonth: 10 },
};

const GB = (kbps, hours) => (kbps * 1000 * hours * 3600) / 8 / 1e9;

// Storage: both renditions of every hour of content.
const storedGb = GB(KBPS.r480 + KBPS.r720, A.contentHoursPerYear * A.years);
const storageMonthly = Math.max(0, storedGb - R2.free.storageGb) * R2.storagePerGbMonth;

// Bandwidth (free on R2, shown because the spec asks for it).
const bandwidthGb = GB(KBPS.r720, A.viewingHoursPerYear * A.share720) + GB(KBPS.r480, A.viewingHoursPerYear * (1 - A.share720));

// Reads: one GET per 6-second segment, plus ~2 playlist GETs per 30 minutes watched.
const segmentGetsPerYear = (A.viewingHoursPerYear * 3600) / SEGMENT_SEC;
const playlistGetsPerYear = A.viewingHoursPerYear * 2 * 2;
const classBMonthlyM = (segmentGetsPerYear + playlistGetsPerYear) / 12 / 1e6;
const classBMonthly = Math.max(0, classBMonthlyM - R2.free.classBMillionPerMonth) * R2.classBPerMillion;

// Writes: uploading every segment of new content once (two renditions), spread over the year.
const classAPerYearM = ((A.contentHoursPerYear * 3600) / SEGMENT_SEC) * 2 / 1e6;
const classAMonthly = Math.max(0, classAPerYearM / 12 - R2.free.classAMillionPerMonth) * R2.classAPerMillion;

// Key endpoint: one getKey call per video opened (not per segment). Cloud Functions' free tier is
// 2M invocations/month; at ~4 opens per viewing hour this is ~4k/month.
const keyCallsPerMonth = (A.viewingHoursPerYear * 4) / 12;
const functionsMonthly = keyCallsPerMonth > 2e6 ? ((keyCallsPerMonth - 2e6) / 1e6) * 0.4 : 0;

const monthly = storageMonthly + classBMonthly + classAMonthly + functionsMonthly;
const yearly = monthly * 12;

const usd = (n) => `$${n.toFixed(2)}`;
console.log("EGY STEM video cost estimate (Cloudflare R2 + Firebase)\n");
console.log(`Content stored         ${A.contentHoursPerYear * A.years} h  ->  ${storedGb.toFixed(1)} GB (480p + 720p)`);
console.log(`Viewing                ${A.viewingHoursPerYear.toLocaleString()} h/year  ->  ${(bandwidthGb / 1000).toFixed(2)} TB/year bandwidth`);
console.log(`Segment reads          ${(classBMonthlyM).toFixed(2)} M/month (free up to ${R2.free.classBMillionPerMonth} M)`);
console.log(`Key requests           ${Math.round(keyCallsPerMonth).toLocaleString()}/month (free up to 2,000,000)\n`);
console.log(`R2 storage             ${usd(storageMonthly)}/month`);
console.log(`R2 reads (Class B)     ${usd(classBMonthly)}/month`);
console.log(`R2 uploads (Class A)   ${usd(classAMonthly)}/month`);
console.log(`R2 egress              ${usd(0)} (R2 has no egress fees)`);
console.log(`Cloud Functions        ${usd(functionsMonthly)}/month`);
console.log("-".repeat(44));
console.log(`Total                  ${usd(monthly)}/month  =  ${usd(yearly)}/year`);
console.log(`Budget                 $200.00/year  ->  ${yearly < 200 ? "OK" : "OVER BUDGET"}`);
console.log("\nNot included: a domain (~$10/year if you don't own one) and the AI assistant (its own cap in shared/assistant.config.json).");
process.exit(yearly < 200 ? 0 : 1);

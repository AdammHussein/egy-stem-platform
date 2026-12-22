#!/usr/bin/env node
/**
 * أداة اختبار نظام الفيديو المحمي (مستقلة عن الموقع).
 *
 * محلي:
 *   node tester.js --base http://localhost:8787/videos --id demo \
 *        --token test-student --token-unpaid test-unpaid --origin http://localhost:5173
 *
 * حقيقي (R2 + Firebase)، بتسجيل دخول بحساب طالب:
 *   node tester.js --base https://videos.yourdomain.com --id arduino-s1 \
 *        --apikey <FIREBASE_WEB_API_KEY> --email student@mail.com --password ****** \
 *        --unpaid-email other@mail.com --unpaid-password ****** \
 *        --origin https://egy-stem.web.app
 *
 * اختياري: --test-devices   يجرّب حد الأجهزة (بيستهلك خانات أجهزة للحساب، امسح devices/<uid> بعدها)
 */
const crypto = require("crypto");

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return !v || v.startsWith("--") ? true : v;
}

const BASE = String(arg("base", "")).replace(/\/$/, "");
const ID = arg("id", "");
const ORIGIN = arg("origin", "");
const EVIL_ORIGIN = "https://evil.example";
const DEVICE = "tester-device-0001";

if (!BASE || !ID) {
  console.error("لازم تحدد --base و --id. اقرا أول الملف للأمثلة.");
  process.exit(2);
}

const results = [];
const ok = (name, extra = "") => results.push({ s: "✅", name, extra });
const bad = (name, extra = "") => results.push({ s: "❌", name, extra });
const warn = (name, extra = "") => results.push({ s: "⚠️", name, extra });

async function get(url, opts = {}) {
  const r = await fetch(url, { redirect: "manual", ...opts });
  return { status: r.status, headers: r.headers, buf: Buffer.from(await r.arrayBuffer()) };
}

async function firebaseLogin(apiKey, email, password) {
  const r = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const j = await r.json();
  if (!j.idToken) throw new Error(j.error?.message || "login failed");
  return j.idToken;
}

const isTS = (b) => b.length > 376 && b[0] === 0x47 && b[188] === 0x47 && b[376] === 0x47;

function keyRequest(keyUri, token, device = DEVICE, extra = {}) {
  const headers = { "X-Device-Id": device, ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  return get(keyUri, { headers });
}

function ivFor(ivHex, mediaSeq, index) {
  if (ivHex) return Buffer.from(ivHex.padStart(32, "0"), "hex");
  const iv = Buffer.alloc(16);
  iv.writeUInt32BE(mediaSeq + index, 12);
  return iv;
}

async function main() {
  // ---------- التوكنات ----------
  let token = arg("token", "");
  let unpaid = arg("token-unpaid", "");
  const apikey = arg("apikey", "");
  try {
    if (!token && arg("email") && apikey) token = await firebaseLogin(apikey, arg("email"), arg("password"));
    if (!unpaid && arg("unpaid-email") && apikey) {
      unpaid = await firebaseLogin(apikey, arg("unpaid-email"), arg("unpaid-password"));
    }
  } catch (e) {
    bad("تسجيل الدخول بـFirebase", e.message);
  }

  // ---------- 1) الـmaster playlist ----------
  const masterUrl = `${BASE}/${ID}/master.m3u8`;
  let master;
  try {
    master = await get(masterUrl);
  } catch (e) {
    bad("الوصول للـmaster playlist", `${masterUrl} — ${e.message}`);
    return;
  }
  if (master.status !== 200) {
    bad("الوصول للـmaster playlist", `HTTP ${master.status} على ${masterUrl}`);
    return;
  }
  ok("الـmaster playlist متاح");
  const variants = master.buf
    .toString()
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => new URL(l, masterUrl).href);
  variants.length ? ok(`عدد الجودات: ${variants.length}`) : bad("مفيش جودات في الـmaster playlist");

  // ---------- 2) كل جودة: تشفير + مفتاح ----------
  let keyBytes = null;
  const decryptJobs = [];
  for (const [n, vUrl] of variants.entries()) {
    const label = `جودة ${n + 1}`;
    const v = await get(vUrl);
    if (v.status !== 200) {
      bad(`${label}: الـplaylist`, `HTTP ${v.status}`);
      continue;
    }
    const text = v.buf.toString();
    const keyLine = text.match(/#EXT-X-KEY:([^\n]+)/);
    if (!keyLine || !/METHOD=AES-128/.test(keyLine[1])) {
      bad(`${label}: مفيش تشفير AES-128 في الـplaylist`);
      continue;
    }
    const keyUri = new URL(keyLine[1].match(/URI="([^"]+)"/)[1], vUrl).href;
    const ivHex = (keyLine[1].match(/IV=0x([0-9a-fA-F]+)/) || [])[1];
    const seq = Number((text.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/) || [])[1] || 0);
    const segs = text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    ok(`${label}: مشفّرة AES-128، ${segs.length} قطعة`, `رابط المفتاح: ${keyUri}`);
    if (!ivHex) warn(`${label}: مفيش IV في الـplaylist`, "هيستخدم رقم القطعة، الأفضل IV عشوائي (encode.sh بيعمله)");

    const segUrl = new URL(segs[0], vUrl).href;
    const seg = await get(segUrl);
    if (seg.status !== 200) {
      bad(`${label}: أول قطعة`, `HTTP ${seg.status}`);
      continue;
    }
    isTS(seg.buf)
      ? bad(`${label}: القطعة مش مشفّرة!`, "أي حد يقدر يشغّلها مباشرة")
      : ok(`${label}: القطعة الخام مش بتتشغّل (مشفّرة فعلاً)`);
    decryptJobs.push({ label, keyUri, ivHex, seq, seg: seg.buf, segUrl });
  }
  if (!decryptJobs.length) return;
  const { keyUri, segUrl } = decryptJobs[0];

  // ---------- 3) تسريب المفتاح على التخزين العام ----------
  const leaks = [`${BASE}/${ID}/enc.key`, `${BASE}/${ID}/${ID}.key`, `${BASE}/keys/${ID}.key`, `${BASE}/${ID}.key`];
  let leaked = false;
  for (const u of leaks) {
    try {
      const r = await get(u);
      if (r.status === 200 && r.buf.length === 16) {
        bad("المفتاح متاح على التخزين العام!", u);
        leaked = true;
      }
    } catch {}
  }
  if (!leaked) ok("المفتاح مش متاح على مسارات التخزين المعروفة");

  // ---------- 4) سيرفر المفتاح ----------
  try {
    const r = await keyRequest(keyUri, "");
    r.status === 401 ? ok("بدون تسجيل دخول → 401") : bad("بدون تسجيل دخول المفروض 401", `طلع ${r.status}`);

    const r2 = await keyRequest(keyUri, "garbage-token-123");
    r2.status === 401 ? ok("توكن مزيّف → 401") : bad("توكن مزيّف المفروض 401", `طلع ${r2.status}`);

    if (unpaid) {
      const r3 = await keyRequest(keyUri, unpaid);
      r3.status === 403 ? ok("حساب غير مشترك → 403") : bad("حساب غير مشترك المفروض 403", `طلع ${r3.status}`);
    } else {
      warn("اختبار الحساب غير المشترك اتخطّى", "حط --token-unpaid أو --unpaid-email");
    }

    if (token) {
      const r4 = await keyRequest(keyUri, token);
      if (r4.status === 200 && r4.buf.length === 16) {
        ok("حساب مشترك → المفتاح (16 بايت) اتسلّم");
        keyBytes = r4.buf;
        const cc = r4.headers.get("cache-control") || "";
        /no-store/.test(cc) ? ok("المفتاح بـCache-Control: no-store") : warn("المفتاح مش بـno-store", `Cache-Control: ${cc || "(فاضي)"}`);
      } else {
        bad("حساب مشترك المفروض ياخد المفتاح", `HTTP ${r4.status}، ${r4.buf.length} بايت`);
      }
    } else {
      warn("اختبار الحساب المشترك اتخطّى", "حط --token أو --email و--apikey");
    }
  } catch (e) {
    bad("الوصول لسيرفر المفتاح", e.message);
  }

  // ---------- 5) فك التشفير فعلياً ----------
  if (keyBytes) {
    for (const j of decryptJobs) {
      try {
        const d = crypto.createDecipheriv("aes-128-cbc", keyBytes, ivFor(j.ivHex, j.seq, 0));
        const plain = Buffer.concat([d.update(j.seg), d.final()]);
        isTS(plain)
          ? ok(`${j.label}: فكّ التشفير بالمفتاح نجح، الفيديو سليم`)
          : bad(`${j.label}: المفتاح اتسلّم بس مش بيفك التشفير`, "المفتاح غلط أو الـIV غلط");
      } catch (e) {
        bad(`${j.label}: فك التشفير فشل`, e.message);
      }
    }
  }

  // ---------- 6) CORS ----------
  if (ORIGIN) {
    try {
      const pre = await get(keyUri, {
        method: "OPTIONS",
        headers: {
          Origin: ORIGIN,
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": "authorization,x-device-id",
        },
      });
      const acao = pre.headers.get("access-control-allow-origin");
      const allowH = (pre.headers.get("access-control-allow-headers") || "").toLowerCase();
      if ([200, 204].includes(pre.status) && (acao === ORIGIN || acao === "*") && /authorization/.test(allowH) && /x-device-id/.test(allowH)) {
        ok(`CORS للمفتاح من ${ORIGIN} شغّال`);
      } else {
        bad("CORS للمفتاح مش مظبوط", `status ${pre.status}، allow-origin=${acao}، allow-headers=${allowH || "(فاضي)"}`);
      }

      const evil = await get(keyUri, {
        method: "OPTIONS",
        headers: { Origin: EVIL_ORIGIN, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization,x-device-id" },
      });
      const eAcao = evil.headers.get("access-control-allow-origin");
      eAcao === EVIL_ORIGIN || eAcao === "*"
        ? warn("سيرفر المفتاح بيسمح بدومينات غريبة", `allow-origin=${eAcao}`)
        : ok("سيرفر المفتاح بيرفض دومين غريب");

      const sg = await get(segUrl, { headers: { Origin: ORIGIN } });
      const sAcao = sg.headers.get("access-control-allow-origin");
      sAcao === ORIGIN || sAcao === "*"
        ? ok("CORS لقطع الفيديو (R2) شغّال")
        : bad("CORS لقطع الفيديو مش مظبوط", `allow-origin=${sAcao}. أضف ${ORIGIN} في CORS بتاع الـBucket`);
    } catch (e) {
      bad("اختبار CORS", e.message);
    }
  } else {
    warn("اختبار CORS اتخطّى", "حط --origin دومين موقعك");
  }

  // ---------- 7) حد الأجهزة (اختياري) ----------
  if (arg("test-devices") === true && token) {
    const codes = [];
    for (const d of ["tester-dev-aaaa1", "tester-dev-bbbb2", "tester-dev-cccc3"]) {
      codes.push((await keyRequest(keyUri, token, d)).status);
    }
    // أجهزة الاختبار الجديدة لازم تتمنع بعد ما الحد يخلص (ممكن خانة تكون اتستهلكت بالطلبات اللي فاتت)
    codes[codes.length - 1] === 403
      ? ok(`حد الأجهزة شغّال (نتايج 3 أجهزة جديدة: ${codes.join(", ")})`)
      : bad("حد الأجهزة مش شغّال", `نتايج 3 أجهزة جديدة: ${codes.join(", ")}، المتوقع الأخير 403`);
  }
}

main()
  .catch((e) => bad("خطأ غير متوقع", e.stack || e.message))
  .finally(() => {
    console.log("\n=== نتيجة الاختبار ===");
    for (const r of results) console.log(`${r.s} ${r.name}${r.extra ? "\n     " + r.extra : ""}`);
    const fails = results.filter((r) => r.s === "❌").length;
    const warns = results.filter((r) => r.s === "⚠️").length;
    console.log(`\n${fails ? "❌" : "✅"} فشل: ${fails} | ⚠️ تنبيهات: ${warns} | نجح: ${results.length - fails - warns}`);
    process.exit(fails ? 1 : 0);
  });

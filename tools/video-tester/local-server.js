#!/usr/bin/env node
/**
 * سيرفر محلي بيحاكي R2 + دالة getKey، عشان تجرّب كل حاجة قبل ما تنشر.
 * مفيش أي مكتبات محتاج تنزّلها.
 *
 * الاستخدام:
 *   node local-server.js --root ../secure-video/encode
 *   (المجلد ده لازم يكون فيه out/<id>/ و keys/<id>.key اللي طلعوا من encode.sh)
 *
 * التوكنات التجريبية (في Authorization: Bearer ...):
 *   test-student  -> مشترك، المفتاح يتسلّم
 *   test-unpaid   -> مش مشترك، 403
 *   أي حاجة تانية -> 401
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  return i === -1 ? def : process.argv[i + 1];
}

const ROOT = path.resolve(arg("root", "."));
const PORT = Number(arg("port", 8787));
const MAX_DEVICES = 2;
const ALLOWED_ORIGINS = [`http://localhost:${PORT}`, "http://localhost:5173"];
const devicesByToken = new Map();

const TYPES = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".html": "text/html; charset=utf-8",
};

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "authorization, x-device-id");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  }
}

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type });
  res.end(body);
}

function handleKey(req, res, url) {
  res.setHeader("Cache-Control", "no-store");
  const id = url.searchParams.get("v") || "";
  if (!/^[a-zA-Z0-9-]{1,60}$/.test(id)) return send(res, 400, "bad video id");

  const device = req.headers["x-device-id"] || "";
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(device)) return send(res, 400, "device id missing");

  const m = (req.headers.authorization || "").match(/^Bearer (.+)$/);
  if (!m) return send(res, 401, "login required");
  const token = m[1];
  if (token !== "test-student" && token !== "test-unpaid") return send(res, 401, "invalid token");
  if (token === "test-unpaid") return send(res, 403, "not enrolled");

  const set = devicesByToken.get(token) || new Set();
  if (!set.has(device)) {
    if (set.size >= MAX_DEVICES) return send(res, 403, "device limit reached");
    set.add(device);
    devicesByToken.set(token, set);
  }

  const keyFile = path.join(ROOT, "keys", `${id}.key`);
  if (!fs.existsSync(keyFile)) return send(res, 404, "video not found");
  res.writeHead(200, { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" });
  res.end(fs.readFileSync(keyFile));
}

function handleVideo(req, res, url) {
  const base = path.join(ROOT, "out");
  const rel = decodeURIComponent(url.pathname.replace(/^\/videos\//, ""));
  const file = path.resolve(base, rel);
  if (!file.startsWith(base + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 404, "not found");
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    cors(req, res);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    if (url.pathname === "/getKey") return handleKey(req, res, url);
    if (url.pathname.startsWith("/videos/")) return handleVideo(req, res, url);
    if (url.pathname === "/" || url.pathname === "/player-test.html") {
      return send(res, 200, fs.readFileSync(path.join(__dirname, "player-test.html")), TYPES[".html"]);
    }
    send(res, 404, "not found");
  })
  .listen(PORT, () => {
    console.log(`سيرفر الاختبار شغّال:  http://localhost:${PORT}`);
    console.log(`الفيديوهات من:        ${path.join(ROOT, "out")}`);
    console.log(`رابط المفتاح:         http://localhost:${PORT}/getKey   (استخدمه وقت encode.sh)`);
    console.log(`توكنات: test-student (مشترك) | test-unpaid (غير مشترك)`);
  });

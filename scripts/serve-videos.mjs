// Local stand-in for Cloudflare R2 while testing: serves video/out/ at http://localhost:8090.
// The encrypted segments it serves are useless without the key, which only getKey hands out.
//
//   node scripts/serve-videos.mjs
//
// web/.env.development.local then needs:  VITE_VIDEO_BASE_URL=http://localhost:8090
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "video", "out");
const PORT = Number(process.env.PORT) || 8090;
const TYPES = { ".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t", ".m4s": "video/iso.segment", ".mp4": "video/mp4" };

createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Range");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();

  const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  const type = TYPES[extname(path)];
  if (!path.startsWith(ROOT + sep) || !type) return res.writeHead(404).end();
  let size;
  try {
    size = statSync(path).size;
  } catch {
    return res.writeHead(404).end();
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Cache-Control": "no-cache" });
  if (req.method === "HEAD") return res.end();
  createReadStream(path).pipe(res);
}).listen(PORT, "127.0.0.1", () => console.log(`Serving ${ROOT} at http://localhost:${PORT}`));

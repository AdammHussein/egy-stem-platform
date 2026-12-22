#!/usr/bin/env node
// Encrypted HLS encoder for the web player (replaces _secure-video-original/encode/encode.sh,
// same ffmpeg settings, but runs on Windows too and can register the video in Firestore).
//
//   node video/encode.mjs <input.mp4> <video-id> --course <courseId> [--title "Lesson 1"] [--register]
//
// Output:
//   video/out/<id>/        upload this folder to R2 (it holds NO key)
//   video/keys/<id>.key    the AES-128 key. Never upload it to R2 and never commit it (git-ignored).
//
// --register writes videos/<id> (metadata) and videoKeys/<id> (the key, server-only) with the Admin SDK.
//   Production: set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON kept outside the repo.
//   Emulator:   set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 (the project is then demo-egy-stem).
//
// Upload afterwards (rclone remote "r2" configured for your Cloudflare R2 account):
//   rclone copy video/out/<id> r2:egy-stem-videos/<id>
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ID_RE = /^[A-Za-z0-9-]{1,80}$/;
// The playlist's key URI. The web player swaps it for VITE_KEY_ENDPOINT at runtime, so one
// encode works against production, staging and the emulator.
const DEFAULT_KEY_URI = "https://us-central1-egy-stem.cloudfunctions.net/getKey";

function parseArgs(argv) {
  const pos = [];
  const opt = { register: false, title: "", course: "", keyUri: DEFAULT_KEY_URI, ffmpeg: process.env.FFMPEG || "ffmpeg" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--register") opt.register = true;
    else if (a === "--title") opt.title = argv[++i] || "";
    else if (a === "--course") opt.course = argv[++i] || "";
    else if (a === "--key-uri") opt.keyUri = argv[++i] || DEFAULT_KEY_URI;
    else if (a === "--ffmpeg") opt.ffmpeg = argv[++i] || "ffmpeg";
    else pos.push(a);
  }
  return { input: pos[0], id: pos[1], ...opt };
}

function usage(msg) {
  if (msg) console.error(`Error: ${msg}\n`);
  console.error('Usage: node video/encode.mjs <input.mp4> <video-id> --course <courseId> [--title "..."] [--register]');
  process.exit(1);
}

function dirSizeMb(dir) {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    total += s.isDirectory() ? dirSizeMb(p) * 1048576 : s.size;
  }
  return total / 1048576;
}

async function register({ id, course, title, keyHex, durationSec }) {
  const { default: admin } = await import("firebase-admin");
  const projectId = process.env.FIRESTORE_EMULATOR_HOST ? "demo-egy-stem" : process.env.GCLOUD_PROJECT || undefined;
  if (!admin.apps.length) admin.initializeApp(projectId ? { projectId } : undefined);
  const db = admin.firestore();
  const now = admin.firestore.Timestamp.now();
  await db.doc(`videos/${id}`).set({ courseId: course, title: title || id, r2Path: id, durationSec, createdAt: now });
  await db.doc(`videoKeys/${id}`).set({ keyHex, courseId: course, createdAt: now });
  console.log(`Registered videos/${id} and videoKeys/${id} in ${process.env.FIRESTORE_EMULATOR_HOST ? "the emulator" : "Firestore"}.`);
}

function probeDuration(ffmpeg, input) {
  const ffprobe = ffmpeg.replace(/ffmpeg(\.exe)?$/i, (m, ext) => `ffprobe${ext || ""}`);
  const r = spawnSync(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", input], { encoding: "utf8" });
  const n = Number.parseFloat(r.stdout);
  return Number.isFinite(n) ? Math.round(n) : null;
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (!a.input || !a.id) usage();
  if (!existsSync(a.input)) usage(`input not found: ${a.input}`);
  if (!ID_RE.test(a.id)) usage("video-id may only use letters, digits and '-' (max 80)");
  if (a.register && !ID_RE.test(a.course)) usage("--register needs --course <courseId>");

  const keysDir = join(HERE, "keys");
  const out = join(HERE, "out", a.id);
  mkdirSync(keysDir, { recursive: true });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "v0"), { recursive: true });
  mkdirSync(join(out, "v1"), { recursive: true });

  // 1) Random 16-byte AES-128 key and IV.
  const key = randomBytes(16);
  const keyFile = join(keysDir, `${a.id}.key`);
  writeFileSync(keyFile, key);
  const keyInfo = join(keysDir, `${a.id}.keyinfo`);
  // key_info: line 1 = key URI written into the playlist, line 2 = local key file, line 3 = IV.
  writeFileSync(keyInfo, `${a.keyUri}?v=${a.id}\n${keyFile}\n${randomBytes(16).toString("hex")}\n`);

  // 2) Two renditions (480p, 720p), 6-second segments, AES-128 encrypted.
  const args = [
    "-y", "-i", resolve(a.input),
    "-filter_complex", "[0:v]split=2[a][b];[a]scale=-2:480[v480];[b]scale=-2:720[v720]",
    "-map", "[v480]", "-map", "0:a:0", "-map", "[v720]", "-map", "0:a:0",
    "-c:v", "libx264", "-preset", "medium", "-profile:v", "main", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "96k",
    "-b:v:0", "800k", "-maxrate:v:0", "900k", "-bufsize:v:0", "1600k",
    "-b:v:1", "1400k", "-maxrate:v:1", "1500k", "-bufsize:v:1", "2800k",
    "-g", "48", "-keyint_min", "48", "-sc_threshold", "0",
    "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod",
    "-hls_key_info_file", keyInfo,
    "-hls_segment_filename", join(out, "v%v", "seg_%04d.ts"),
    "-master_pl_name", "master.m3u8",
    "-var_stream_map", "v:0,a:0 v:1,a:1",
    join(out, "v%v", "index.m3u8"),
  ];
  console.log(`Encoding ${a.input} -> ${out}`);
  const r = spawnSync(a.ffmpeg, args, { stdio: "inherit" });
  if (r.error) usage(`could not run ffmpeg (${r.error.message}). Install it or pass --ffmpeg <path>.`);
  if (r.status !== 0) process.exit(r.status || 1);
  rmSync(keyInfo, { force: true });

  const keyHex = key.toString("hex");
  const durationSec = probeDuration(a.ffmpeg, a.input);
  console.log(`\nDone. Output ${dirSizeMb(out).toFixed(1)} MB${durationSec ? `, ${Math.round(durationSec / 60)} min` : ""}.`);

  if (a.register) {
    await register({ id: a.id, course: a.course, title: a.title, keyHex, durationSec });
  } else {
    console.log(`Not registered. Re-run with --register --course <courseId>, or create by hand:`);
    console.log(`  videoKeys/${a.id}  { keyHex: "<contents of ${keyFile} as hex>" }   (server-only)`);
    console.log(`  videos/${a.id}     { courseId, title, r2Path: "${a.id}" }`);
  }
  console.log(`\nUpload:  rclone copy "${out}" r2:egy-stem-videos/${a.id}`);
  console.log(`Then pick the video in Teach > Sessions. Keep ${keyFile} offline (it is git-ignored).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

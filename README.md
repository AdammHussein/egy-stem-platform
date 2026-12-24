# EGY STEM Learning Platform

Courses, manual subscriptions, protected video sessions, tasks, grades, instructor follow-up, achievements and a bilingual AI assistant (Arabic RTL and English).

| Folder | What it holds |
|---|---|
| `web/` | React + Vite app: student, instructor (`/teach`) and admin (`/admin`) areas |
| `desktop/` | **EGY STEM Player** for Windows (Electron): only a video player, in a window hidden from screenshots and screen recording |
| `worker/` | Optional free AI assistant: a Cloudflare Worker with Workers AI |
| `functions/` | Optional, not deployed: key server for self-encrypted videos (needs Firebase's paid plan) |
| `firestore.rules` | **The platform's security.** There is no server: these rules decide who can read and write what. Roles come from admin-written `roles/{uid}` documents. |
| `tests/` | Emulator tests for the rules, the AI Worker and the video key server |
| `video/encode.mjs` | MP4 to encrypted HLS (AES-128, 480p and 720p), with optional Firestore registration |
| `shared/` | `assistant.config.json`, **the one place** to name the AI assistant and set its limits, and the logic used by both the website and the Worker (badges, follow-up, answers, safety) |
| `mail/` | Google Apps Script that sends the admins' emails from the course's own Gmail (free, 100 a day) |
| `scripts/` | Seed data, first admin, cost estimate, license key generator |
| `docs/` | [User guide: students, instructors, admins (Arabic)](docs/user-guide.md), [Try a video locally (Arabic)](docs/try-a-video.md), [Deploy guide (Arabic)](docs/deploy.md), [Security and limits](docs/security-and-limits.md), [Desktop Player](docs/desktop-player-api.md) |
| `.github/workflows/ci.yml` | Lint, build and every test on each push |
| `.github/workflows/pages.yml` | Publishes the website to [GitHub Pages](https://adammhussein.github.io/egy-stem-platform/) after CI passes. The whole platform runs from there plus Firebase's free Spark plan |
| `tools/video-tester/` | CLI and HTML tester for an encoded video |
| `_secure-video-original/` | The first secure-video version, kept for reference |

## Requirements

- Node 22
- Java 21 (for the Firebase emulators)
- Firebase CLI (installed as a dev dependency, so use `npx firebase`)
- ffmpeg (only for encoding videos)

If Node or Java aren't on your PATH, add them to the shell first, for example:

```powershell
$env:Path = "C:\path\to\node;C:\path\to\jdk21\bin;" + $env:Path; $env:JAVA_HOME = "C:\path\to\jdk21"
```

## Run locally

```powershell
npm install; npm --prefix web install; npm --prefix functions install
```
```powershell
npm run emulators
```
In a second terminal:
```powershell
npm run seed
```
```powershell
npm run dev
```

`web/.env` has `VITE_USE_EMULATORS=true`, so the app talks to the emulators at http://localhost:5173. The demo sign-ins (admin, instructor, two students) are listed at the top of `scripts/seed.mjs`.

## Tests

```powershell
npm test
```

| Suite | Count | Covers |
|---|---|---|
| `test:unit` | 27 | Badges and points, at-risk logic, assistant answers and safety, enrollment expiry, license signatures |
| `test:rules` | 102 | Students can't write roles, grades, points or enrollments. Only admins activate and give roles. Grades are hidden until published. AI suggestions can't publish. Live links are for enrolled students only. |
| `test:worker` | 7 | The AI Worker against the real rules: enrollment, parental consent, limits, no grade is ever written |
| `test:integration` | 9 | Encrypted-video key server: 401/403/404/200 and the 2-device limit |
| `test:web` | 27 | Removing, hiding or covering the watermark pauses the video. Live link parsing and class windows. |
| `test:desktop` | 6 | Recording-program detection, and which links the Player opens |

## Acceptance criteria (spec section 11)

| Criterion | Proof |
|---|---|
| A non-enrolled student gets 403 from the key endpoint | `tests/integration` "non-enrolled student -> 403" |
| A student cannot modify `role`, grades or enrollments | `tests/rules` (users, grades and enrollments suites) |
| A grade is invisible until published | `tests/rules` "grades: invisible until published" |
| An AI score is never published without approval | `tests/rules` (suggestions) and `tests/worker` "no grade is written" |
| A second device is rejected | `tests/rules` "a student is signed in on one device at a time" |
| Removing the watermark pauses the video | `web` "watermark tamper protection" |
| Video cost is under $200/year at 12,000 h | `npm run cost`: about **$8/year** (R2 storage only; egress is free) |

## Section 1 fixes

1. **Enrollment is admin-controlled.** The rules let only an admin write `enrollments/{uid}_{courseId}`. Students can only create an `enrollmentRequests` doc, which grants nothing.
2. **The Firebase `appId` is no longer a placeholder.** The config is read from `web/.env`, and the app refuses to start if `appId` is missing or a placeholder.
3. **Students can't edit `role`, grades, points or achievements.** The `users` rules allow writes only to `name`, `locale`, `nickname` and `leaderboardOptIn`. Points are worked out from the student's submissions, published grades and watched sessions; only course staff can write the leaderboard.

## Add an encrypted video (optional, needs the key server)

```powershell
node video/encode.mjs lesson1.mp4 arduino-kids-s1 --course arduino-kids --title "Blink an LED" --register
```
```powershell
rclone copy video/out/arduino-kids-s1 r2:egy-stem-videos/arduino-kids-s1
```

Then pick the video for its session in Teach > Sessions. `video/keys/` stays on your machine and is git-ignored.

## YouTube videos and live classes

A YouTube link without a start time is an ordinary recording: the session gets a `videos/yt-{sessionId}` record (no link in it) so progress and follow-up work. Recordings play only in the Windows player and the Android app; there is no option to open them elsewhere.

In Teach > Sessions, give a session a start time, a length and a link:

- **YouTube Live** (use an *Unlisted* stream): plays only in the Windows player and Android app, with the student's name moving over it.
- **Zoom or Google Meet**: students get a Join button.

The link is stored in `liveLinks/{sessionId}`, which only enrolled students and the course's instructors can read; the public session holds only the time. While the class runs, each student's open page records attendance once a minute in `attendance/{sessionId}_{uid}`, and the instructor sees "N attended · avg M min" on the session. After the class, encrypt the recording with `video/encode.mjs` and attach it to the same session.

## Android app

`mobile/` is the whole website in a window Android won't let anyone capture (`FLAG_SECURE`), with no other libraries. The site recognises it by `EGYSTEMApp/` in the user agent and plays recordings there. `.github/workflows/mobile.yml` builds it, tests on Android 11, 14 and 15 emulators that it can't be captured, and publishes it at `releases/download/android/EGY-STEM.apk`. The signing key is outside the repository; without it, students must uninstall before updating.

## Windows Player

`desktop/` is the EGY STEM Player, and it is only a video player: play, seek, speed, sound and full screen. Clicking a lecture on the website opens it there through an `egystem://watch/{sessionId}` link, which loads the site's `/player/{sessionId}` page. Windows leaves the window out of screenshots, screen recordings and screen shares (`setContentProtection`, Windows 10 2004+ and 11), and the video pauses while a known recording program runs (OBS, Bandicam, Camtasia and others). Students do not log in there: it opens with the website's sign-in (`web/src/auth/handoff.js`).

```powershell
npm --prefix desktop install; npm --prefix desktop start
```
```powershell
npm --prefix desktop run dist
```

`dist` builds `desktop/dist/EGY-STEM-Player-Setup.exe`. The site address is in `desktop/config.json`. Limits are in [docs/security-and-limits.md](docs/security-and-limits.md).

## Deploy

Step by step, in Arabic: **[docs/deploy.md](docs/deploy.md)**. In short: Firebase's free Spark plan, `npx firebase deploy --only firestore --project <id>` for the rules, a push to `main` for the website, then `node scripts/make-admin.mjs <email> --project <id>` for the first admin.

## AI assistant

- Named in `shared/assistant.config.json`. It is currently "Zaki / ذكي"; the final name is still TBD.
- **Notes mode** is the default: free, unlimited and with no extra service. It finds the matching part of the course material and shows it. It quotes, it doesn't explain.
- **AI mode** needs the Worker in `worker/` on Cloudflare's Workers Free plan ($0). The free daily allowance is about 400 answers (an estimate from Cloudflare's published prices), shared by everyone. When it runs out the site goes back to notes mode until the next day, so there is no bill. Limits: 20 AI messages a day and 3 a minute per student.
- In AI mode, answers come from Teach > Materials first. It also chats, remembers the last few messages, and answers general questions, labelled as general knowledge. When unsure it says so and flags the instructor. Students under 18 need approved parental consent first.

## Not done yet

- **Encrypted videos** need the key server in `functions/`, and Firebase runs that only on its paid plan.
- **Code signing** for the Windows installer (Windows shows a SmartScreen warning until it's signed).
- **AI assistant character and animations**: to be designed together at the end.
- Later phases: parent view, payment gateway, file upload for submissions.

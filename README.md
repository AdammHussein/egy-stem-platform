# EGY STEM Learning Platform

Courses, manual subscriptions, protected video sessions, tasks, grades, instructor follow-up, achievements and a bilingual AI assistant (Arabic RTL and English).

| Folder | What it holds |
|---|---|
| `web/` | React + Vite app: student, instructor (`/teach`) and admin (`/admin`) areas |
| `desktop/` | **EGY STEM Player** for Windows (Electron): the platform in a window hidden from screenshots and screen recording |
| `functions/` | Cloud Functions: video keys, enrollments, roles, devices, licenses, AI, achievements, nudges |
| `firestore.rules` | Least-privilege rules. Roles come from Auth custom claims only. |
| `tests/` | Emulator tests for the rules and the functions |
| `video/encode.mjs` | MP4 to encrypted HLS (AES-128, 480p and 720p), with optional Firestore registration |
| `shared/assistant.config.json` | **The one place** to name the AI assistant and set its limits |
| `scripts/` | Seed data, cost estimate, license key generator, shared-config sync |
| `docs/` | [User guide: students, instructors, admins (Arabic)](docs/user-guide.md), [Try a video locally (Arabic)](docs/try-a-video.md), [Deploy guide (Arabic)](docs/deploy.md), [Security and limits](docs/security-and-limits.md), [Desktop Player](docs/desktop-player-api.md) |
| `.github/workflows/ci.yml` | Lint, build and every test on each push |
| `.github/workflows/pages.yml` | Publishes the website to [GitHub Pages](https://adammhussein.github.io/egy-stem-platform/) after CI passes. Pages only, no server functions: activation, protected video and the assistant need the Firebase deploy |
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
| `test:unit` | 25 | Enrollment expiry, streaks, at-risk logic, AI safety and PII filtering, license signatures |
| `test:rules` | 58 | Students can't write `role`, grades, points, achievements or enrollments. Grades are hidden until published. AI suggestions can't publish. Live links are for enrolled students only; attendance only during the class and never faster than the clock. |
| `test:integration` | 18 | `getKey` returns 401/403/404/200, a third device is rejected, admin-only enrollment, the AI approval queue, assistant limits and consent |
| `test:web` | 20 | Removing, hiding or covering the watermark pauses the video. The token goes only to the key endpoint. Live link parsing and class windows. |
| `test:desktop` | 2 | Recording-program detection in the Windows Player |

## Acceptance criteria (spec section 11)

| Criterion | Proof |
|---|---|
| A non-enrolled student gets 403 from the key endpoint | `tests/integration` "non-enrolled student -> 403" |
| A student cannot modify `role`, grades or enrollments | `tests/rules` (users, grades and enrollments suites) |
| A grade is invisible until published | `tests/rules` "grades: invisible until published" |
| An AI score is never published without approval | `tests/rules` and `tests/integration` "approval queue only" |
| A third device is rejected | `tests/integration` "device limit (2 per student)" |
| Removing the watermark pauses the video | `web` "watermark tamper protection" |
| Video cost is under $200/year at 12,000 h | `npm run cost`: about **$8/year** (R2 storage only; egress is free) |

## Section 1 fixes

1. **Enrollment is server-controlled.** Only the admin `setEnrollment` function writes `enrollments/{uid}_{courseId}`. Students can only create an `enrollmentRequests` doc, which grants nothing.
2. **The Firebase `appId` is no longer a placeholder.** The config is read from `web/.env`, and the app refuses to start if `appId` is missing or a placeholder.
3. **Students can't edit `role`, grades, points or achievements.** The `users` rules allow writes only to `name`, `locale`, `nickname` and `leaderboardOptIn`. Points and badges are written by the server.

## Add a video

```powershell
node video/encode.mjs lesson1.mp4 arduino-kids-s1 --course arduino-kids --title "Blink an LED" --register
```
```powershell
rclone copy video/out/arduino-kids-s1 r2:egy-stem-videos/arduino-kids-s1
```

Then pick the video for its session in Teach > Sessions. `video/keys/` stays on your machine and is git-ignored.

## YouTube videos and live classes

A YouTube link without a start time is an ordinary recording: the session gets a `videos/yt-{sessionId}` record (no link in it) so progress and follow-up work. Recordings play only in the Windows app unless the instructor unticks that option (`sessions.appOnly`).

In Teach > Sessions, give a session a start time, a length and a link:

- **YouTube Live** (use an *Unlisted* stream): plays inside the platform with the student's name moving over it.
- **Zoom or Google Meet**: students get a Join button.

The link is stored in `liveLinks/{sessionId}`, which only enrolled students and the course's instructors can read; the public session holds only the time. While the class runs, each student's open page records attendance once a minute in `attendance/{sessionId}_{uid}`, and the instructor sees "N attended · avg M min" on the session. After the class, encrypt the recording with `video/encode.mjs` and attach it to the same session.

## Windows Player

`desktop/` is the EGY STEM Player: it opens the platform in a window that Windows leaves out of screenshots, screen recordings and screen shares (`setContentProtection`, Windows 10 2004+ and 11). It also pauses video and hides live classes while a known recording program runs (OBS, Bandicam, Camtasia and others), and gives the site a device ID tied to the PC for the 2-device limit. Students sign in with their normal account.

```powershell
npm --prefix desktop install; npm --prefix desktop start
```
```powershell
npm --prefix desktop run dist
```

`dist` builds `desktop/dist/EGY-STEM-Player-Setup-<version>.exe`. The site address is in `desktop/config.json`. Limits are in [docs/security-and-limits.md](docs/security-and-limits.md).

## Deploy

Step by step, in Arabic: **[docs/deploy.md](docs/deploy.md)**. In short: Firebase Blaze plan, an R2 bucket, `web/.env.production.local` and `functions/.env`, then `npx firebase deploy`, then `node scripts/make-admin.mjs <email> --project <id>` for the first admin.

## AI assistant

- Named in `shared/assistant.config.json`. It is currently "Zaki / ذكي"; the final name is still TBD.
- Defaults: 25 questions a day, 3 a minute, and a **$10/month** budget cap.
- `AI_PROVIDER=stub` is the default. It is free and offline and answers by quoting course materials. Switching to Gemini, OpenAI or Anthropic needs the API key in Secret Manager. Estimate the monthly cost before you switch.
- Answers come only from Teach > Materials. When unsure it says so and flags the instructor. Students under 18 need approved parental consent first.

## Not done yet

- **Offline playback in the Player** (`.egyv` files and `.egylic` licenses). The server side is built and tested ([docs/desktop-player-api.md](docs/desktop-player-api.md)); the Player streams online for now.
- **Code signing** for the Windows installer (Windows shows a SmartScreen warning until it's signed).
- **AI assistant character and animations**: to be designed together at the end.
- Later phases: parent view, payment gateway, file upload for submissions, Android app.

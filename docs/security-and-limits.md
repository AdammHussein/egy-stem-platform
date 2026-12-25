# Video protection: what it does and what it can't do

EGY STEM's video protection is **deterrence and traceability, not DRM**. It makes casual copying hard and makes a leaked copy point back to the student who leaked it. It does not make copying impossible. Nobody can promise that, including paid DRM services.

## What no one can block

- **A phone camera pointed at the screen.** No software can stop this.
- **Screenshots and screen recording in a browser.** A website has no way to stop the operating system from capturing the screen.
- **HDMI capture cards and virtual machines.** These read the picture outside the reach of any app. That includes the Desktop Player.

This is why every video carries the student's name. If a recording leaks, the watermark shows whose account it came from.

## What is in use today

Lectures are YouTube links played in the **Windows player and the Android app**, with the watermark. The encrypted player below is built and tested but **not in use**: its key server needs Firebase's paid plan.

**Devices.** A student's account opens on one device at a time. The Windows player has no login: the website leaves its own sign-in with the Cloudflare Worker for up to a minute and puts a one-time code in the `egystem://` link, and the player claims it. The two then share one sign-in and count as one device. The code works once, but a sign-in copied out of a browser by someone with access to that computer would count as the same device too. Each sign-in is told apart by `auth_time` in its ID token, which Firebase signs, and `firestore.rules` open courses only for the sign-ins listed in `signIns/{uid}`. An admin can end any of them. What this can't do: the account's owner can still share the password and take turns, and someone who changes the site's code can free one of their own places without asking. It never allows more than the limit at the same time.

## Encrypted web player (not in use yet)

| Layer | How it works | Where |
|---|---|---|
| Encrypted segments | Each video is cut into 6-second HLS segments, AES-128 encrypted, in 480p and 720p. R2 serves only encrypted files. | `video/encode.mjs` |
| Key behind checks | The key is served only by `getKey`. Each request checks a valid Firebase ID token, an active, unexpired `enrollments/{uid}_{courseId}`, the 2-device limit, and a rate limit of 120 requests an hour. The key is sent with `Cache-Control: no-store`. | `functions/src/video.js`, `core.js` |
| Keys never reach clients | `videoKeys`, `courseKeys` and `devices` are closed to every client in the Firestore rules. | `firestore.rules` |
| Moving watermark | A semi-transparent watermark with the student's name and a short ID moves around the video. | `SecureVideoPlayer.jsx` |
| Watermark tamper check | Playback pauses and blocks if the watermark is removed, hidden or restyled, or if something is placed over it. | `lib/watermark.js` and the player's tests |
| Browser features off | Right-click, download, Picture-in-Picture and remote playback are disabled. Fullscreen wraps the whole player, so the watermark stays visible. | `SecureVideoPlayer.jsx` |

**Limits of the web player:** a determined student with developer tools can still get the decrypted video out of their own session. All the measures above can be worked around by someone technical enough. The watermark is what remains: it is burned into what they see and therefore into what they record.

## Desktop Player (Windows, strongest option)

- `setContentProtection(true)` removes the window from screenshots, screen recordings and screen sharing on **Windows 10 version 2004 or later and Windows 11**. Captures show what's behind the window instead of the video.
- Known recording programs (OBS, Bandicam, Camtasia and others) are detected. Recorded video pauses and live classes are hidden while they run.
- It shows only the video. Students log in once with their normal account and open lectures from the website.
- Live classes: YouTube streams play inside the protected window. **Zoom and Meet links open in the normal browser, so they are not protected.** Prefer YouTube Live for anything you want protected.
- The installed app refuses to start with a remote-debugging port, and never opens YouTube links in the normal browser.
- Later (server code ready): offline `.egyv` files with device-bound, expiring Ed25519 licenses from `issueLicense`.

**Known limits of the Desktop Player:**
- **macOS 15 and later:** capture protection is unreliable, so there is no macOS build.
- **Virtual machines and HDMI capture cards** get around it.
- Detecting recorders by process name catches common tools, not renamed or custom ones.
- **"Apps only" is a rule in the page, not a lock on YouTube.** Recordings show a download button on the website and play in the app. For encrypted videos the key checks still apply. For a YouTube video, an enrolled student with technical skills can still read its id or imitate the app, and then watch it on YouTube.
- **YouTube Unlisted links can leak.** The player covers YouTube's title, copy-link and "Watch on YouTube" buttons, which stops ordinary copying only. The watermark only exists inside the platform. Keep sensitive content to encrypted recordings, and remove the YouTube stream after the encrypted copy is up.
- The installer isn't code-signed yet, so Windows shows a SmartScreen warning on first run.

## Android app (`mobile/`)

- The whole platform in one window with `FLAG_SECURE`: Android itself keeps it out of screenshots, screen recordings, screen sharing and the recent-apps preview, on every screen and in fullscreen. `mobile/test/capture.py` proves it on an emulator before each release.
- Other apps can't record its sound (`allowAudioPlaybackCapture="false"`, Android 10 and later).
- YouTube links never open outside it. Zoom and Meet links do, so those classes are not protected.

**Known limits of the Android app:**
- Another phone's camera, and **rooted phones**, get around it.
- YouTube live classes, like recordings, play only in the Windows player and Android app. Zoom and Meet open in their own apps, where nothing blocks recording.
- **iPhone.** The website installs from Safari (Add to Home Screen) and has everything except recordings and YouTube live classes: iOS gives a website no way to block or detect screenshots and screen recording, so they never open there.
- The app isn't in Google Play, so Android asks the student to allow the installation. From 2027 Google plans to require a verified developer account for apps installed this way.

## Accounts and data

- There is no server: every access decision is made by `firestore.rules`, inside the database. Only an admin can write `roles/{uid}` and `enrollments`, and never their own role. Each of these changes adds an entry to `auditLog`, which nobody can edit. 71 emulator tests check the rules (`npm run test:rules`).
- A student's own badges and points are worked out in their browser from their real records. Changing them there changes only what that student sees. The leaderboard is written by course staff. The streak badge counts days the student's own browser reports, so it is the easiest one to fake.
- Grades are stored apart from submissions. A student can read a grade only after the instructor publishes it.
- AI grading suggestions go to `aiSuggestions` as `pending`. They become a grade only when an instructor writes the grade.
- Data about children is kept to a minimum: name, age group, language, and a parent's name and phone for consent. AI logs strip phone numbers and emails before saving.
- The AI Worker holds no key or password. It reads the database with the student's own sign-in, so the same rules apply. Questions go to Cloudflare Workers AI with phone numbers and emails removed.
- A mentor's assistant answers questions about students from the page's own records. Only advice and wording go to Workers AI, with students as [S1], [S2]: names, codes and numbers are replaced in the browser. A name it doesn't recognise as one of the mentor's students is sent as typed. These chats are not saved.
- A mentor can score only their own students' work, only as a draft. The rules refuse anything a mentor tries to publish.
- The Firebase service-account key gives full control of the database. Keep it out of the repository and revoke it after use.

## What to tell students and parents

> Our videos are protected and carry your name. Recording or sharing them breaks the course terms, and a shared copy shows whose account it came from.

Don't promise that recording is impossible.

## Staff access and messages
- Each mentor and instructor has switches (content, grades, attendance, messages) and optional work hours in `roles/{uid}`. The rules check them on every request, so hiding a button is never the only protection. For an instructor a switch stops changes; they can still read the grades and attendance of their own courses. For a mentor it also hides them.
- Instructors see WhatsApp numbers only for students in their own courses, mentors only for their own students. Other personal details stay admin-only.
- The Gmail script accepts requests from anywhere but sends only when the caller's sign-in can read an admin-only document. An admin account can therefore send email as the course: keep those accounts few and well protected.
- The site can't tell whether a WhatsApp message was actually sent, only that it was opened.

## Quizzes and handouts

- **Must-pass quizzes** are marked by the Firestore rules against the answer key, not by the student's page. Until `quizPasses/{quizId}_{uid}` exists, the rules refuse the lecture's link and handouts. The AES key endpoint (`functions/`, not deployed) doesn't check this yet.
- **Mixed order** is worked out in the browser from the student's own id. It makes copying from a neighbour harder, but a student who reads the page's data can see the original order.
- **Right answers** open only after the closing time, only when the instructor chose so, and only to students who took the quiz.
- **Handouts** can be downloaded and shared by any enrolled student: a PDF can't be protected like the video. Each one takes up to 5 MB of the database's free 1 GB, and every student who opens it counts toward the free 10 GB of downloads a month.
- **Moving to another device:** a student can take over their own account from a new device twice in any 7 days. The rules keep the times, so the page can't be used to do it more often.
- **Bin:** staff delete by moving records to `trash`, which only admins can open. Nothing runs on a server, so records older than 30 days are cleared when an admin opens the bin. Direct deletes with the staff member's own sign-in are still possible outside the site.
- **Alerts** show only while the site is open in the browser. Real phone notifications need a server (Blaze).

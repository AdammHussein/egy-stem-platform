# Video protection: what it does and what it can't do

EGY STEM's video protection is **deterrence and traceability, not DRM**. It makes casual copying hard and makes a leaked copy point back to the student who leaked it. It does not make copying impossible. Nobody can promise that, including paid DRM services.

## What no one can block

- **A phone camera pointed at the screen.** No software can stop this.
- **Screenshots and screen recording in a browser.** A website has no way to stop the operating system from capturing the screen.
- **HDMI capture cards and virtual machines.** These read the picture outside the reach of any app. That includes the Desktop Player.

This is why every video carries the student's name. If a recording leaks, the watermark shows whose account it came from.

## Web player (default)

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
- The device ID comes from the PC's hardware ID, so reinstalling or clearing data doesn't free a device slot. The same 2-device limit applies as on the web.
- Students sign in with their normal account. Videos stream encrypted from R2 with the same key checks as the web. Details: [desktop-player-api.md](desktop-player-api.md).
- Live classes: YouTube streams play inside the protected window. **Zoom and Meet links open in the normal browser, so they are not protected.** Prefer YouTube Live for anything you want protected.
- The installed app refuses to start with a remote-debugging port, and never opens YouTube links in the normal browser.
- Later (server side ready): offline `.egyv` files with device-bound, expiring Ed25519 licenses from `issueLicense`.

**Known limits of the Desktop Player:**
- **macOS 15 and later:** capture protection is unreliable, so there is no macOS build.
- **No mobile version.** Phone and tablet students use the web player.
- **Virtual machines and HDMI capture cards** get around it.
- Detecting recorders by process name catches common tools, not renamed or custom ones.
- **"Windows app only" is a rule in the page, not a lock on YouTube.** Recordings show a download button on the website and play in the app. For encrypted videos the key checks still apply. For a YouTube video, an enrolled student with technical skills can still read its id or imitate the app, and then watch it on YouTube.
- **YouTube Unlisted links can leak.** The player covers YouTube's title, copy-link and "Watch on YouTube" buttons, which stops ordinary copying only. The watermark only exists inside the platform. Keep sensitive content to encrypted recordings, and remove the YouTube stream after the encrypted copy is up.
- The installer isn't code-signed yet, so Windows shows a SmartScreen warning on first run.

## Accounts and data

- Roles live only in Firebase Auth custom claims, set by the `setRole` function (admin only). Students cannot change `role`, `points`, achievements, grades or enrollments. 58 emulator tests check this (`npm run test:rules`).
- Grades are stored apart from submissions. A student can read a grade only after the instructor publishes it.
- AI grading suggestions go to `aiSuggestions` as `pending`. They become a grade only when an instructor writes the grade.
- Data about children is kept to a minimum: name, age group, language, and a parent's name and phone for consent. AI logs strip phone numbers and emails before saving.
- Secrets (AI API key, license signing key) are kept in Firebase Secret Manager, never in the repository. `.env` files contain only non-secret settings and are git-ignored.

## What to tell students and parents

> Our videos are protected and carry your name. Recording or sharing them breaks the course terms, and a shared copy shows whose account it came from.

Don't promise that recording is impossible.

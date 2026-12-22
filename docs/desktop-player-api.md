# Desktop Player

## What ships now (`desktop/`)

The EGY STEM Player is only a video player. The website opens a lecture in it with `egystem://watch/{sessionId}`; the Player loads the site's `/player/{sessionId}` page, which has no menus: play, seek, speed, sound and full screen. Students log in once.

| Protection | How |
|---|---|
| Window left out of screenshots, recordings and screen sharing | `BrowserWindow.setContentProtection(true)` (Windows display affinity `WDA_EXCLUDEFROMCAPTURE`, Windows 10 2004+ / 11). Checked on a real window: affinity `0x11`, and a full-screen capture shows what's behind it. |
| Pause when a recorder runs | `tasklist` every 3 s, matched against `desktop/recorders.js` (OBS, Bandicam, Camtasia, ShareX, XSplit and more). The page pauses the video, or hides the live stream, and names the program. |
| Device ID (for encrypted videos, not in use yet) | `window.egyDesktop.deviceId` = SHA-256 of the Windows MachineGuid. Same PC gives the same ID after a reinstall. Sent as `X-Device-Id` (plus `X-Device-Kind: desktop`) to `getKey`, which applies the same 2-device limit. |
| Locked-down window | No Node in the page (context isolation and sandbox), no DevTools in the installed app, no camera, microphone or screen-capture permissions, other sites open in the normal browser. |

The bridge the page sees (`desktop/preload.js`):

```js
window.egyDesktop = { isDesktop: true, version, deviceId, onRecorder(cb) /* -> unsubscribe */ }
```

## Later: offline `.egyv` playback (server contract)

The rest of this page is what an offline Player would need: streaming `.egyv` files from R2 and `.egylic` licenses. The server side is built and tested (`functions/src/video.js`, `tests/integration/functions.test.js`); the Player doesn't use it yet.

## 1. Sign in

The Player signs in with the student's normal EGY STEM account using the Firebase JS SDK (email and password). It sends the Firebase **ID token** as `Authorization: Bearer <idToken>` and refreshes it with `getIdToken()` before every key request. ID tokens expire after an hour.

## 2. Device ID

`deviceId` is the same hardware-bound hash that Studio writes into `.egylic` files. Rules:

- 8 to 64 characters, `[A-Za-z0-9-]` only.
- It must not change between runs on the same machine.

The server counts it against the student's **2-device limit**. Web browsers and Desktop Players share that limit. An admin can free slots from Admin > Users > Devices (`resetDevices`).

## 3. Get the course key

```
POST https://<region>-<project>.cloudfunctions.net/playerKey
      (or https://<hosting-domain>/api/playerKey)
Authorization: Bearer <idToken>
Content-Type: application/json

{ "courseId": "arduino-kids", "deviceId": "3f9c…" }
```

| Status | Meaning |
|---|---|
| 200 | `{ "keyB64": "<32-byte AES-256 key, base64>", "watermark": "Mariam · ab12cd", "expiresAt": <ms> }` |
| 400 | Bad `courseId` or `deviceId` |
| 401 | Missing or invalid token |
| 403 | `not enrolled` (or expired), or `device limit reached` |
| 404 | The course has no desktop key yet (`courseKeys/{courseId}` is missing) |
| 429 | More than 120 key requests in an hour |

The Player must:

- keep the key **in memory only**, never on disk;
- show `watermark` as the moving watermark;
- request again after `expiresAt` (6 hours), which re-checks enrollment and device;
- stop playback on 401 or 403.

Instructors and admins of the course pass without using device slots.

## 4. Stream `.egyv` from R2

`videos/{videoId}.egyvPath` holds the object path, for example `arduino-kids/s1.egyv`. The full URL is `VIDEO_BASE_URL + "/" + egyvPath`. The Player fetches 1 MB chunks with HTTP range requests:

```
GET https://videos.egystem.com/arduino-kids/s1.egyv
Range: bytes=<start>-<end>
```

R2 supports range requests with no egress fees. Bucket CORS is not needed for Electron's main process.

The file is encrypted with the **course key** (AES-256-GCM, 1 MB chunks), so a leaked `.egyv` file is useless without an enrolled account. The chunk and header layout are the ones Studio already writes. The server doesn't parse `.egyv` files.

## 5. Offline licenses (current mode, still supported)

`issueLicense` (admin callable) returns:

```json
{ "fileName": "arduino-kids-ab12cd.egylic",
  "license": { "v": 1, "payload": "<base64 of JSON>", "sig": "<base64 Ed25519 signature of the payload bytes>" } }
```

The payload JSON has `licenseId`, `uid`, `courseId`, `deviceId`, `watermark`, `issuedAt` and `expiresAt` (ms, or `null` for no expiry).

The Player checks `sig` against the **public key** baked into it, then checks `deviceId` against the machine and `expiresAt` against the clock.

Setup:

1. Run `node scripts/gen-license-keys.mjs`.
2. Run `firebase functions:secrets:set LICENSE_SIGNING_KEY < license-private.pem`.
3. Set `LICENSES_ENABLED=true` in `functions/.env`.
4. Put `license-public.pem` into the Player.

## 6. Admin setup per course

1. Generate a 32-byte course key in Studio and encrypt the course's videos to `.egyv`.
2. Store the key server-side as `courseKeys/{courseId} = { keyHex }`, either with the Admin SDK or in the Firebase console. No client can read this collection.
3. Upload the `.egyv` files to R2, then set `egyvPath` on each `videos/{id}`.

## Changes needed in the Electron app

- [ ] Add a sign-in screen (Firebase JS SDK) and keep the session.
- [ ] Replace local key loading with a `POST /api/playerKey` call. Keep the key in memory and refresh it on `expiresAt`.
- [ ] Read chunks with HTTP `Range` requests instead of from a local file. Keep local `.egyv` + `.egylic` playback as the offline mode.
- [ ] Use the server's `watermark` string.
- [ ] Studio: export the course key as hex for `courseKeys/{courseId}`.
- [ ] Keep `setContentProtection(true)` and recorder detection as they are.

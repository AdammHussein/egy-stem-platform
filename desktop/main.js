// EGY STEM Player (Windows). Opens the EGY STEM platform in a window that is excluded from
// screenshots and screen recordings (setContentProtection, Windows 10 2004+ / 11), pauses video
// while known recording programs run, and gives the site a hardware-bound device id.
// Honest limits (see docs/security-and-limits.md): phone cameras, HDMI capture cards and
// virtual machines are not blocked by any software.
const { app, BrowserWindow, Menu, ipcMain, session, shell } = require("electron");
const { execFile } = require("node:child_process");
const crypto = require("node:crypto");
const os = require("node:os");
const path = require("node:path");
const { findRecorders } = require("./recorders");
const { canOpenExternally } = require("./links");

const DEV = !app.isPackaged;
const APP_URL = (DEV && process.env.EGY_APP_URL) || require("./config.json").appUrl;
const ORIGIN = new URL(APP_URL).origin;
const RECORDER_POLL_MS = 3000;

// A debugging port would let another program copy the picture past the capture protection.
const debugging = ["remote-debugging-port", "remote-debugging-pipe"].some((s) => app.commandLine.hasSwitch(s));
if ((!DEV && debugging) || !app.requestSingleInstanceLock()) {
  app.exit();
}

let win = null;
let deviceId = "";
let recorders = [];

/** Windows MachineGuid (stable per Windows install), hashed so the raw id never leaves the PC. */
function computeDeviceId() {
  return new Promise((resolve) => {
    execFile("reg", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"], { windowsHide: true }, (err, out) => {
      const m = /MachineGuid\s+REG_SZ\s+([\w-]+)/i.exec(out || "");
      const base = m ? m[1] : `${os.hostname()}|${os.userInfo().username}`;
      resolve(`d-${crypto.createHash("sha256").update(`egy-stem-player:${base}`).digest("hex").slice(0, 40)}`);
    });
  });
}

function pollRecorders() {
  const tick = () =>
    execFile("tasklist", ["/fo", "csv", "/nh"], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, out) => {
      const names = err ? recorders : findRecorders(out);
      if (names.join("|") === recorders.join("|")) return;
      recorders = names;
      if (win && !win.isDestroyed()) win.webContents.send("egy:recorders", recorders);
    });
  tick();
  return setInterval(tick, RECORDER_POLL_MS);
}

function isAppUrl(url) {
  try {
    return new URL(url).origin === ORIGIN;
  } catch {
    return false;
  }
}

function openExternal(url) {
  if (canOpenExternally(url)) shell.openExternal(url);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 820,
    minHeight: 600,
    title: "EGY STEM",
    backgroundColor: "#0f1f33",
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools: DEV,
      spellcheck: false,
    },
  });

  // The core protection: this window shows up black in screenshots, recordings and screen shares.
  win.setContentProtection(true);

  win.once("ready-to-show", () => win.show());

  // Stay on the platform. Other https links (Zoom/Meet live classes, WhatsApp) open in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!isAppUrl(url)) {
      e.preventDefault();
      openExternal(url);
    }
  });

  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
    if (isMainFrame && code !== -3) win.loadFile(path.join(__dirname, "offline.html"), { query: { url: APP_URL } });
  });
  win.webContents.on("did-finish-load", () => win.webContents.send("egy:recorders", recorders));

  win.loadURL(APP_URL);
}

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(async () => {
  deviceId = await computeDeviceId();
  ipcMain.on("egy:device-id", (e) => { e.returnValue = deviceId; });
  ipcMain.on("egy:version", (e) => { e.returnValue = app.getVersion(); });
  ipcMain.handle("egy:recorders-now", () => recorders);

  // The platform needs no camera, microphone, screen capture, location or notifications here.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === "fullscreen"));

  if (!DEV) Menu.setApplicationMenu(null);
  pollRecorders();
  createWindow();
});

app.on("window-all-closed", () => app.quit());

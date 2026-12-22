// Runs in the page (sandboxed, context-isolated). Exposes a tiny, read-only bridge as window.egyDesktop.
// The website uses it to (1) send a hardware-bound device id with key requests and (2) pause video
// while a screen recorder is running. Nothing else from Node/Electron is reachable by the page.
const { contextBridge, ipcRenderer } = require("electron");

const deviceId = ipcRenderer.sendSync("egy:device-id");
const version = ipcRenderer.sendSync("egy:version");

contextBridge.exposeInMainWorld("egyDesktop", {
  isDesktop: true,
  version,
  deviceId,
  /** cb(names: string[]) now and whenever the set of running recorders changes. Returns unsubscribe. */
  onRecorder(cb) {
    if (typeof cb !== "function") return () => {};
    const listener = (_e, names) => cb(names);
    ipcRenderer.on("egy:recorders", listener);
    ipcRenderer.invoke("egy:recorders-now").then(cb).catch(() => {});
    return () => ipcRenderer.removeListener("egy:recorders", listener);
  },
});

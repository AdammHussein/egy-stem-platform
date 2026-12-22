// Known screen-recording / streaming programs (Windows process names, lower case).
// Detection is by process name: it catches common tools, not renamed or custom ones.
// Tools that are almost always running in the background (e.g. GPU overlays) are left out on
// purpose: setContentProtection already blanks this window in their captures, and false
// alarms would stop students who aren't recording anything.
const KNOWN = {
  "obs64.exe": "OBS Studio",
  "obs32.exe": "OBS Studio",
  "obs.exe": "OBS Studio",
  "streamlabs obs.exe": "Streamlabs",
  "streamlabs desktop.exe": "Streamlabs",
  "bdcam.exe": "Bandicam",
  "bandicam.exe": "Bandicam",
  "camtasia.exe": "Camtasia",
  "camtasiastudio.exe": "Camtasia",
  "camrecorder.exe": "Camtasia Recorder",
  "sharex.exe": "ShareX",
  "flashbackrecorder.exe": "FlashBack",
  "fbrecorder.exe": "FlashBack",
  "xsplit.core.exe": "XSplit",
  "xsplitbroadcaster.exe": "XSplit",
  "apowerrec.exe": "ApowerREC",
  "snagit32.exe": "Snagit",
  "snagiteditor.exe": "Snagit",
  "debut.exe": "Debut",
  "fraps.exe": "Fraps",
  "dxtory.exe": "Dxtory",
  "screenrec.exe": "ScreenRec",
  "loom.exe": "Loom",
  "icecreamscreenrecorder.exe": "Icecream Screen Recorder",
  "screenpresso.exe": "Screenpresso",
  "ezvid.exe": "Ezvid",
  "recmaster.exe": "RecMaster",
  "filmora.exe": "Filmora",
  "wondersharedemocreator.exe": "DemoCreator",
  "democreator.exe": "DemoCreator",
  "movavi.screen.recorder.exe": "Movavi Screen Recorder",
  "screenrecorder.exe": "Screen Recorder",
};

/**
 * Parses `tasklist /fo csv /nh` output and returns the display names of running recorders
 * (unique, sorted). Pure: unit-tested in test/recorders.test.js.
 */
function findRecorders(tasklistCsv) {
  const found = new Set();
  for (const line of String(tasklistCsv || "").split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)"/);
    if (!m) continue;
    const name = KNOWN[m[1].toLowerCase()];
    if (name) found.add(name);
  }
  return [...found].sort();
}

module.exports = { findRecorders, KNOWN };

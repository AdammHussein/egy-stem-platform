"""Runs on an Android emulator in CI: the app opens the live website, and neither a screenshot nor a
screen recording of it shows anything. The home screen is captured the same way first, as proof that
capturing works on this device and only the app blocks it."""
import io, os, re, subprocess, time
from PIL import Image

PKG = "com.egystem.app"
os.makedirs("captures", exist_ok=True)


def adb(*args, check=True):
    return subprocess.run(["adb", *args], capture_output=True, check=check, timeout=90).stdout


def visible_share(img):
    """Share of the picture's middle (without the status and navigation bars) that isn't black."""
    w, h = img.size
    px = img.convert("L").crop((0, int(h * 0.1), w, int(h * 0.9))).resize((100, 160)).tobytes()
    return sum(p > 12 for p in px) / len(px)


def screenshot(name):
    data = adb("exec-out", "screencap", "-p", check=False)
    if not data.startswith(b"\x89PNG"):
        return 0.0  # newer Android refuses to take the screenshot at all
    img = Image.open(io.BytesIO(data))
    img.save(f"captures/{name}.png")
    return visible_share(img)


def recording(name):
    """The most that any frame of a 4-second recording shows. No readable frame is an error, not a pass."""
    adb("shell", "rm", "-f", "/sdcard/r.mp4")
    adb("shell", "screenrecord", "--time-limit", "4", "/sdcard/r.mp4", check=False)
    time.sleep(1)
    adb("pull", "/sdcard/r.mp4", f"captures/{name}.mp4")
    w, h = 100, 200
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f"captures/{name}.mp4", "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
    frames = [Image.frombytes("L", (w, h), raw[i:i + w * h]) for i in range(0, len(raw) - w * h + 1, w * h)]
    if not frames:
        raise SystemExit(f"FAIL: the {name} recording has no frames")
    # Skip the first few: the encoder starts with a frame from before the recording settles.
    settled = frames[5:] or frames
    settled[-1].save(f"captures/{name}-frame.png")
    return max(visible_share(f) for f in settled)


def screen_text():
    adb("shell", "rm", "-f", "/sdcard/ui.xml")  # a failed dump must not leave the previous screen behind
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", check=False)
    return adb("exec-out", "cat", "/sdcard/ui.xml", check=False).decode("utf-8", "replace")


def explain():
    """What the phone was doing, for a failed run."""
    focus = adb("shell", "dumpsys", "window", check=False).decode("utf-8", "replace")
    print("\n".join(l.strip() for l in focus.splitlines() if "mCurrentFocus" in l or "mFocusedApp" in l))
    print(adb("logcat", "-b", "crash", "-d", check=False).decode("utf-8", "replace")[-5000:])
    log = adb("logcat", "-d", check=False).decode("utf-8", "replace").splitlines()
    print("\n".join([l for l in log if re.search(r"egystem|chromium|ANR in|lowmemorykiller", l)][-60:]))


def wait_for(pattern, seconds=90):
    end = time.time() + seconds
    text = ""
    while time.time() < end:
        text = screen_text()
        if re.search(pattern, text):
            return
        time.sleep(3)
    explain()
    raise SystemExit(f"FAIL: {pattern!r} never appeared. Screen: {re.findall(r'text=.([^>]{1,60}?).  ?resource', text)[:30]}")


subprocess.run(["sudo", "apt-get", "install", "-y", "-qq", "ffmpeg"], check=False, capture_output=True)
adb("install", "-r", "EGY-STEM.apk")
adb("shell", "input", "keyevent", "KEYCODE_HOME")
time.sleep(5)
home_shot, home_rec = screenshot("home"), recording("home")
print(f"home screen: screenshot {home_shot:.0%} visible, recording {home_rec:.0%} visible")
assert home_shot > 0.2 and home_rec > 0.2, "FAIL: this device can't capture anything, so the test proves nothing"

adb("shell", "am", "start", "-W", "-n", f"{PKG}/.MainActivity")
# Android 11's emulator has a 2020 WebView that the website can't run on: the app must say so, not stay blank.
old = int(adb("shell", "getprop", "ro.build.version.sdk")) < 33
wait_for(r"Update Android System WebView" if old else r"Discover tech|Browse courses")
print("the app asks to update the old WebView" if old else "the website opened inside the app")
app_shot, app_rec = screenshot("app"), recording("app")
print(f"app: screenshot {app_shot:.0%} visible, recording {app_rec:.0%} visible")
assert app_shot < 0.01 and app_rec < 0.01, "FAIL: the app can be captured"

adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-c", "android.intent.category.BROWSABLE", "-d", "egystem://watch/test-1")
wait_for(r"Update Android System WebView" if old else r"Password")
assert PKG in adb("shell", "dumpsys", "activity", "activities").decode("utf-8", "replace")
print("a lecture link opens in the app")
assert screenshot("link") < 0.01, "FAIL: the app can be captured after opening a link"
adb("shell", "input", "keyevent", "KEYCODE_HOME")
adb("shell", "input", "keyevent", "KEYCODE_APP_SWITCH")
time.sleep(3)
screenshot("recents")
print("PASS")

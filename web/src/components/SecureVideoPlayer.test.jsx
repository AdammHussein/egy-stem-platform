// Acceptance: "Removing the watermark pauses the video."
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const hlsInstances = [];
vi.mock("hls.js", () => {
  class FakeHls {
    static isSupported() {
      return true;
    }
    static Events = { ERROR: "hlsError", MANIFEST_PARSED: "hlsManifestParsed" };
    static ErrorTypes = { NETWORK_ERROR: "networkError" };
    constructor(config) {
      this.config = config;
      this.stopLoad = vi.fn();
      this.destroy = vi.fn();
      hlsInstances.push(this);
    }
    on() {}
    loadSource(src) {
      this.src = src;
    }
    attachMedia() {}
    startLoad() {}
  }
  return { default: FakeHls };
});

import SecureVideoPlayer from "./SecureVideoPlayer";

let pause;
beforeEach(() => {
  vi.useFakeTimers();
  hlsInstances.length = 0;
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function renderPlayer() {
  render(<SecureVideoPlayer src="https://videos.example/v1/master.m3u8" getToken={async () => "tok123"} watermark="Alice · ab12cd" />);
  await act(async () => {
    await Promise.resolve();
  });
  return {
    wm: screen.getByTestId("sv-watermark"),
    wrap: screen.getByTestId("sv-video").parentElement,
  };
}

describe("watermark tamper protection", () => {
  test("intact watermark keeps playing", async () => {
    await renderPlayer();
    await act(async () => vi.advanceTimersByTime(3000));
    expect(pause).not.toHaveBeenCalled();
    expect(screen.queryByTestId("sv-blocked")).toBeNull();
  });

  test("removing the watermark element pauses and blocks playback", async () => {
    const { wm } = await renderPlayer();
    await act(async () => {
      wm.remove();
    });
    expect(pause).toHaveBeenCalled();
    expect(screen.getByTestId("sv-blocked")).toBeTruthy();
    expect(hlsInstances[0].stopLoad).toHaveBeenCalled();
  });

  test.each([
    ["display:none", (el) => (el.style.display = "none")],
    ["visibility:hidden", (el) => (el.style.visibility = "hidden")],
    ["opacity:0", (el) => (el.style.opacity = "0")],
    ["tiny font", (el) => (el.style.fontSize = "1px")],
    ["clip-path", (el) => (el.style.clipPath = "inset(100%)")],
    ["filter", (el) => (el.style.filter = "opacity(0)")],
    ["z-index under the video", (el) => (el.style.zIndex = "-1")],
    ["edited text", (el) => (el.textContent = "nobody")],
  ])("hiding via %s pauses", async (_name, tamper) => {
    const { wm } = await renderPlayer();
    await act(async () => tamper(wm));
    await act(async () => vi.advanceTimersByTime(1100));
    expect(pause).toHaveBeenCalled();
    expect(screen.getByTestId("sv-blocked")).toBeTruthy();
  });

  test("covering the player with an injected overlay pauses", async () => {
    const { wrap } = await renderPlayer();
    await act(async () => {
      const cover = document.createElement("div");
      cover.style.cssText = "position:absolute;inset:0;background:#000;z-index:99";
      wrap.appendChild(cover);
    });
    expect(pause).toHaveBeenCalled();
  });

  test("injecting a global stylesheet that hides the watermark pauses", async () => {
    await renderPlayer();
    await act(async () => {
      const style = document.createElement("style");
      style.textContent = ".sv-watermark{display:none !important}";
      document.head.appendChild(style);
    });
    await act(async () => vi.advanceTimersByTime(1100));
    expect(pause).toHaveBeenCalled();
    document.head.querySelectorAll("style").forEach((s) => s.remove());
  });
});

describe("key requests", () => {
  test("token and device id go only to the key endpoint", async () => {
    await renderPlayer();
    const { xhrSetup } = hlsInstances[0].config;
    const keyXhr = { setRequestHeader: vi.fn() };
    xhrSetup(keyXhr, "https://egy-stem.web.app/getKey?v=v1");
    expect(keyXhr.setRequestHeader).toHaveBeenCalledWith("Authorization", "Bearer tok123");
    expect(keyXhr.setRequestHeader).toHaveBeenCalledWith("X-Device-Id", expect.stringMatching(/^[A-Za-z0-9-]{8,64}$/));

    const segXhr = { setRequestHeader: vi.fn() };
    xhrSetup(segXhr, "https://videos.example/v1/v0/seg_0001.ts");
    expect(segXhr.setRequestHeader).not.toHaveBeenCalled();
  });
});

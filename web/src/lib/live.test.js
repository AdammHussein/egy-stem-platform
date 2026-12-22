import { describe, expect, test } from "vitest";
import { liveState, parseLiveUrl } from "./live";

describe("parseLiveUrl", () => {
  test.each([
    ["https://www.youtube.com/live/dQw4w9WgXcQ?si=abc", "dQw4w9WgXcQ"],
    ["https://youtube.com/watch?v=dQw4w9WgXcQ&t=10", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("YouTube link %s", (url, id) => {
    expect(parseLiveUrl(url)).toMatchObject({ provider: "youtube", youtubeId: id });
  });
  test("Zoom and Meet", () => {
    expect(parseLiveUrl("https://us05web.zoom.us/j/123?pwd=x").provider).toBe("zoom");
    expect(parseLiveUrl("https://meet.google.com/abc-defg-hij").provider).toBe("meet");
  });
  test("rejects http, junk and YouTube links without a video id", () => {
    expect(parseLiveUrl("http://youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(parseLiveUrl("not a link")).toBeNull();
    expect(parseLiveUrl("https://www.youtube.com/@egystem")).toBeNull();
  });
});

describe("liveState", () => {
  const at = Date.UTC(2027, 0, 10, 16, 0);
  const s = { liveAt: at, liveDurationMin: 60 };
  const min = 60_000;
  test("windows", () => {
    expect(liveState({}, at)).toBe("none");
    expect(liveState(s, at - 20 * min)).toBe("upcoming");
    expect(liveState(s, at - 10 * min)).toBe("open");
    expect(liveState(s, at + 85 * min)).toBe("open");
    expect(liveState(s, at + 95 * min)).toBe("ended");
  });
});

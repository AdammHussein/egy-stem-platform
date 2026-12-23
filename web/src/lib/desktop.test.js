import { expect, test } from "vitest";
import { deviceKind } from "./desktop";

const chrome = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";
const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";

test("recordings play in our Android app, not in a phone's browser", () => {
  expect(deviceKind(`${chrome} EGYSTEMApp/1.0.7`)).toBe("app");
  expect(deviceKind(chrome)).toBe("android");
});
test("iPhones and iPads are recognised, also when an iPad calls itself a Mac", () => {
  expect(deviceKind("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
  expect(deviceKind(mac, 5)).toBe("ios");
  expect(deviceKind(mac, 0)).toBe("computer");
  expect(deviceKind("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10)).toBe("computer");
});

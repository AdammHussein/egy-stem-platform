import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ANSWER_MIN, ASK_AFTER_MIN, useCharge } from "./useCharge";

const minutes = (n) => act(() => vi.advanceTimersByTime(n * 60_000));
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(1); // the latest moment it can ask
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("asks during the class, stops the minutes when nobody answers, and starts them again after a press", () => {
  const { result } = renderHook(() => useCharge(true));
  minutes(ASK_AFTER_MIN[1] - 1);
  expect(result.current.asking).toBe(false);
  minutes(1);
  expect(result.current).toMatchObject({ asking: true, paused: false });
  minutes(ANSWER_MIN);
  expect(result.current).toMatchObject({ asking: true, paused: true });
  act(() => result.current.charge());
  expect(result.current).toMatchObject({ asking: false, paused: false });
  expect(result.current.counts.current).toEqual({ asked: 1, answered: 1 });
  minutes(ASK_AFTER_MIN[1]);
  expect(result.current.asking).toBe(true);
});

test("never asks outside a class", () => {
  const { result } = renderHook(() => useCharge(false));
  minutes(200);
  expect(result.current.asking).toBe(false);
});

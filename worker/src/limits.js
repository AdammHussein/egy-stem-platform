/** Pure: takes one slot. Returns { result: "ok" | "minute" | "day", state }. Days follow UTC, like the free allowance. */
export function take(state, perMinute, perDay, now = Date.now()) {
  const minute = Math.floor(now / 60_000);
  const day = Math.floor(now / 86_400_000);
  const inMinute = state.minute === minute ? state.inMinute : 0;
  const inDay = state.day === day ? state.inDay : 0;
  if (inDay >= perDay) return { result: "day", state };
  if (inMinute >= perMinute) return { result: "minute", state };
  return { result: "ok", state: { minute, day, inMinute: inMinute + 1, inDay: inDay + 1 } };
}

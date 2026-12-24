// Staff permissions and work hours. firestore.rules enforce the same logic; this copy is for the screens.
export const PERMS = { instructor: ["content", "grades", "attendance", "messages"], mentor: ["correct", "grades", "attendance", "messages"], admin: [] };

/** A missing switch means on; admins always have everything. */
export const can = (role, perms, p) => role === "admin" || perms?.[p] !== false;

/** Weekday (1 Monday .. 7 Sunday) and minutes since midnight in Cairo. */
export function cairoClock(ms) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const g = (type) => parts.find((p) => p.type === type).value;
  return { day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(g("weekday")) + 1, minutes: Number(g("hour")) * 60 + Number(g("minute")) };
}

export function withinHours(h, ms) {
  const { day, minutes } = cairoClock(ms);
  const before = day === 1 ? 7 : day - 1;
  return h.from <= h.to
    ? h.days.includes(day) && minutes >= h.from && minutes < h.to
    : (h.days.includes(day) && minutes >= h.from) || (h.days.includes(before) && minutes < h.to);
}

/** Locked out right now: hours are set, the lock is on, and it is not work time. */
export const offDuty = (r, ms) => Boolean(r?.hours?.lock && ["mentor", "instructor"].includes(r.role) && !withinHours(r.hours, ms));

export const toTime = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const fromTime = (v) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));

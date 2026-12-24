import { DurableObject } from "cloudflare:workers";
import { handle } from "./handler.js";
import { take } from "./limits.js";

const HOLD_MS = 60_000;

/** Question counter per person, so nobody can use up everyone's free daily allowance. */
export class Limits extends DurableObject {
  async take(perMinute, perDay) {
    const { result, state } = take((await this.ctx.storage.get("s")) || {}, perMinute, perDay);
    if (result === "ok") await this.ctx.storage.put("s", state);
    return result;
  }

  // A sign-in on its way to the Windows player: given out once, and gone after a minute.
  async hold(value) {
    await this.ctx.storage.put("h", { value, until: Date.now() + HOLD_MS });
    await this.ctx.storage.setAlarm(Date.now() + HOLD_MS);
  }
  async claim() {
    const held = await this.ctx.storage.get("h");
    await this.ctx.storage.deleteAll();
    return held && held.until > Date.now() ? held.value : null;
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

export default {
  fetch: (request, env) =>
    handle(request, {
      ...env,
      LIMITS: { take: (key, perMinute, perDay) => env.COUNTERS.getByName(key).take(perMinute, perDay) },
      HANDOFFS: { hold: (code, value) => env.COUNTERS.getByName(`handoff:${code}`).hold(value), claim: (code) => env.COUNTERS.getByName(`handoff:${code}`).claim() },
    }),
};

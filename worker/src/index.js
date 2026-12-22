import { DurableObject } from "cloudflare:workers";
import { handle } from "./handler.js";
import { take } from "./limits.js";

/** Question counter per person, so nobody can use up everyone's free daily allowance. */
export class Limits extends DurableObject {
  async take(perMinute, perDay) {
    const { result, state } = take((await this.ctx.storage.get("s")) || {}, perMinute, perDay);
    if (result === "ok") await this.ctx.storage.put("s", state);
    return result;
  }
}

export default {
  fetch: (request, env) =>
    handle(request, {
      ...env,
      LIMITS: { take: (key, perMinute, perDay) => env.COUNTERS.getByName(key).take(perMinute, perDay) },
    }),
};

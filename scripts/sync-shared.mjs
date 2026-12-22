// Copies shared/assistant.config.json into the functions source tree, because
// `firebase deploy` uploads only the functions/ folder. The web app imports it directly.
import { mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "functions", "src", "generated");
mkdirSync(dest, { recursive: true });
copyFileSync(join(root, "shared", "assistant.config.json"), join(dest, "assistant.config.json"));
console.log("synced shared/assistant.config.json -> functions/src/generated/");

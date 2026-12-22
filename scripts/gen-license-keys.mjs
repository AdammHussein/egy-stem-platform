#!/usr/bin/env node
// Generates the Ed25519 key pair for Desktop Player licenses (.egylic).
//   node scripts/gen-license-keys.mjs [outDir]
// Then:
//   firebase functions:secrets:set LICENSE_SIGNING_KEY < license-private.pem
//   set LICENSES_ENABLED=true in functions/.env
//   bake license-public.pem into the Desktop Player (it verifies signatures offline)
// Keep license-private.pem OFF this repo (*.pem is git-ignored) and delete it once it is in Secret Manager.
import { generateKeyPairSync } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";
const priv = join(dir, "license-private.pem");
const pub = join(dir, "license-public.pem");
if (existsSync(priv)) {
  console.error(`${priv} already exists. Move it away first: replacing the key invalidates every issued license.`);
  process.exit(1);
}
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
writeFileSync(priv, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
writeFileSync(pub, publicKey.export({ type: "spki", format: "pem" }));
console.log(`Wrote ${priv} (secret) and ${pub} (public, goes into the Desktop Player).`);

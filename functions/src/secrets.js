// Optional secrets. A secret is only bound to a function when its feature is switched on in
// functions/.env, so `firebase deploy` never blocks on a secret you haven't created yet.
//   AI_PROVIDER=gemini|openai   -> needs `firebase functions:secrets:set AI_API_KEY`
//   LICENSES_ENABLED=true       -> needs `firebase functions:secrets:set LICENSE_SIGNING_KEY`
const { defineSecret } = require("firebase-functions/params");

const AI_API_KEY = defineSecret("AI_API_KEY");
const LICENSE_SIGNING_KEY = defineSecret("LICENSE_SIGNING_KEY");

const aiProvider = () => (process.env.AI_PROVIDER || "stub").toLowerCase();
const aiSecrets = () => (aiProvider() === "stub" ? [] : [AI_API_KEY]);
const licenseSecrets = () => (process.env.LICENSES_ENABLED === "true" ? [LICENSE_SIGNING_KEY] : []);

function readSecret(secret) {
  try {
    return secret.value() || process.env[secret.name] || "";
  } catch {
    return process.env[secret.name] || "";
  }
}

module.exports = { AI_API_KEY, LICENSE_SIGNING_KEY, aiProvider, aiSecrets, licenseSecrets, readSecret };

// Optional secret, bound only when LICENSES_ENABLED=true in functions/.env, so a deploy never blocks on it.
const { defineSecret } = require("firebase-functions/params");

const LICENSE_SIGNING_KEY = defineSecret("LICENSE_SIGNING_KEY");
const licenseSecrets = () => (process.env.LICENSES_ENABLED === "true" ? [LICENSE_SIGNING_KEY] : []);

function readSecret(secret) {
  try {
    return secret.value() || process.env[secret.name] || "";
  } catch {
    return process.env[secret.name] || "";
  }
}

module.exports = { LICENSE_SIGNING_KEY, licenseSecrets, readSecret };

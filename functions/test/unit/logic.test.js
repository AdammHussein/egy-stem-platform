const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { isEnrollmentActive } = require("../../src/core");
const { signLicense } = require("../../src/video");

const ts = (ms) => ({ toMillis: () => ms });

describe("enrollment", () => {
  test("active, inactive, expired", () => {
    assert.equal(isEnrollmentActive({ active: true }), true);
    assert.equal(isEnrollmentActive({ active: false }), false);
    assert.equal(isEnrollmentActive({ active: true, expiresAt: ts(Date.now() - 1000) }), false);
    assert.equal(isEnrollmentActive({ active: true, expiresAt: ts(Date.now() + 60000) }), true);
    assert.equal(isEnrollmentActive(null), false);
  });
});

describe("desktop licenses", () => {
  test("license signature verifies with the public key and fails if tampered", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
    const lic = signLicense({ uid: "u1", courseId: "arduino", deviceId: "dev-12345678", expiresAt: null }, privateKey.export({ type: "pkcs8", format: "pem" }));
    const body = Buffer.from(lic.payload, "base64");
    assert.equal(crypto.verify(null, body, publicKey, Buffer.from(lic.sig, "base64")), true);
    const forged = Buffer.from(JSON.stringify({ uid: "u1", courseId: "arduino", deviceId: "other-device", expiresAt: null }));
    assert.equal(crypto.verify(null, forged, publicKey, Buffer.from(lic.sig, "base64")), false);
  });
});

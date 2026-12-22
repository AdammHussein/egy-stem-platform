// OPTIONAL and not deployed today: the key server for self-encrypted videos. It needs Firebase's paid
// (Blaze) plan. The rest of the platform runs without it; lectures play from YouTube instead.
const video = require("./src/video");

exports.getKey = video.getKey;
exports.playerKey = video.playerKey;
exports.issueLicense = video.issueLicense;
exports.resetDevices = video.resetDevices;
exports.listDevices = video.listDevices;

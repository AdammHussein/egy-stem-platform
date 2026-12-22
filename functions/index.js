// EGY STEM Cloud Functions entry point.
const video = require("./src/video");
const adminFns = require("./src/admin");
const triggers = require("./src/triggers");
const followup = require("./src/followup");
const { askAssistant } = require("./src/ai/assistant");

// Protected video
exports.getKey = video.getKey;
exports.playerKey = video.playerKey;
exports.issueLicense = video.issueLicense;
exports.resetDevices = video.resetDevices;
exports.listDevices = video.listDevices;

// Admin
exports.setRole = adminFns.setRole;
exports.setEnrollment = adminFns.setEnrollment;
exports.reviewConsent = adminFns.reviewConsent;
exports.findUsers = adminFns.findUsers;
exports.setUserDisabled = adminFns.setUserDisabled;

// Derived state
exports.onGradeWritten = triggers.onGradeWritten;
exports.onSubmissionWritten = triggers.onSubmissionWritten;
exports.onProgressWritten = triggers.onProgressWritten;
exports.onUserWritten = triggers.onUserWritten;

// Follow-up + AI
exports.dailyFollowUp = followup.dailyFollowUp;
exports.refreshCourseStats = followup.refreshCourseStats;
exports.askAssistant = askAssistant;

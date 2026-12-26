// EGY STEM mail sender. Runs in your own Google account and sends from its Gmail address.
// Paste it into script.google.com, then Deploy > New deployment > Web app:
//   Execute as: Me    Who has access: Anyone
// "Anyone" only means the site can reach it. A request must carry the sign-in of an EGY STEM admin, checked
// with the platform's database below. The one thing anybody may ask for is their own "change your password"
// email: its words are fixed here, it goes only to an address that has an account, and it is counted.
var PROJECT = '__PROJECT_ID__';
var MAX_PER_REQUEST = 10;
var VERSION = 4; // 2: certificates. 3: certificates whose picture is a link. 4: the password email

// The password email. The Copy button on the site fills these in.
var RESET_PAGE = '__RESET_PAGE__';
var RESET_SUBJECT = '__RESET_SUBJECT__';
var RESET_HTML = '__RESET_HTML__';
var RESETS_PER_ADDRESS = 3; // in 6 hours
var RESETS_IN_ALL = 25; // in 6 hours, so nobody can use up the day's emails
var KEEP_FOR_ADMINS = 20;

function doPost(e) {
  try {
    var request = JSON.parse(e.postData.contents);
    if (request.reset) return reply(sendReset(request.reset));
    if (!isAdmin(request.idToken)) return reply({ ok: false, error: 'not-admin' });
    var messages = (request.messages || []).slice(0, MAX_PER_REQUEST);
    return reply({ ok: true, results: messages.map(sendOne), left: MailApp.getRemainingDailyQuota(), from: Session.getEffectiveUser().getEmail(), version: VERSION, reset: request.check ? canReset() : undefined });
  } catch (err) {
    return reply({ ok: false, error: 'bad-request' });
  }
}

// Only admins may read mailSettings/main (firestore.rules), so reading it with the caller's own
// sign-in proves who they are.
function isAdmin(idToken) {
  if (typeof idToken !== 'string' || !idToken) return false;
  var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/mailSettings/main';
  var res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true });
  return res.getResponseCode() === 200;
}

function sendOne(m) {
  try {
    if (!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(m.to)) return 'bad-address';
    if (MailApp.getRemainingDailyQuota() < 1) return 'quota';
    var mail = { to: m.to, subject: String(m.subject), body: String(m.text), htmlBody: String(m.html), name: 'EGY STEM' };
    if (m.certificate) {
      if (m.certificate.jpeg) mail.inlineImages = { certificate: Utilities.newBlob(Utilities.base64Decode(m.certificate.jpeg), 'image/jpeg', 'certificate.jpg') };
      mail.attachments = [Utilities.newBlob(Utilities.base64Decode(m.certificate.pdf), 'application/pdf', 'EGY-STEM-Certificate.pdf')];
    }
    MailApp.sendEmail(mail);
    return 'sent';
  } catch (err) {
    return 'failed';
  }
}

// Run this once from the editor (choose "allow" and press Run) to give the permissions.
function allow() {
  console.log(canReset() ? 'Ready: password emails can be sent.' : 'This Google account has no access to the Firebase project ' + PROJECT + '.');
}

// Asks Firebase for a one-time link, without Firebase sending anything itself. Null when it refuses.
function resetLink(email) {
  var res = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:sendOobCode', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT },
    payload: JSON.stringify({ requestType: 'PASSWORD_RESET', email: email, returnOobLink: true })
  });
  var body = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() === 200) return { link: body.oobLink || '' };
  return body.error && /^(EMAIL_NOT_FOUND|USER_DISABLED)/.test(body.error.message) ? { link: '' } : null;
}

function canReset() {
  try {
    return resetLink('nobody@egystem.invalid') !== null;
  } catch (err) {
    return false;
  }
}

// "ok" never says whether the address has an account. Anything else tells the site to let Firebase send its own.
function sendReset(ask) {
  var email = String(ask.email || '').trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) return { ok: false, error: 'bad-address' };
  if (MailApp.getRemainingDailyQuota() <= KEEP_FOR_ADMINS || !countReset(email)) return { ok: false, error: 'busy' };
  try {
    var found = resetLink(email);
    if (!found) return { ok: false, error: 'no-access' };
    var code = /[?&]oobCode=([A-Za-z0-9_-]+)/.exec(found.link);
    if (!code) return { ok: true };
    var link = RESET_PAGE + '?mode=resetPassword&oobCode=' + code[1] + (ask.lang === 'ar' || ask.lang === 'en' ? '&lang=' + ask.lang : '');
    var html = RESET_HTML.split('%EMAIL%').join(email.replace(/'/g, '&#39;')).split('%LINK%').join(link.replace(/&/g, '&amp;'));
    MailApp.sendEmail({ to: email, subject: RESET_SUBJECT, body: RESET_SUBJECT + '\n\n' + link, htmlBody: html, name: 'EGY STEM' });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: 'failed' };
  }
}

function countReset(email) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return false;
  try {
    var cache = CacheService.getScriptCache();
    var slot = Math.floor(Date.now() / 21600000);
    var all = 'all:' + slot;
    var one = 'to:' + slot + ':' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email));
    var n = Number(cache.get(all)) || 0;
    var mine = Number(cache.get(one)) || 0;
    if (n >= RESETS_IN_ALL || mine >= RESETS_PER_ADDRESS) return false;
    cache.put(all, String(n + 1), 21600);
    cache.put(one, String(mine + 1), 21600);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

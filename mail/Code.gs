// EGY STEM mail sender. Runs in your own Google account and sends from its Gmail address.
// Paste it into script.google.com, then Deploy > New deployment > Web app:
//   Execute as: Me    Who has access: Anyone
// "Anyone" only means the site can reach it. Every request must carry the sign-in of an EGY STEM admin,
// checked with the platform's database below; anything else is refused and sends nothing.
var PROJECT = '__PROJECT_ID__';
var MAX_PER_REQUEST = 10;
var VERSION = 3; // 2: certificates. 3: certificates whose picture is a link

function doPost(e) {
  try {
    var request = JSON.parse(e.postData.contents);
    if (!isAdmin(request.idToken)) return reply({ ok: false, error: 'not-admin' });
    var messages = (request.messages || []).slice(0, MAX_PER_REQUEST);
    return reply({ ok: true, results: messages.map(sendOne), left: MailApp.getRemainingDailyQuota(), from: Session.getEffectiveUser().getEmail(), version: VERSION });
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

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

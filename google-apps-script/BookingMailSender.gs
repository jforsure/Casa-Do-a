// Pearl of Morong - POM_MailDeliverySystem (Google Apps Script)
// Paste into Code.gs, run testMailerPermissions(), Deploy -> Web app (Anyone).
var R_N = 'Pearl of Morong', R_SUB = 'Beachfront Sanctuary in Morong, Bataan';
var R_TEL = '+63 917 842 3091';
var R_ADR = 'Secured Guest Parking Main Entrance, Sitio Crossing, ' +
  'Brgy. Nagbalayong, Morong, Bataan 2108';
var R_DEF = ['reservations@pearlofmorong.ph', 'jamesgabriel.1120@gmail.com',
  'iamjamesgabriel11@gmail.com'];
var E_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function doGet() {
  var q = null;
  try { q = MailApp.getRemainingDailyQuota(); } catch (e) { q = null; }
  return jsonOut({ ok: true, service: 'POM_MailDeliverySystem', version: '2.2',
    remainingDailyMailQuota: q, timestamp: new Date().toISOString() });
}

function doPost(e) {
  try {
    var p = parsePayload(e);
    if (!p.ok) return jsonOut({ ok: false, error: p.error });
    var d = normData(p.data);
    if (!d.bookingRef) return jsonOut({ ok: false, error: 'Missing ref.' });
    if (!E_RE.test(d.guestEmail)) {
      return jsonOut({ ok: false, error: 'Invalid guestEmail.' });
    }
    var one = d.emailType === 'booking_confirmed' ||
      d.emailType === 'guest_notification';
    if (MailApp.getRemainingDailyQuota() < (one ? 1 : 2)) {
      return jsonOut({ ok: false, error: 'Daily mail quota reached.' });
    }
    var staff = getRecipients(d.designatedEmails), rep = staff[0] || R_DEF[0];
    if (one) {
      var tpl = d.emailType === 'booking_confirmed'
        ? 'booking_confirmed' : d.templateId;
      var m = buildNoticeMail(tpl, d);
      MailApp.sendEmail({ to: d.guestEmail, subject: m.subject, body: m.text,
        htmlBody: m.html, name: R_N + ' Reservations', replyTo: rep });
      return jsonOut({ ok: true, bookingRef: d.bookingRef, templateId: tpl,
        emailType: d.emailType, emailedGuest: true,
        quotaRemaining: MailApp.getRemainingDailyQuota() });
    }
    MailApp.sendEmail({ to: d.guestEmail,
      subject: '[' + R_N + '] Reservation Request ' + d.bookingRef +
        (d.checkIn ? ' - ' + d.checkIn : ''),
      body: guestTxt(d), htmlBody: guestHtml(d),
      name: R_N + ' Reservations', replyTo: rep });
    var warn = '', sent = [];
    if (staff.length) {
      try {
        MailApp.sendEmail({ to: staff.join(','),
          subject: '[' + R_N + ' New Booking] ' + d.bookingRef + ' - ' +
            d.guestName + (d.checkIn ? ' (' + d.checkIn + ')' : ''),
          body: staffTxt(d), htmlBody: staffHtml(d),
          name: R_N + ' Booking Desk', replyTo: d.guestEmail });
        sent = staff;
      } catch (se) { warn = String(se); Logger.log('Staff fail: ' + warn); }
    }
    return jsonOut({ ok: true, bookingRef: d.bookingRef,
      emailType: 'booking_inquiry', emailedGuest: true,
      emailedDesignated: sent, staffWarning: warn || undefined,
      quotaRemaining: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    Logger.log('POM err: ' + err);
    return jsonOut({ ok: false, error: String(err) });
  }
}

function testMailerPermissions() {
  var q = MailApp.getRemainingDailyQuota(), s = normData({
    bookingRef: 'POM-2026-TEST01', roomName: 'Front Building Rooms',
    checkIn: '2026-12-20', checkOut: '2026-12-22', nights: 2, adults: 2,
    guestName: 'Test Guest', guestEmail: 'guest@example.com',
    guestPhone: '+63 917 000 0000', paymentMethod: 'gcash',
    paymentReference: 'GCASH-123456', amountNote: 'Deposit 1,500 PHP',
    hasReceiptAttachment: true });
  ['booking_confirmed', 'pencil_reminder', 'payment_verified',
    'checkin_directions', 'custom_note'].forEach(function(t) {
    buildNoticeMail(t, s);
  });
  guestHtml(s); staffHtml(s);
  Logger.log('Authorized. Quota: ' + q);
  return { ok: true, quotaRemaining: q };
}

function parsePayload(e) {
  if (!e) return { ok: false, error: 'Run testMailerPermissions().' };
  var raw = e.postData && typeof e.postData.contents === 'string'
    ? e.postData.contents.trim() : '';
  if (raw) {
    try {
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') return { ok: true, data: o };
    } catch (err) {}
  }
  if (e.parameter) {
    if (typeof e.parameter.payload === 'string' && e.parameter.payload.trim()) {
      try {
        var p = JSON.parse(e.parameter.payload);
        if (p && typeof p === 'object') return { ok: true, data: p };
      } catch (e2) { return { ok: false, error: 'Invalid payload JSON.' }; }
    }
    if (e.parameter.bookingRef || e.parameter.guestEmail) {
      return { ok: true, data: e.parameter };
    }
  }
  return { ok: false, error: 'Empty or invalid JSON body.' };
}

function normData(raw) {
  var d = raw || {}, adds = [], i, a;
  if (Array.isArray(d.addons)) {
    for (i = 0; i < d.addons.length; i++) {
      if ((a = str(d.addons[i], 90))) adds.push(a);
    }
  }
  var pm = str(d.paymentMethod, 30) || 'gcash';
  if (pm !== 'gcash' && pm !== 'bank-transfer' &&
      pm !== 'pay-on-arrival') pm = 'gcash';
  var pl = { 'bank-transfer': 'Bank Transfer Deposit (Balance at Counter)',
    'pay-on-arrival': 'Pay at Counter Upon Arrival (Pencil Booking)',
    gcash: 'GCash Deposit (Balance Paid at Counter)' };
  var out = { addons: adds, paymentMethod: pm,
    nights: Math.max(1, parseInt(d.nights, 10) || 1),
    adults: Math.max(1, parseInt(d.adults, 10) || 1),
    children: Math.max(0, parseInt(d.children, 10) || 0),
    roomsCount: Math.max(1, parseInt(d.roomsCount, 10) || 1),
    hasReceiptAttachment: d.hasReceiptAttachment === true ||
      d.hasReceiptAttachment === 'true',
    designatedEmails: Array.isArray(d.designatedEmails)
      ? d.designatedEmails : [] };
  var fs = [['emailType', 40, 'booking_inquiry'],
    ['templateId', 40, 'booking_confirmed'], ['customMessage', 600, ''],
    ['bookingRef', 32, ''], ['roomName', 100, 'Pearl of Morong Room'],
    ['checkIn', 20, ''], ['checkOut', 20, ''],
    ['guestName', 120, 'Valued Guest'], ['guestEmail', 120, ''],
    ['guestPhone', 40, 'Not provided'],
    ['arrivalTime', 60, 'Standard Check-in (2:00 PM)'],
    ['specialRequests', 600, ''], ['paymentLabel', 100, pl[pm]],
    ['payerAccountName', 120, ''], ['paymentReference', 80, ''],
    ['amountNote', 100, '']];
  for (i = 0; i < fs.length; i++) {
    out[fs[i][0]] = str(d[fs[i][0]], fs[i][1]) || fs[i][2];
  }
  out.bookingRef = out.bookingRef.toUpperCase();
  return out;
}

function str(v, max) {
  if (v === null || v === undefined) return '';
  var s = String(v).trim();
  return max && s.length > max ? s.slice(0, max) : s;
}

function buildNoticeMail(tpl, d) {
  var msg = d.customMessage, suf = d.checkIn ? ' - ' + d.checkIn : '';
  var ref = d.paymentReference ? ' (' + esc(d.paymentReference) + ')' : '';
  var map = {
    booking_confirmed: ['Reservation Confirmed', 'Your Stay Is Confirmed', 1,
      'Your stay at <b>' + R_N + '</b> is <b>confirmed</b>.',
      'Booking Status: Confirmed',
      'Show your reference at Secured Guest Parking Main Entrance.',
      'Booking Confirmed: ' + d.bookingRef + suf,
      'Your reservation at ' + R_N + ' is CONFIRMED.'],
    pencil_reminder: ['Pencil Booking', 'Tentative Pencil Booking', 0,
      'Logged as a tentative <b>Pencil Booking</b> (pay-in-person).',
      'Pencil Booking Policy',
      'Held tentatively. Reply or call ' + R_TEL + ' to finalize.',
      'Pencil Booking: ' + d.bookingRef + suf,
      'Tentative Pencil Booking reminder for ' + d.bookingRef + '.'],
    payment_verified: ['Payment Verified', 'Payment Confirmed & Verified', 1,
      'Admin verified your deposit for <b>' + R_N + '</b>.',
      'Settlement Status: Verified',
      'Deposit slip' + ref + ' verified for ' + esc(d.bookingRef) + '.',
      'Payment Verified: ' + d.bookingRef + suf,
      'Your deposit payment for ' + d.bookingRef + ' is verified.'],
    checkin_directions: ['Arrival Guide', 'Ready for Check-In', 1,
      'We look forward to welcoming you to <b>' + R_N + '</b>.',
      'Directions to Main Entrance', 'SCTEX to Subic-Tipo, then Morong ' +
      'Coastal Rd to Sitio Crossing, Brgy. Nagbalayong, Morong, Bataan.',
      'Check-In Guide: ' + d.bookingRef + suf,
      'Arrival & travel directions for ' + R_N + '.']
  };
  var c = map[tpl] || ['Front Desk', 'Message from Reception Desk', 0,
    'Update from <b>' + R_N + '</b> for <b>' + esc(d.bookingRef) + '</b>.',
    'Front Desk Note', msg ? escBr(msg) : 'Call ' + R_TEL + ' for help.',
    'Front Desk Update: ' + d.bookingRef,
    'Front desk update for booking ' + d.bookingRef + '.'];
  var steps = c[2] ? card(lbl('Check-In Steps') +
    stp('1. Reference', 'Show <b>' + esc(d.bookingRef) + '</b> at arrival.') +
    stp('2. ID & Balance', 'Present valid ID & settle counter balance.') +
    stp('3. Hours', 'Check-in: 2:00 PM | Check-out: 12:00 NN.') +
    stp('4. Arrival', 'Notify us if (' + esc(d.arrivalTime) + ') changes.')) : '';
  var note = msg && tpl !== 'custom_note'
    ? card(lbl('Note from Reception') + p('#081B33', 13, escBr(msg))) : '';
  var rows = coreRows(d) + row('Deposit', esc(d.paymentLabel)) +
    row('Balance', 'Paid at Counter upon Check-in');
  var body = greet(d.guestName, c[3]) + navy(c[4], p('#EAEFF6', 13, c[5])) +
    note + refCard(d.bookingRef, rows) + steps + foot('Questions?');
  var txt = ['Dear ' + d.guestName + ',', '', c[7], '', 'Ref: ' + d.bookingRef,
    'Wing: ' + d.roomName + ' x ' + d.roomsCount, 'Dates: ' +
    (d.checkIn || 'TBD') + ' -> ' + (d.checkOut || 'TBD') + ' (' + d.nights +
    'n)', 'Party: ' + d.adults + 'A, ' + d.children + 'C | ' + d.paymentLabel];
  if (msg) txt.push('', 'Note:', msg);
  txt.push('', 'Call ' + R_TEL + ' | ' + R_ADR);
  return { subject: '[' + R_N + '] ' + c[6], text: txt.join('\n'),
    html: wrapHtml('#081B33', c[0], c[1], R_N + ' - ' + R_SUB, body, 1) };
}

function guestHtml(d) {
  var add = d.addons.length ? d.addons.join(', ') : 'Standard Stay';
  var rows = coreRows(d) + row('Arrival', esc(d.arrivalTime)) +
    row('Extras', esc(add));
  var pen = d.paymentMethod === 'pay-on-arrival';
  var pay = p('#EAEFF6', 13, '<b>Method:</b> ' + esc(d.paymentLabel)) + (pen
    ? p('#E4C572', 12, 'Pencil Booking: Settle in person at Main Entrance.')
    : p('#E4C572', 12, 'Balance paid at the counter upon check-in.') +
      opt('Payer', d.payerAccountName) + opt('Ref No.', d.paymentReference) +
      opt('Deposit', d.amountNote) + (d.hasReceiptAttachment
        ? p('#E4C572', 12, 'Receipt attached for verification.') : ''));
  var req = d.specialRequests
    ? p('#42546B', 13, '<b>Notes:</b> ' + escBr(d.specialRequests)) : '';
  var intro = pen
    ? 'Thank you for choosing <b>' + R_N + '</b> (<b>Pencil Booking</b>).'
    : 'Thank you for choosing <b>' + R_N + '</b>. Deposit only online; ' +
      'balance is paid at check-in.';
  var body = greet(d.guestName, intro) + refCard(d.bookingRef, rows) +
    navy(pen ? 'Pencil Booking' : 'Deposit & Counter Balance', pay) + req +
    foot('Questions or updates?');
  return wrapHtml('#081B33', 'Reservation Request Received', R_N, R_SUB, body, 1);
}

function guestTxt(d) {
  return ['Dear ' + d.guestName + ',', '', 'Thank you for choosing ' + R_N +
    '. Request received.', '', 'Ref: ' + d.bookingRef, 'Wing: ' + d.roomName +
    ' x ' + d.roomsCount, 'Dates: ' + (d.checkIn || 'TBD') + ' -> ' +
    (d.checkOut || 'TBD') + ' (' + d.nights + 'n)', 'Party: ' + d.adults +
    'A, ' + d.children + 'C | ' + d.arrivalTime, 'Payment: ' + d.paymentLabel,
    d.paymentReference ? 'Ref: ' + d.paymentReference : '',
    d.specialRequests ? 'Notes: ' + d.specialRequests : '', '', 'Contact: ' +
    R_TEL + ' | ' + R_ADR].filter(Boolean).join('\n');
}

function staffHtml(d) {
  var r1 = row('Guest', esc(d.guestName)) + row('Email', esc(d.guestEmail)) +
    row('Phone', esc(d.guestPhone)) + row('Wing', esc(d.roomName) + ' x ' +
    d.roomsCount) + row('Dates', esc(d.checkIn || 'TBD') + ' -> ' +
    esc(d.checkOut || 'TBD') + ' (' + d.nights + 'n)') + row('Party',
    d.adults + 'A, ' + d.children + 'C') + row('Arrival', esc(d.arrivalTime));
  var fb = d.paymentMethod === 'pay-on-arrival' ? 'Pay at Counter' : 'Pending';
  var r2 = row('Method', esc(d.paymentLabel)) + row('Payer',
    esc(d.payerAccountName || d.guestName)) + row('Reference',
    esc(d.paymentReference || fb)) + row('Deposit', esc(d.amountNote || 'None')) +
    row('Receipt', d.hasReceiptAttachment ? 'Vault' : 'None');
  var req = d.specialRequests
    ? p('#42546B', 13, '<b>Notes:</b> ' + escBr(d.specialRequests)) : '';
  var body = card(lbl('Guest & Itinerary') + tbl(r1)) +
    card(lbl('Payment Summary') + tbl(r2)) + req +
    p('#64748B', 12, 'Review in Receptionist or Administrator Portal.');
  return wrapHtml('#061426', 'New Reservation Alert',
    esc(d.bookingRef) + ' - ' + esc(d.guestName), '', body, 0);
}

function staffTxt(d) {
  return ['New Reservation - ' + d.bookingRef, 'Guest: ' + d.guestName + ' (' +
    d.guestEmail + ' / ' + d.guestPhone + ')', 'Wing: ' + d.roomName +
    ' x ' + d.roomsCount, 'Dates: ' + (d.checkIn || 'TBD') + ' -> ' +
    (d.checkOut || 'TBD'), 'Payment: ' + d.paymentLabel,
    d.paymentReference ? 'Ref: ' + d.paymentReference : '',
    d.specialRequests ? 'Notes: ' + d.specialRequests : '']
    .filter(Boolean).join('\n');
}

function coreRows(d) {
  return row('Room Wing', esc(d.roomName) + ' x ' + d.roomsCount) +
    row('Check-in', esc(d.checkIn || 'TBD') + ' (2:00 PM)') +
    row('Check-out', esc(d.checkOut || 'TBD') + ' (12:00 NN)') +
    row('Duration', d.nights + ' night(s)') +
    row('Party', d.adults + ' adult(s), ' + d.children + ' child(ren)');
}

function getRecipients(list) {
  var all = (Array.isArray(list) ? list : []).concat(R_DEF), seen = {}, out = [];
  for (var i = 0; i < all.length; i++) {
    var a = String(all[i] || '').trim().toLowerCase();
    if (E_RE.test(a) && !seen[a]) { seen[a] = 1; out.push(a); }
  }
  return out.slice(0, 10);
}

function el(s, h) { return '<div style="' + s + '">' + h + '</div>'; }
function p(c, sz, h) {
  return '<p style="margin:4px 0 8px;font-size:' + sz + 'px;color:' + c +
    '">' + h + '</p>';
}
function opt(k, v) {
  return v ? p('#DCE4F0', 12, '<b>' + k + ':</b> ' + esc(v)) : '';
}
function wrapHtml(bg, k, title, sub, inner, ftOn) {
  var ft = ftOn ? el('background:#061426;padding:10px;text-align:center;' +
    'color:#E4C572;font-size:11px', 'PEARL OF MORONG - BATAAN') : '';
  return el('padding:16px 10px;background:#FAF9F5;font-family:Arial;' +
    'color:#081B33', el('max-width:600px;margin:0 auto;background:#FFF;' +
    'border:1px solid #DFD8C5;border-radius:12px;overflow:hidden',
    el('background:' + bg + ';padding:18px 22px;border-bottom:3px solid ' +
      '#C59B38', lbl2('#E4C572', k) + '<h1 style="margin:4px 0 0;' +
      'font-size:20px;color:#FFF">' + title + '</h1>' +
      (sub ? p('#B8C7DE', 12, sub) : '')) +
    el('padding:18px 22px', inner) + ft));
}
function greet(n, i) {
  return p('#081B33', 15, 'Dear <b>' + esc(n) + '</b>,') +
    p('#42546B', 14, i);
}
function refCard(r, rows) {
  return card(lbl('Booking Reference') + el('font-size:20px;font-weight:700;' +
    'color:#081B33;margin-bottom:8px', esc(r)) + tbl(rows));
}
function card(h) {
  return el('background:#FAF9F5;border:1px solid #DFD8C5;border-radius:10px;' +
    'padding:14px;margin-bottom:14px', h);
}
function navy(t, b) {
  return el('background:#081B33;color:#FFF;border:1px solid #C59B38;' +
    'border-radius:10px;padding:14px;margin-bottom:14px', lbl2('#E4C572', t) + b);
}
function foot(h) {
  return el('border-top:1px solid #DFD8C5;padding-top:10px;font-size:12px;' +
    'color:#64748B', '<b>' + h + '</b> Call ' + R_TEL + '.<br/>' + R_ADR);
}
function lbl(t) { return lbl2('#8E6D20', t); }
function lbl2(c, t) {
  return el('font-size:11px;font-weight:700;text-transform:uppercase;color:' +
    c + ';margin-bottom:6px', t);
}
function tbl(r) {
  return '<table style="width:100%;border-collapse:collapse;' +
    'font-size:13px">' + r + '</table>';
}
function stp(t, d) {
  return el('padding:6px 0;border-top:1px solid #E6DFCE', '<b>' + t +
    '</b><br/><span style="font-size:12px;color:#42546B">' + d + '</span>');
}
function row(k, v) {
  var b = 'padding:5px 0;border-top:1px solid #E6DFCE;';
  return '<tr><td style="' + b + 'color:#64748B;width:38%">' + k +
    '</td><td style="' + b + 'color:#081B33;font-weight:500;text-align:right">' +
    v + '</td></tr>';
}
function esc(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escBr(s) { return esc(s).replace(/\r?\n/g, '<br/>'); }
function jsonOut(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

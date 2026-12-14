const crypto = require('crypto');
const nodemailer = require('nodemailer');

const TARGET_ALERT_EMAIL = (process.env.ADMIN_ALERT_EMAIL || 'vandesisters.alert@gmail.com').trim();

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function escHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function nowIst24() {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(new Date());
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|ul|li|div|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-family-passcode, x-vande-passcode');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: { message: 'Method not allowed' } });
  }

  let body = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch (_) {
      body = {};
    }
  }

  const providedCode =
    req.headers['x-family-passcode'] ||
    req.headers['x-vande-passcode'] ||
    body.passcode ||
    '';
  const familyCode = process.env.FAMILY_PASSCODE || '';
  const watchdogCode = process.env.WATCHDOG_PASSCODE || '';

  const authorized =
    isValidPasscode(providedCode, familyCode) ||
    isValidPasscode(providedCode, watchdogCode);

  if (!authorized) {
    return res.status(401).json({ error: { message: 'Unauthorized: Invalid family passcode.' } });
  }

  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').trim();
  if (!gmailUser || !gmailPass) {
    return res.status(500).json({
      error: { message: 'Missing GMAIL_USER or GMAIL_APP_PASSWORD in Vercel Environment Variables.' }
    });
  }

  const mailer = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailPass }
  });

  const kind = String(body.kind || '').trim().toLowerCase();
  const timestampIst = `${nowIst24()} IST`;

  try {
    if (kind === 'feedback') {
      const name = String(body.name || 'Family Member').trim();
      const category = String(body.category || 'General Feedback').trim();
      const message = String(body.message || '').trim();
      const extStatus = String(body.extensionStatus || 'Unknown').trim();
      const pageUrl = String(body.pageUrl || '').trim();

      if (!message) {
        return res.status(400).json({ error: { message: 'Feedback message is required.' } });
      }

      const subject = `[Vande Sister Feedback] ${category} — ${name}`;
      const html = `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;line-height:1.55;color:#0f172a;">
          <h2 style="margin:0 0 10px;color:#ea580c;">New Vande Sister 3.1 Feedback</h2>
          <ul>
            <li><strong>From:</strong> ${escHtml(name)}</li>
            <li><strong>Category:</strong> ${escHtml(category)}</li>
            <li><strong>Extension Status:</strong> ${escHtml(extStatus)}</li>
            <li><strong>Submitted At:</strong> ${escHtml(timestampIst)}</li>
            ${pageUrl ? `<li><strong>Page:</strong> ${escHtml(pageUrl)}</li>` : ''}
          </ul>
          <div style="margin-top:12px;padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;white-space:pre-wrap;">${escHtml(message)}</div>
        </div>
      `;

      await mailer.sendMail({
        from: `"Vande Sister Portal" <${gmailUser}>`,
        to: TARGET_ALERT_EMAIL,
        subject,
        text: htmlToText(html),
        html
      });

      return res.status(200).json({ ok: true, sentTo: TARGET_ALERT_EMAIL });
    }

    if (kind === 'booking_success') {
      const pnr = String(body.pnr || '').trim();
      const trainNo = String(body.trainNumber || '').trim();
      const trainName = String(body.trainName || '').trim();
      const fromStn = String(body.fromStation || '').trim().toUpperCase();
      const toStn = String(body.toStation || '').trim().toUpperCase();
      const travelDate = String(body.travelDate || '').trim();
      const travelClass = String(body.travelClass || '').trim().toUpperCase();
      const quota = String(body.quota || 'GENERAL').trim().toUpperCase();
      const mode = String(body.mode || 'NORMAL').trim().toUpperCase();
      const paymentMethod = String(body.paymentMethod || '').trim();
      const bookingStatus = String(body.bookingStatus || 'Confirmed on IRCTC').trim();
      const totalFare = String(body.totalFare || '').trim();
      const transactionId = String(body.transactionId || '').trim();
      const passengers = Array.isArray(body.passengers)
        ? body.passengers
            .map((p) => (typeof p === 'string' ? p : p && p.name ? `${p.name}${p.berth ? ` (${p.berth})` : ''}` : ''))
            .filter(Boolean)
            .join(', ')
        : String(body.passengers || '').trim();

      const subject = `[Vande Sister Ticket Booked] ${pnr ? `PNR ${pnr} · ` : ''}Train ${trainNo || '--'} (${fromStn || '--'} -> ${toStn || '--'})`;
      const html = `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:580px;line-height:1.55;color:#0f172a;">
          <h2 style="margin:0 0 10px;color:#059669;">Ticket Booked Successfully via Vande Sister 3.1</h2>
          <ul>
            <li><strong>PNR Number:</strong> ${escHtml(pnr || 'Generated on IRCTC (check ERS)')}</li>
            <li><strong>Status / Berths:</strong> ${escHtml(bookingStatus)}</li>
            <li><strong>Train:</strong> ${escHtml(trainNo || '--')}${trainName ? ` · ${escHtml(trainName)}` : ''}</li>
            <li><strong>Route:</strong> ${escHtml(fromStn || '--')} → ${escHtml(toStn || '--')}</li>
            <li><strong>Journey Date:</strong> ${escHtml(travelDate || '--')}</li>
            <li><strong>Class &amp; Quota:</strong> ${escHtml(travelClass || '--')} · ${escHtml(quota)} (${escHtml(mode)})</li>
            <li><strong>Passengers:</strong> ${escHtml(passengers || 'As selected on IRCTC')}</li>
            ${paymentMethod ? `<li><strong>Payment Mode:</strong> ${escHtml(paymentMethod)}</li>` : ''}
            ${totalFare ? `<li><strong>Total Fare:</strong> ${escHtml(totalFare)}</li>` : ''}
            ${transactionId ? `<li><strong>Transaction ID:</strong> ${escHtml(transactionId)}</li>` : ''}
            <li><strong>Booked At:</strong> ${escHtml(timestampIst)}</li>
          </ul>
        </div>
      `;

      await mailer.sendMail({
        from: `"Vande Sister Rail Agent" <${gmailUser}>`,
        to: TARGET_ALERT_EMAIL,
        subject,
        text: htmlToText(html),
        html
      });

      return res.status(200).json({ ok: true, sentTo: TARGET_ALERT_EMAIL });
    }

    return res.status(400).json({ error: { message: 'Unsupported notification kind.' } });
  } catch (err) {
    return res.status(500).json({
      error: { message: err.message || 'Failed to send Gmail notification.' }
    });
  }
};
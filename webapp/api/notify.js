const crypto = require('crypto');
const nodemailer = require('nodemailer');

const TARGET_ALERT_EMAIL = (process.env.ADMIN_ALERT_EMAIL || 'vandesister.alerts@gmail.com').trim();
const GIST_ID = (process.env.GIST_ID || '').trim();
const GIST_TOKEN = (process.env.GIST_TOKEN || '').trim();
const STATS_FILENAME = 'vande-stats.json';

const RAW_INIT_COUNT = process.env.INITIAL_BOOKED_COUNT;
const INITIAL_BOOKED_COUNT =
  RAW_INIT_COUNT !== undefined && String(RAW_INIT_COUNT).trim() !== ''
    ? Math.max(0, parseInt(RAW_INIT_COUNT, 10) || 0)
    : 8;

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

function extractPassengerNames(rawPassengers) {
  if (Array.isArray(rawPassengers)) {
    return rawPassengers
      .map((p) => (typeof p === 'string' ? p : p && p.name ? p.name : ''))
      .map((s) => String(s || '').replace(/\s*\([^)]*\)\s*$/, '').trim())
      .filter(Boolean);
  }
  const str = String(rawPassengers || '').trim();
  if (!str || /^as selected on irctc$/i.test(str)) return [];
  return str
    .split(',')
    .map((s) => s.replace(/\s*\([^)]*\)\s*$/, '').trim())
    .filter(Boolean);
}

function cleanBookingStatus(raw, passengerNames = []) {
  const text = String(raw || '').trim();
  if (!text) return 'Confirmed on IRCTC';

  const isTest = /test verification/i.test(text);
  const tokenRe =
    /(?:CNF\s*\/\s*[A-Z]{1,3}\d{0,2}\s*\/\s*\d{1,3}(?:\s*\/\s*(?:CABIN|COUPE|LB|MB|UB|SL|SU|SM|WS|NC|MS|AS|CB|CP))?|\b(?:GNWL|RLWL|PQWL|TQWL|CKWL|RLGN|RAC|WL)[\/\s-]?\d{1,4}(?:\/(?:WL|RAC)[\/\s-]?\d{1,4})?|\bCNF(?=$|[\s,;\/|]|CURRENT|BOOKING|BOOK|STATUS|\d))/gi;

  const matches = text.match(tokenRe);
  if (!matches || matches.length === 0) {
    return text;
  }

  const normalized = matches
    .map((m) =>
      m
        .trim()
        .toUpperCase()
        .replace(/\s*\/\s*/g, '/')
        .replace(/[\s-]+/g, '/')
    )
    .filter(Boolean);

  if (normalized.length === 0) return text;

  const names = Array.isArray(passengerNames) ? passengerNames.filter(Boolean) : [];
  let seats = [];

  // IRCTC displays Booking Status + Current Status for each passenger (2 entries per passenger)
  if (names.length > 0 && normalized.length === names.length * 2) {
    for (let i = 0; i < names.length; i++) {
      seats.push(normalized[i * 2 + 1]);
    }
  } else {
    const seen = new Set();
    for (const token of normalized) {
      if (!seen.has(token)) {
        seen.add(token);
        seats.push(token);
      }
    }
    // Preserve one "CNF" per passenger for 1A bookings where berths are allotted at charting
    if (names.length > 1 && seats.length === 1 && seats[0] === 'CNF') {
      seats = names.map(() => 'CNF');
    }
  }

  const formatted = seats.map((seat, idx) =>
    names[idx] ? `${seat} (${names[idx]})` : seat
  );

  return `${formatted.join(', ')}${isTest ? ' (Test Verification)' : ''}`;
}

async function readBookedStats() {
  if (!GIST_ID || !GIST_TOKEN) {
    return { bookedCount: 0, recentKeys: [], configured: false };
  }

  const resp = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
    headers: {
      Authorization: `Bearer ${GIST_TOKEN}`,
      Accept: 'application/vnd.github+json'
    },
    signal: AbortSignal.timeout(10000)
  });

  if (!resp.ok) {
    throw new Error(`Gist stats read failed (${resp.status})`);
  }

  const gist = await resp.json();
  const raw = gist.files?.[STATS_FILENAME]?.content;
  if (!raw) {
    return { bookedCount: 0, recentKeys: [], configured: true };
  }

  try {
    const parsed = JSON.parse(raw);
    return {
      bookedCount: Math.max(0, Number(parsed.bookedCount) || 0),
      recentKeys: Array.isArray(parsed.recentKeys) ? parsed.recentKeys : [],
      configured: true
    };
  } catch (_) {
    return { bookedCount: 0, recentKeys: [], configured: true };
  }
}

async function incrementBookedStats(dedupeKey, isTestBooking) {
  if (!GIST_ID || !GIST_TOKEN) {
    return INITIAL_BOOKED_COUNT;
  }

  const stats = await readBookedStats();
  if (isTestBooking) {
    return INITIAL_BOOKED_COUNT + stats.bookedCount;
  }

  const normalizedKey = String(dedupeKey || '').trim().toUpperCase();
  if (normalizedKey && stats.recentKeys.includes(normalizedKey)) {
    return INITIAL_BOOKED_COUNT + stats.bookedCount;
  }

  const nextCount = stats.bookedCount + 1;
  const nextKeys = normalizedKey
    ? [...stats.recentKeys, normalizedKey].slice(-250)
    : stats.recentKeys;

  const payload = {
    bookedCount: nextCount,
    recentKeys: nextKeys,
    updatedAt: `${nowIst24()} IST`
  };

  const patchResp = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${GIST_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      files: {
        [STATS_FILENAME]: { content: JSON.stringify(payload, null, 2) }
      }
    }),
    signal: AbortSignal.timeout(10000)
  });

  if (!patchResp.ok) {
    throw new Error(`Gist stats update failed (${patchResp.status})`);
  }

  return INITIAL_BOOKED_COUNT + nextCount;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-family-passcode, x-vande-passcode');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Public read-only counter for the portal footer (returns only the integer count)
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const stats = await readBookedStats();
      return res.status(200).json({
        ok: true,
        bookedCount: INITIAL_BOOKED_COUNT + stats.bookedCount
      });
    } catch (_) {
      return res.status(200).json({
        ok: true,
        bookedCount: INITIAL_BOOKED_COUNT
      });
    }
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

      if (!message) {
        return res.status(400).json({ error: { message: 'Feedback message is required.' } });
      }

      const subject = `[Vande Sisters Feedback] ${category} — ${name}`;
      const html = `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;line-height:1.55;color:#0f172a;">
          <h2 style="margin:0 0 10px;color:#ea580c;">New Vande Sisters 3.1 Feedback</h2>
          <ul>
            <li><strong>From:</strong> ${escHtml(name)}</li>
            <li><strong>Category:</strong> ${escHtml(category)}</li>
            <li><strong>Submitted At:</strong> ${escHtml(timestampIst)}</li>
          </ul>
          <div style="margin-top:12px;padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;white-space:pre-wrap;">${escHtml(message)}</div>
        </div>
      `;

      await mailer.sendMail({
        from: `"Vande Sisters Portal" <${gmailUser}>`,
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
      const totalFare = String(body.totalFare || '').trim();
      const transactionId = String(body.transactionId || '').trim();

      const passengerNames = extractPassengerNames(body.passengers);
      const passengers = Array.isArray(body.passengers)
        ? body.passengers
            .map((p) => (typeof p === 'string' ? p : p && p.name ? `${p.name}${p.berth ? ` (${p.berth})` : ''}` : ''))
            .filter(Boolean)
            .join(', ')
        : String(body.passengers || '').trim();

      const rawBookingStatus = String(body.bookingStatus || 'Confirmed on IRCTC').trim();
      const bookingStatus = cleanBookingStatus(rawBookingStatus, passengerNames);

      const subject = `[Vande Sisters Ticket Booked] ${pnr ? `PNR ${pnr} · ` : ''}Train ${trainNo || '--'} (${fromStn || '--'} -> ${toStn || '--'})`;
      const html = `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:580px;line-height:1.55;color:#0f172a;">
          <h2 style="margin:0 0 10px;color:#059669;">Ticket Booked Successfully via Vande Sisters 3.1</h2>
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
        from: `"Vande Sisters Rail Agent" <${gmailUser}>`,
        to: TARGET_ALERT_EMAIL,
        subject,
        text: htmlToText(html),
        html
      });

      const isTestBooking =
        /^TEST/i.test(pnr) || /test verification/i.test(rawBookingStatus);
      const dedupeKey =
        String(body.dedupeKey || '').trim() ||
        pnr ||
        `${trainNo}|${fromStn}|${toStn}|${travelDate}|${passengers}`;

      let bookedCount = null;
      try {
        bookedCount = await incrementBookedStats(dedupeKey, isTestBooking);
      } catch (statsErr) {
        console.warn('Booked counter update skipped:', statsErr.message);
      }

      return res.status(200).json({ ok: true, sentTo: TARGET_ALERT_EMAIL, bookedCount });
    }

    return res.status(400).json({ error: { message: 'Unsupported notification kind.' } });
  } catch (err) {
    return res.status(500).json({
      error: { message: err.message || 'Failed to send Gmail notification.' }
    });
  }
};
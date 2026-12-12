const crypto = require('crypto');

const GIST_FILENAME = 'vande-trips.json';
const AC_CLASSES = new Set(['1A', '2A', '3A', '3E', 'CC', 'EC', 'EV']);

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function normalizeEmails(input) {
  return String(input || '')
    .split(',')
    .map((e) => e.trim())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    .join(', ');
}

function addDaysISO(iso, deltaDays) {
  const [y, m, d] = String(iso).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function buildDualDateTrip(body, alertEmail) {
  const boardingDate = String(body.boardingDate || '').slice(0, 10);
  const boardingDayNumber = Math.max(1, Number(body.boardingDayNumber) || 1);
  const originDate = addDaysISO(boardingDate, -(boardingDayNumber - 1));
  const travelClass = String(body.travelClass || '3A').toUpperCase();
  const isAC = AC_CLASSES.has(travelClass);

  return {
    id: `trip_${Date.now()}`,
    trainNo: String(body.trainNo || '').trim(),
    trainName: String(body.trainName || '').trim(),
    from: String(body.from || '').toUpperCase().trim(),
    to: String(body.to || '').toUpperCase().trim(),
    travelClass,
    quota: String(body.quota || 'TATKAL').toUpperCase(), // 'ARP', 'TATKAL', or 'BOOKED'
    alertEmail,
    boardingDate,
    boardingTime: String(body.boardingTime || '00:00').trim(), // HH:MM IST
    boardingDayNumber,
    originDate,
    arpDate: addDaysISO(originDate, -60),
    tatkalDate: addDaysISO(originDate, -1),
    tatkalTime: isAC ? '10:00' : '11:00',
    leaveLeadMins: Number(body.leaveLeadMins) || 45,
    status: 'active',
    arpAlertSent: false,
    tatkalAlertSent: false,
    lastAlertedDelayMins: 0,
    createdAt: new Date().toISOString()
  };
}

async function readVault(gistId, token) {
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json'
    }
  });
  if (!res.ok) throw new Error(`Gist read failed (${res.status})`);
  const gist = await res.json();
  const raw = gist.files?.[GIST_FILENAME]?.content || '{"trips":[]}';
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed.trips) ? parsed : { trips: [] };
}

async function writeVault(gistId, token, data) {
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      files: {
        [GIST_FILENAME]: { content: JSON.stringify(data, null, 2) }
      }
    })
  });
  if (!res.ok) throw new Error(`Gist write failed (${res.status})`);
}

module.exports = async function handler(req, res) {
  const providedCode = req.headers['x-family-passcode'] || req.headers['x-vande-passcode'] || '';
  const familyCode = process.env.FAMILY_PASSCODE || '';
  const watchdogCode = process.env.WATCHDOG_PASSCODE || '';

  const authorized =
    isValidPasscode(providedCode, familyCode) ||
    isValidPasscode(providedCode, watchdogCode);

  if (!authorized) {
    return res.status(401).json({ error: { message: 'Unauthorized: Invalid family passcode.' } });
  }

  const gistId = (process.env.GIST_ID || '').trim();
  const gistToken = (process.env.GIST_TOKEN || '').trim();
  if (!gistId || !gistToken) {
    return res.status(500).json({ error: { message: 'GIST_ID or GIST_TOKEN missing in Vercel settings.' } });
  }

  let body = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch (_) {
      body = {};
    }
  }

  try {
    const vault = await readVault(gistId, gistToken);

    if (req.method === 'GET') {
      return res.status(200).json({ trips: vault.trips.filter((t) => t.status === 'active') });
    }

    if (req.method === 'POST') {
      const boardingDate = String(body.boardingDate || '').slice(0, 10);
      const alertEmail = normalizeEmails(body.alertEmail || body.alertEmails);

      if (!body.trainNo || !/^\d{4}-\d{2}-\d{2}$/.test(boardingDate)) {
        return res.status(400).json({ error: { message: 'trainNo and valid YYYY-MM-DD boardingDate are required.' } });
      }
      if (!alertEmail) {
        return res.status(400).json({ error: { message: 'A valid alertEmail is required to arm the watchdog.' } });
      }

      const trip = buildDualDateTrip(body, alertEmail);
      vault.trips = vault.trips.filter(
        (t) =>
          !(
            t.trainNo === trip.trainNo &&
            t.boardingDate === trip.boardingDate &&
            t.quota === trip.quota &&
            t.alertEmail === trip.alertEmail
          )
      );
      vault.trips.unshift(trip);
      await writeVault(gistId, gistToken, vault);
      return res.status(201).json({ ok: true, trip });
    }

    if (req.method === 'DELETE') {
      const id = req.query?.id || body.id;
      vault.trips = vault.trips.filter((t) => t.id !== id);
      await writeVault(gistId, gistToken, vault);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: { message: 'Method not allowed' } });
  } catch (err) {
    return res.status(500).json({ error: { message: err.message || 'Watchdog vault failed.' } });
  }
};
const crypto = require('crypto');

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedCode = process.env.FAMILY_PASSCODE || '';
  const providedCode = req.headers['x-family-passcode'] || '';
  if (!isValidPasscode(providedCode, expectedCode)) {
    return res.status(401).json({ error: { message: 'Unauthorized: Invalid family passcode.' } });
  }

  const apiKey = (process.env.RAILRADAR_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: { message: 'RAILRADAR_API_KEY is missing in Vercel settings.' } });
  }

  const trainNo = String(req.query.trainNo || '').trim().toUpperCase();
  let url = '';

  if (trainNo) {
    if (!/^[0-9A-Z_-]{4,10}$/.test(trainNo)) {
      return res.status(400).json({ error: { message: 'Invalid train number.' } });
    }
    url = `https://api.railradar.in/v1/trains/${encodeURIComponent(trainNo)}?haltsOnly=true`;
  } else {
    const src = String(req.query.src || '').trim().toUpperCase();
    const dst = String(req.query.dst || '').trim().toUpperCase();
    const date = String(req.query.date || '').trim();
    const byCity = String(req.query.byCity || '').toLowerCase() === 'true';

    if (!/^[A-Z0-9]{1,10}$/.test(src) || !/^[A-Z0-9]{1,10}$/.test(dst)) {
      return res.status(400).json({ error: { message: 'Invalid station code.' } });
    }

    const params = new URLSearchParams();
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) params.set('date', date);
    if (byCity) params.set('byCity', 'true');
    const qs = params.toString();
    url = `https://api.railradar.in/v1/trains/between/${encodeURIComponent(src)}/${encodeURIComponent(dst)}${qs ? `?${qs}` : ''}`;
  }

  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json'
      }
    });

    const remMonth = upstream.headers.get('X-RateLimit-Remaining-Month');
    if (remMonth !== null) {
      res.setHeader('X-RateLimit-Remaining-Month', remMonth);
    }

    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: { message: err.message || 'RailRadar proxy failed.' } });
  }
};
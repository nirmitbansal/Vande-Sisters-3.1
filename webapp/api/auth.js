const crypto = require('crypto');

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expected = process.env.FAMILY_PASSCODE || '';
  if (!expected) {
    return res.status(500).json({ error: 'FAMILY_PASSCODE is not set in Vercel Environment Variables.' });
  }

  let body = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch (_) {
      body = {};
    }
  }

  const provided = req.headers['x-family-passcode'] || body.passcode || '';

  if (!isValidPasscode(provided, expected)) {
    return res.status(401).json({ ok: false, error: 'Incorrect family passcode.' });
  }

  return res.status(200).json({ ok: true });
};
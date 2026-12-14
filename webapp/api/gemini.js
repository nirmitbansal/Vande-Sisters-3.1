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

  const expectedCode = process.env.FAMILY_PASSCODE || '';
  const providedCode = req.headers['x-family-passcode'] || '';
  if (!isValidPasscode(providedCode, expectedCode)) {
    return res.status(401).json({ error: { message: 'Unauthorized: Invalid family passcode.' } });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: { message: 'GEMINI_API_KEY is missing in Vercel settings.' } });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const model = String(body.model || 'gemini-3.5-flash-lite').trim();

    if (!/^gemini-[a-z0-9.-]+$/i.test(model)) {
      return res.status(400).json({ error: { message: 'Invalid Gemini model name.' } });
    }

    const upstreamPayload = {
      systemInstruction: body.systemInstruction,
      contents: body.contents,
      generationConfig: body.generationConfig
    };

    if (Array.isArray(body.tools) && body.tools.length > 0) {
      upstreamPayload.tools = body.tools;
    }
    if (body.toolConfig && typeof body.toolConfig === 'object') {
      upstreamPayload.toolConfig = body.toolConfig;
    }

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(upstreamPayload)
      }
    );

    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: { message: err.message || 'Gemini proxy failed.' } });
  }
};
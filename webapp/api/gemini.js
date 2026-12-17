const crypto = require('crypto');

const DEFAULT_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite'
];

const MODEL_COOLDOWN_MS = 2 * 60 * 1000;
const TEXT_TIMEOUT_MS = 7800;
const MEDIA_TIMEOUT_MS = 15000;

let stickyHealthyModel = '';
const modelCooldownUntil = new Map();
const modelThinkingSupport = new Map(); // model -> 'MINIMAL' | 'LOW' | 'NONE'

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function defaultThinkingModeForModel(modelName) {
  const m = String(modelName || '').toLowerCase();
  if (m.startsWith('gemini-4') || m.startsWith('gemini-3.8')) {
    return 'LOW';
  }
  return 'MINIMAL';
}

function hasInlineMediaParts(contents) {
  if (!Array.isArray(contents)) return false;
  return contents.some(
    (turn) =>
      turn &&
      Array.isArray(turn.parts) &&
      turn.parts.some((p) => p && (p.inlineData || p.fileData))
  );
}

function buildOrderedModels(primaryModel, candidateList) {
  const raw = [];
  if (stickyHealthyModel) raw.push(stickyHealthyModel);
  if (primaryModel) raw.push(primaryModel);
  if (Array.isArray(candidateList)) raw.push(...candidateList);
  raw.push(...DEFAULT_FALLBACK_MODELS);

  const unique = [];
  const seen = new Set();
  for (const item of raw) {
    const m = String(item || '').trim();
    if (!m || !/^gemini-[a-z0-9.-]+$/i.test(m) || seen.has(m)) continue;
    seen.add(m);
    unique.push(m);
  }

  const now = Date.now();
  const healthy = [];
  const cooling = [];
  for (const m of unique) {
    if ((modelCooldownUntil.get(m) || 0) > now) cooling.push(m);
    else healthy.push(m);
  }
  return [...healthy, ...cooling];
}

function buildGenerationConfigForAttempt(baseGenConfig, modelName, thinkingMode) {
  const cfg = baseGenConfig && typeof baseGenConfig === 'object' ? { ...baseGenConfig } : {};
  delete cfg.thinkingConfig;

  if (thinkingMode === 'MINIMAL' || thinkingMode === 'LOW') {
    cfg.thinkingConfig = { thinkingLevel: thinkingMode };
  }
  return cfg;
}

async function callUpstreamGemini(apiKey, model, payload, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      }
    );
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return {
        status: 504,
        ok: false,
        data: { error: { message: `${model} timed out after ${Math.round(timeoutMs / 1000)}s` } }
      };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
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
    const requestedModel = String(body.model || 'gemini-3.5-flash-lite').trim();
    if (!/^gemini-[a-z0-9.-]+$/i.test(requestedModel)) {
      return res.status(400).json({ error: { message: 'Invalid Gemini model name.' } });
    }

    const modelsToTry = buildOrderedModels(requestedModel, body.models);
    const timeoutMs = hasInlineMediaParts(body.contents) ? MEDIA_TIMEOUT_MS : TEXT_TIMEOUT_MS;

    let lastStatus = 503;
    let lastData = { error: { message: 'All Gemini models are temporarily busy.' } };

    for (let i = 0; i < modelsToTry.length; i++) {
      const model = modelsToTry[i];
      const preferredThinking = modelThinkingSupport.get(model) || defaultThinkingModeForModel(model);
      const thinkingFallbacks =
        preferredThinking === 'MINIMAL'
          ? ['MINIMAL', 'LOW', 'NONE']
          : preferredThinking === 'LOW'
          ? ['LOW', 'NONE']
          : ['NONE'];

      for (const tMode of thinkingFallbacks) {
        const upstreamPayload = {
          systemInstruction: body.systemInstruction,
          contents: body.contents,
          generationConfig: buildGenerationConfigForAttempt(body.generationConfig, model, tMode)
        };

        if (Array.isArray(body.tools) && body.tools.length > 0) {
          upstreamPayload.tools = body.tools;
        }
        if (body.toolConfig && typeof body.toolConfig === 'object') {
          upstreamPayload.toolConfig = body.toolConfig;
        }

        const result = await callUpstreamGemini(apiKey, model, upstreamPayload, timeoutMs);
        lastStatus = result.status;
        lastData = result.data;

        if (result.ok) {
          stickyHealthyModel = model;
          modelCooldownUntil.delete(model);
          modelThinkingSupport.set(model, tMode);
          res.setHeader('X-Active-Gemini-Model', model);
          if (result.data && typeof result.data === 'object') {
            result.data._activeModel = model;
          }
          return res.status(200).json(result.data);
        }

        const errMsg =
          (result.data && result.data.error && result.data.error.message) || '';

        // Auth/key errors should return immediately without rotating models
        if (result.status === 401 || result.status === 403) {
          return res.status(result.status).json(result.data);
        }

        // If this 400 was specifically due to thinkingLevel/thinkingConfig, step down thinking mode on same model
        if (
          result.status === 400 &&
          tMode !== 'NONE' &&
          /thinking|level|budget|unknown name|invalid value/i.test(errMsg)
        ) {
          continue;
        }

        // Otherwise put this model on cooldown and fail over server-side immediately
        modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
        break;
      }
    }

    return res.status(lastStatus).json(lastData);
  } catch (err) {
    return res.status(500).json({ error: { message: err.message || 'Gemini proxy failed.' } });
  }
};
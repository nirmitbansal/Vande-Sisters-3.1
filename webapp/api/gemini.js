const crypto = require('crypto');

const DEFAULT_FALLBACK_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen'
];

const MODEL_COOLDOWN_MS = 2 * 60 * 1000;
const TEXT_PER_MODEL_TIMEOUT_MS = 4800;
const TEXT_TOTAL_BUDGET_MS = 8200;
const TEXT_HEDGE_INTERVAL_MS = 1500;

const MEDIA_PER_MODEL_TIMEOUT_MS = 12500;
const MEDIA_TOTAL_BUDGET_MS = 15500;
const MEDIA_HEDGE_INTERVAL_MS = 5500;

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
  raw.push(...DEFAULT_FALLBACK_MODELS);
  if (primaryModel) raw.push(primaryModel);
  if (Array.isArray(candidateList)) raw.push(...candidateList);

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

function buildGenerationConfigForAttempt(baseGenConfig, thinkingMode) {
  const cfg = baseGenConfig && typeof baseGenConfig === 'object' ? { ...baseGenConfig } : {};
  delete cfg.thinkingConfig;

  if (thinkingMode === 'MINIMAL' || thinkingMode === 'LOW') {
    cfg.thinkingConfig = { thinkingLevel: thinkingMode };
  }
  return cfg;
}

async function runSingleModelWithThinkingStepdown(apiKey, model, body, perModelTimeoutMs, externalControllers) {
  const preferredThinking = modelThinkingSupport.get(model) || defaultThinkingModeForModel(model);
  const fallbacks =
    preferredThinking === 'MINIMAL'
      ? ['MINIMAL', 'LOW', 'NONE']
      : preferredThinking === 'LOW'
      ? ['LOW', 'NONE']
      : ['NONE'];

  const startedAt = Date.now();
  let lastResult = {
    status: 504,
    ok: false,
    model,
    data: { error: { message: `${model} timed out` } }
  };

  for (const tMode of fallbacks) {
    const elapsed = Date.now() - startedAt;
    const remainingMs = perModelTimeoutMs - elapsed;
    if (remainingMs < 450) break;

    const controller = new AbortController();
    externalControllers.add(controller);
    const timer = setTimeout(() => controller.abort(), remainingMs);

    const upstreamPayload = {
      systemInstruction: body.systemInstruction,
      contents: body.contents,
      generationConfig: buildGenerationConfigForAttempt(body.generationConfig, tMode)
    };
    if (Array.isArray(body.tools) && body.tools.length > 0) {
      upstreamPayload.tools = body.tools;
    }
    if (body.toolConfig && typeof body.toolConfig === 'object') {
      upstreamPayload.toolConfig = body.toolConfig;
    }

    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(upstreamPayload),
          signal: controller.signal
        }
      );
      const data = await resp.json().catch(() => ({}));
      clearTimeout(timer);
      externalControllers.delete(controller);

      if (resp.ok) {
        modelThinkingSupport.set(model, tMode);
        return { status: 200, ok: true, model, data };
      }

      lastResult = { status: resp.status, ok: false, model, data };

      if (resp.status === 401 || resp.status === 403) {
        return { ...lastResult, fatalAuth: true };
      }

      const errMsg = (data && data.error && data.error.message) || '';
      if (
        resp.status === 400 &&
        tMode !== 'NONE' &&
        /thinking|level|budget|unknown name|invalid value/i.test(errMsg)
      ) {
        continue;
      }

      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      return lastResult;
    } catch (err) {
      clearTimeout(timer);
      externalControllers.delete(controller);
      const aborted = err && err.name === 'AbortError';
      if (aborted) {
        modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
        return {
          status: 504,
          ok: false,
          model,
          data: { error: { message: `${model} timed out after ${(perModelTimeoutMs / 1000).toFixed(1)}s` } }
        };
      }
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      return {
        status: 502,
        ok: false,
        model,
        data: { error: { message: err.message || `${model} network error` } }
      };
    }
  }

  return lastResult;
}

function executeHedgedModelRace(apiKey, modelsToTry, body, isMedia) {
  const perModelTimeoutMs = isMedia ? MEDIA_PER_MODEL_TIMEOUT_MS : TEXT_PER_MODEL_TIMEOUT_MS;
  const totalBudgetMs = isMedia ? MEDIA_TOTAL_BUDGET_MS : TEXT_TOTAL_BUDGET_MS;
  const hedgeIntervalMs = isMedia ? MEDIA_HEDGE_INTERVAL_MS : TEXT_HEDGE_INTERVAL_MS;
  const maxModels = Math.min(modelsToTry.length, isMedia ? 3 : 4);

  return new Promise((resolve) => {
    const activeControllers = new Set();
    let nextIdx = 0;
    let inFlight = 0;
    let settled = false;
    let hedgeTimer = null;
    let totalTimer = null;
    let lastFailure = {
      status: 503,
      ok: false,
      data: { error: { message: 'All free Gemini models are temporarily busy.' } }
    };

    const cleanupAndResolve = (outcome) => {
      if (settled) return;
      settled = true;
      if (hedgeTimer) clearTimeout(hedgeTimer);
      if (totalTimer) clearTimeout(totalTimer);
      for (const ctrl of activeControllers) {
        try { ctrl.abort(); } catch (_) {}
      }
      activeControllers.clear();
      resolve(outcome);
    };

    const launchNext = () => {
      if (settled || nextIdx >= maxModels) return;
      const model = modelsToTry[nextIdx++];
      inFlight++;

      if (nextIdx < maxModels) {
        if (hedgeTimer) clearTimeout(hedgeTimer);
        hedgeTimer = setTimeout(() => {
          hedgeTimer = null;
          launchNext();
        }, hedgeIntervalMs);
      }

      runSingleModelWithThinkingStepdown(apiKey, model, body, perModelTimeoutMs, activeControllers)
        .then((res) => {
          inFlight--;
          if (settled) return;

          if (res.ok) {
            stickyHealthyModel = res.model;
            modelCooldownUntil.delete(res.model);
            cleanupAndResolve(res);
            return;
          }

          lastFailure = res;
          if (res.fatalAuth) {
            cleanupAndResolve(res);
            return;
          }

          // Fast failover: launch next backup immediately instead of waiting for hedgeTimer
          if (nextIdx < maxModels) {
            launchNext();
          } else if (inFlight === 0) {
            cleanupAndResolve(lastFailure);
          }
        })
        .catch(() => {
          inFlight--;
          if (settled) return;
          if (nextIdx < maxModels) launchNext();
          else if (inFlight === 0) cleanupAndResolve(lastFailure);
        });
    };

    totalTimer = setTimeout(() => {
      cleanupAndResolve(lastFailure);
    }, totalBudgetMs);

    launchNext();
  });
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
    const requestedModel = String(body.model || 'gemini-3.1-flash-lite').trim();
    if (!/^gemini-[a-z0-9.-]+$/i.test(requestedModel)) {
      return res.status(400).json({ error: { message: 'Invalid Gemini model name.' } });
    }

    const modelsToTry = buildOrderedModels(requestedModel, body.models);
    const isMedia = hasInlineMediaParts(body.contents);

    const winner = await executeHedgedModelRace(apiKey, modelsToTry, body, isMedia);

    if (winner.ok) {
      res.setHeader('X-Active-Gemini-Model', winner.model);
      if (winner.data && typeof winner.data === 'object') {
        winner.data._activeModel = winner.model;
      }
      return res.status(200).json(winner.data);
    }

    return res.status(winner.status || 503).json(winner.data);
  } catch (err) {
    return res.status(500).json({ error: { message: err.message || 'Gemini proxy failed.' } });
  }
};

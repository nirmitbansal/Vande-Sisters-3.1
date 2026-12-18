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

const STREAM_FIRST_BYTE_TIMEOUT_MS = 4600;
const STREAM_HEDGE_INTERVAL_MS = 1600;
const STREAM_OPEN_BUDGET_MS = 7200;
const STREAM_TOTAL_BUDGET_MS = 9100;

let stickyHealthyModel = '';
const modelCooldownUntil = new Map();
const modelThinkingSupport = new Map();

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function defaultThinkingModeForModel(modelName) {
  const m = String(modelName || '').toLowerCase();
  return m.startsWith('gemini-4') || m.startsWith('gemini-3.8') ? 'LOW' : 'MINIMAL';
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

function buildUpstreamPayload(body, thinkingMode, stripJsonMime = false) {
  const cfg =
    body.generationConfig && typeof body.generationConfig === 'object'
      ? { ...body.generationConfig }
      : {};
  delete cfg.thinkingConfig;
  if (stripJsonMime && cfg.responseMimeType === 'application/json') {
    delete cfg.responseMimeType;
  }
  if (thinkingMode === 'MINIMAL' || thinkingMode === 'LOW') {
    cfg.thinkingConfig = { thinkingLevel: thinkingMode };
  }

  const upstreamPayload = {
    systemInstruction: body.systemInstruction,
    contents: body.contents,
    generationConfig: cfg
  };
  if (Array.isArray(body.tools) && body.tools.length > 0) upstreamPayload.tools = body.tools;
  if (body.toolConfig && typeof body.toolConfig === 'object') upstreamPayload.toolConfig = body.toolConfig;
  return upstreamPayload;
}

async function runSingleModelJson(apiKey, model, body, perModelTimeoutMs, externalControllers) {
  const pref = modelThinkingSupport.get(model) || defaultThinkingModeForModel(model);
  const fallbacks =
    pref === 'MINIMAL' ? ['MINIMAL', 'LOW', 'NONE'] : pref === 'LOW' ? ['LOW', 'NONE'] : ['NONE'];
  const startedAt = Date.now();
  let lastResult = { status: 504, ok: false, model, data: { error: { message: `${model} timed out` } } };

  for (const tMode of fallbacks) {
    const remainingMs = perModelTimeoutMs - (Date.now() - startedAt);
    if (remainingMs < 450) break;

    const controller = new AbortController();
    externalControllers.add(controller);
    const timer = setTimeout(() => controller.abort(), remainingMs);

    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildUpstreamPayload(body, tMode, false)),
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
      if (resp.status === 401 || resp.status === 403) return { ...lastResult, fatalAuth: true };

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
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      return {
        status: aborted ? 504 : 502,
        ok: false,
        model,
        data: {
          error: {
            message: aborted
              ? `${model} timed out after ${(perModelTimeoutMs / 1000).toFixed(1)}s`
              : err.message || `${model} network error`
          }
        }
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
      data: { error: { message: 'All Gemini models are temporarily busy.' } }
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

      runSingleModelJson(apiKey, model, body, perModelTimeoutMs, activeControllers)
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
          if (res.fatalAuth) return cleanupAndResolve(res);
          if (nextIdx < maxModels) launchNext();
          else if (inFlight === 0) cleanupAndResolve(lastFailure);
        })
        .catch(() => {
          inFlight--;
          if (!settled) {
            if (nextIdx < maxModels) launchNext();
            else if (inFlight === 0) cleanupAndResolve(lastFailure);
          }
        });
    };

    totalTimer = setTimeout(() => cleanupAndResolve(lastFailure), totalBudgetMs);
    launchNext();
  });
}

async function openSingleModelStream(apiKey, model, body, firstByteTimeoutMs, externalControllers) {
  const pref = modelThinkingSupport.get(model) || defaultThinkingModeForModel(model);
  const fallbacks =
    pref === 'MINIMAL' ? ['MINIMAL', 'LOW', 'NONE'] : pref === 'LOW' ? ['LOW', 'NONE'] : ['NONE'];
  const startedAt = Date.now();
  let lastFailure = {
    status: 504,
    ok: false,
    model,
    data: { error: { message: `${model} stream timed out` } }
  };

  for (const tMode of fallbacks) {
    const remainingMs = firstByteTimeoutMs - (Date.now() - startedAt);
    if (remainingMs < 500) break;

    const controller = new AbortController();
    externalControllers.add(controller);
    const timer = setTimeout(() => controller.abort(), remainingMs);

    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify(buildUpstreamPayload(body, tMode, true)),
          signal: controller.signal
        }
      );
      clearTimeout(timer);

      if (resp.ok && resp.body) {
        modelThinkingSupport.set(model, tMode);
        return { ok: true, status: 200, model, resp, controller };
      }

      externalControllers.delete(controller);
      const errData = await resp.json().catch(() => ({}));
      lastFailure = { status: resp.status, ok: false, model, data: errData };
      if (resp.status === 401 || resp.status === 403) return { ...lastFailure, fatalAuth: true };

      const errMsg = (errData && errData.error && errData.error.message) || '';
      if (
        resp.status === 400 &&
        tMode !== 'NONE' &&
        /thinking|level|budget|unknown name|invalid value/i.test(errMsg)
      ) {
        continue;
      }

      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      return lastFailure;
    } catch (err) {
      clearTimeout(timer);
      externalControllers.delete(controller);
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      const aborted = err && err.name === 'AbortError';
      return {
        status: aborted ? 504 : 502,
        ok: false,
        model,
        data: {
          error: {
            message: aborted ? `${model} stream connection timed out` : err.message || 'Stream error'
          }
        }
      };
    }
  }
  return lastFailure;
}

function openHedgedUpstreamStream(apiKey, modelsToTry, body) {
  const maxModels = Math.min(modelsToTry.length, 4);

  return new Promise((resolve) => {
    const activeControllers = new Set();
    let nextIdx = 0;
    let inFlight = 0;
    let settled = false;
    let hedgeTimer = null;
    let openTimer = null;
    let lastFailure = {
      status: 503,
      ok: false,
      data: { error: { message: 'All streaming models are busy.' } }
    };

    const finish = (outcome, winningCtrl = null) => {
      if (settled) {
        if (winningCtrl) {
          try { winningCtrl.abort(); } catch (_) {}
        }
        return;
      }
      settled = true;
      if (hedgeTimer) clearTimeout(hedgeTimer);
      if (openTimer) clearTimeout(openTimer);
      for (const ctrl of activeControllers) {
        if (ctrl !== winningCtrl) {
          try { ctrl.abort(); } catch (_) {}
        }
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
        }, STREAM_HEDGE_INTERVAL_MS);
      }

      openSingleModelStream(apiKey, model, body, STREAM_FIRST_BYTE_TIMEOUT_MS, activeControllers)
        .then((res) => {
          inFlight--;
          if (settled) {
            if (res && res.controller) {
              try { res.controller.abort(); } catch (_) {}
            }
            return;
          }
          if (res.ok) {
            stickyHealthyModel = res.model;
            modelCooldownUntil.delete(res.model);
            finish(res, res.controller);
            return;
          }
          lastFailure = res;
          if (res.fatalAuth) return finish(res, null);
          if (nextIdx < maxModels) launchNext();
          else if (inFlight === 0) finish(lastFailure, null);
        })
        .catch(() => {
          inFlight--;
          if (!settled) {
            if (nextIdx < maxModels) launchNext();
            else if (inFlight === 0) finish(lastFailure, null);
          }
        });
    };

    openTimer = setTimeout(() => finish(lastFailure, null), STREAM_OPEN_BUDGET_MS);
    launchNext();
  });
}

async function pipeUpstreamSseToResponse(winner, req, res, handlerStartedAt) {
  const { resp, controller, model } = winner;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('X-Active-Gemini-Model', model);
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  res.write(`event: meta\ndata: ${JSON.stringify({ activeModel: model })}\n\n`);
  if (typeof res.flush === 'function') res.flush();

  const remainingTotalMs = Math.max(1200, STREAM_TOTAL_BUDGET_MS - (Date.now() - handlerStartedAt));
  const cutoffTimer = setTimeout(() => {
    try { controller.abort(); } catch (_) {}
  }, remainingTotalMs);

  const onClose = () => {
    try { controller.abort(); } catch (_) {}
  };
  req.on('close', onClose);

  try {
    if (typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          if (chunk) {
            res.write(chunk);
            if (typeof res.flush === 'function') res.flush();
          }
        }
      }
      const tail = decoder.decode();
      if (tail) res.write(tail);
    } else {
      for await (const chunk of resp.body) {
        if (chunk) {
          res.write(typeof chunk === 'string' ? chunk : Buffer.from(chunk));
          if (typeof res.flush === 'function') res.flush();
        }
      }
    }
  } catch (_) {
  } finally {
    clearTimeout(cutoffTimer);
    req.removeListener('close', onClose);
    if (!res.writableEnded) {
      res.write('\nevent: done\ndata: [DONE]\n\n');
      res.end();
    }
  }
}

module.exports = async function handler(req, res) {
  const handlerStartedAt = Date.now();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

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
    const wantStream =
      Boolean(body.stream) && !isMedia && (!Array.isArray(body.tools) || body.tools.length === 0);

    if (wantStream) {
      const streamWinner = await openHedgedUpstreamStream(apiKey, modelsToTry, body);
      if (streamWinner.ok) {
        await pipeUpstreamSseToResponse(streamWinner, req, res, handlerStartedAt);
        return;
      }
      return res.status(streamWinner.status || 503).json(streamWinner.data);
    }

    const winner = await executeHedgedModelRace(apiKey, modelsToTry, body, isMedia);
    if (winner.ok) {
      res.setHeader('X-Active-Gemini-Model', winner.model);
      if (winner.data && typeof winner.data === 'object') winner.data._activeModel = winner.model;
      return res.status(200).json(winner.data);
    }
    return res.status(winner.status || 503).json(winner.data);
  } catch (err) {
    if (!res.headersSent) {
      return res.status(500).json({ error: { message: err.message || 'Gemini proxy failed.' } });
    }
    if (!res.writableEnded) res.end();
  }
};

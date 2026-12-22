const attachedTabs = new Set();
const userCanceledTabs = new Set();
const inFlightBookingKeys = new Set();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

chrome.debugger.onDetach.addListener((source, reason) => {
  if (source && typeof source.tabId === 'number') {
    attachedTabs.delete(source.tabId);
    if (reason === 'canceled_by_user') {
      userCanceledTabs.add(source.tabId);
    }
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  attachedTabs.delete(tabId);
  userCanceledTabs.delete(tabId);
});

async function attachTab(tabId) {
  if (typeof tabId !== 'number' || userCanceledTabs.has(tabId)) return false;
  if (attachedTabs.has(tabId)) return true;

  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    attachedTabs.add(tabId);
    return true;
  } catch (err) {
    const msg = String(err && err.message ? err.message : err).toLowerCase();
    if (msg.includes('already attached')) {
      attachedTabs.add(tabId);
      return true;
    }
    return false;
  }
}

async function detachTab(tabId) {
  if (typeof tabId !== 'number') return;
  attachedTabs.delete(tabId);
  try {
    await chrome.debugger.detach({ tabId });
  } catch (_) {}
}

async function detachAllTabs() {
  const ids = new Set(attachedTabs);
  try {
    const targets = await chrome.debugger.getTargets();
    for (const t of targets) {
      if (t.attached && typeof t.tabId === 'number') {
        ids.add(t.tabId);
      }
    }
  } catch (_) {}

  for (const id of ids) {
    await detachTab(id);
  }
}

async function sendCdp(tabId, method, params) {
  const attached = await attachTab(tabId);
  if (!attached) return false;

  try {
    await chrome.debugger.sendCommand({ tabId }, method, params);
    return true;
  } catch (_) {
    attachedTabs.delete(tabId);
    if (userCanceledTabs.has(tabId)) return false;
    const reattached = await attachTab(tabId);
    if (!reattached) return false;
    try {
      await chrome.debugger.sendCommand({ tabId }, method, params);
      return true;
    } catch (_) {
      attachedTabs.delete(tabId);
      return false;
    }
  }
}

async function handleCdpClick(tabId, msg) {
  const x = Math.round(msg.x);
  const y = Math.round(msg.y);
  const holdMs = Math.max(0, Math.round(msg.holdMs || 0));

  if (!msg.skipApproachMove && typeof msg.prevX === 'number' && typeof msg.prevY === 'number') {
    const dist = Math.hypot(x - msg.prevX, y - msg.prevY);
    if (dist >= 10) {
      const t = 0.56 + Math.random() * 0.18;
      const midX = Math.max(1, Math.round(msg.prevX + (x - msg.prevX) * t + randInt(-4, 4)));
      const midY = Math.max(1, Math.round(msg.prevY + (y - msg.prevY) * t + randInt(-3, 3)));
      await sendCdp(tabId, 'Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: midX,
        y: midY,
        button: 'none',
        buttons: 0
      });
      await sleep(randInt(4, 9));
    }
  }

  // Always await mouseMoved -> mousePressed -> mouseReleased sequentially so Angular (click) bindings never drop!
  const moved = await sendCdp(tabId, 'Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x,
    y,
    button: 'none',
    buttons: 0
  });
  if (!moved) return false;

  const pressed = await sendCdp(tabId, 'Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    buttons: 1,
    clickCount: 1
  });
  if (!pressed) return false;

  if (holdMs > 0) await sleep(holdMs);

  const released = await sendCdp(tabId, 'Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    buttons: 0,
    clickCount: 1
  });
  return released;
}

async function handleCdpKey(tabId, msg) {
  const key = msg.key || '';
  const code = msg.code || '';
  const keyCode = msg.keyCode || 0;
  const fast = Boolean(msg.fast);

  if (key === 'Enter') {
    const down = await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Enter',
      code: 'Enter',
      text: '\r',
      unmodifiedText: '\r',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13
    });
    if (!down) return false;
    if (!fast) await sleep(randInt(12, 24));
    return sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13
    });
  }

  const down = await sendCdp(tabId, 'Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode
  });
  if (!down) return false;
  if (!fast) await sleep(randInt(12, 22));
  return sendCdp(tabId, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode
  });
}

async function handleCdpInsertText(tabId, text) {
  const str = String(text || '');
  if (!str) return true;
  return sendCdp(tabId, 'Input.insertText', { text: str });
}

function getKeyMetaForChar(ch) {
  if (/^[a-zA-Z]$/.test(ch)) {
    const upper = ch.toUpperCase();
    return { vk: upper.charCodeAt(0), code: `Key${upper}` };
  }
  if (/^[0-9]$/.test(ch)) {
    return { vk: ch.charCodeAt(0), code: `Digit${ch}` };
  }
  if (ch === ' ') {
    return { vk: 32, code: 'Space' };
  }
  return { vk: 0, code: '' };
}

async function handleCdpTypeText(tabId, text, fast = true) {
  const str = String(text || '');
  if (!str) return true;

  // Ultra-fast atomic burst mode (~5ms total, zero sleeps!):
  // 1) Insert first N-1 characters in a single native Input.insertText command
  // 2) Dispatch native keyDown + keyUp on the final character so PrimeNG <p-autocomplete> fires ONE clean query
  if (fast && str.length > 1) {
    const prefix = str.slice(0, -1);
    const lastCh = str.slice(-1);
    const inserted = await sendCdp(tabId, 'Input.insertText', { text: prefix });
    if (!inserted) return false;

    const { vk, code } = getKeyMetaForChar(lastCh);
    const down = await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: lastCh,
      code,
      text: lastCh,
      unmodifiedText: lastCh,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    if (!down) return false;

    await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: lastCh,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    return true;
  }

  for (const ch of str) {
    const { vk, code } = getKeyMetaForChar(ch);
    const down = await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: ch,
      code,
      text: ch,
      unmodifiedText: ch,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    if (!down) return false;

    if (!fast) await sleep(randInt(12, 24));
    await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: ch,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    if (!fast) await sleep(randInt(16, 34));
  }
  return true;
}

async function handleBookingConfirmedAlert(ticket) {
  if (!ticket || typeof ticket !== 'object') return { ok: false };

  const dedupeKey =
    ticket.dedupeKey ||
    ticket.pnr ||
    `${ticket.trainNumber || ''}|${ticket.travelDate || ''}|${ticket.fromStation || ''}|${ticket.toStation || ''}`;

  if (inFlightBookingKeys.has(dedupeKey)) return { ok: true, deduped: true };
  inFlightBookingKeys.add(dedupeKey);

  try {
    const store = await chrome.storage.local.get(['notifyConfig', 'sentBookingKeys', 'dashboardUrl']);
    const sentList = Array.isArray(store.sentBookingKeys) ? store.sentBookingKeys : [];
    if (sentList.includes(dedupeKey)) {
      return { ok: true, deduped: true };
    }

    const cfg = store.notifyConfig || {};
    let apiOrigin = cfg.apiOrigin || '';
    if (!apiOrigin && store.dashboardUrl) {
      try {
        apiOrigin = new URL(store.dashboardUrl).origin;
      } catch (_) {}
    }

    if (apiOrigin && cfg.familyPasscode && !apiOrigin.includes('localhost') && !apiOrigin.includes('127.0.0.1')) {
      try {
        const resp = await fetch(`${apiOrigin}/api/notify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-family-passcode': cfg.familyPasscode
          },
          body: JSON.stringify({
            kind: 'booking_success',
            ...ticket,
            dedupeKey
          })
        });

        if (resp.ok) {
          sentList.push(dedupeKey);
          await chrome.storage.local.set({
            pendingBookingAlert: null,
            sentBookingKeys: sentList.slice(-40)
          });
          return { ok: true, sentDirect: true };
        }
      } catch (_) {}
    }

    // Queue fallback so the web portal sends it automatically when open
    await chrome.storage.local.set({
      pendingBookingAlert: { ...ticket, dedupeKey }
    });
    return { ok: true, queuedForWebTab: true };
  } finally {
    inFlightBookingKeys.delete(dedupeKey);
  }
}

// --- System 2 Cognitive Escalation: Multimodal Vision + DOM Self-Healing ---
const SYSTEM2_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite'
];
const activeSystem2Controllers = new Map();

function abortSystem2ForTab(tabId) {
  if (typeof tabId !== 'number') return;
  const ctrl = activeSystem2Controllers.get(tabId);
  if (ctrl) {
    try {
      ctrl.abort();
    } catch (_) {}
    activeSystem2Controllers.delete(tabId);
  }
}

function sendCdpWithResult(tabId, method, params, timeoutMs = 950) {
  return new Promise(async (resolve) => {
    const attached = await attachTab(tabId);
    if (!attached) return resolve(null);
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    try {
      const res = await chrome.debugger.sendCommand({ tabId }, method, params);
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(res || null);
      }
    } catch (_) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

async function captureTabScreenshotBase64(tabId, windowId, allowDebuggerCapture = true) {
  // 1. Prefer CDP Page.captureScreenshot when debugger is already attached
  if (allowDebuggerCapture && typeof tabId === 'number' && attachedTabs.has(tabId)) {
    const cdpShot = await sendCdpWithResult(
      tabId,
      'Page.captureScreenshot',
      { format: 'jpeg', quality: 46 },
      850
    );
    if (cdpShot && typeof cdpShot.data === 'string' && cdpShot.data.length > 200) {
      return cdpShot.data;
    }
  }

  // 2. Fallback to chrome.tabs.captureVisibleTab (works on pg.irctcpayments.com where debugger is detached)
  if (typeof windowId === 'number') {
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 46 });
      if (typeof dataUrl === 'string') {
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx !== -1 && dataUrl.length - commaIdx > 200) {
          return dataUrl.slice(commaIdx + 1);
        }
      }
    } catch (_) {}
  }
  return '';
}

function extractFirstJsonObject(rawText) {
  const s = String(rawText || '').trim();
  if (!s) return null;
  try {
    const direct = JSON.parse(s);
    if (direct && typeof direct === 'object') return direct;
  } catch (_) {}

  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      const sub = JSON.parse(s.slice(start, end + 1));
      if (sub && typeof sub === 'object') return sub;
    } catch (_) {}
  }
  return null;
}

function extractCandidateTextFromGemini(data) {
  const parts =
    (data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts) ||
    [];
  const clean = parts.filter((p) => p && !p.thought && typeof p.text === 'string');
  return (clean.length > 0 ? clean : parts).map((p) => (p && p.text) || '').join('\n');
}

async function handleSystem2VisionHeal(tabId, windowId, payload) {
  if (!payload || !Array.isArray(payload.candidates) || payload.candidates.length === 0) {
    return { ok: false, error: 'No interactive candidates available.' };
  }

  const store = await chrome.storage.local.get(['notifyConfig', 'dashboardUrl', 'armed']);
  if (!store.armed) {
    return { ok: false, error: 'Agent disarmed.' };
  }

  const cfg = store.notifyConfig || {};
  let apiOrigin = cfg.apiOrigin || '';
  if (!apiOrigin && store.dashboardUrl) {
    try {
      apiOrigin = new URL(store.dashboardUrl).origin;
    } catch (_) {}
  }

  const isHostedOrigin =
    Boolean(apiOrigin) &&
    !apiOrigin.includes('localhost') &&
    !apiOrigin.includes('127.0.0.1') &&
    apiOrigin.startsWith('http');
  const hasHostedAuth = isHostedOrigin && Boolean(cfg.familyPasscode);
  const localGeminiKey = String(cfg.localGeminiKey || '').trim();

  if (!hasHostedAuth && !localGeminiKey) {
    return {
      ok: false,
      error: 'No AI auth synced yet — unlock the web dashboard once to enable Vision Self-Healing.'
    };
  }

  abortSystem2ForTab(tabId);
  const controller = new AbortController();
  if (typeof tabId === 'number') {
    activeSystem2Controllers.set(tabId, controller);
  }
  const timer = setTimeout(() => controller.abort(), 5800);

  try {
    const allowCdpShot = !/(?:irctcpayments\.com|payu\.in|payubiz\.in|phonepe\.com|paytm(?:payments)?\.(?:com|in))/i.test(
      String(payload.url || '')
    );
    const screenshotB64 = await captureTabScreenshotBase64(tabId, windowId, allowCdpShot);
    if (controller.signal.aborted) {
      return { ok: false, abortedByUser: true, error: 'Aborted by manual user click.' };
    }

    const systemPrompt = `You are Vande Sisters 3.3 System-2 Vision Self-Healing Engine for Indian Railways (IRCTC) checkout.
System-1 fast DOM reflexes hit an unexpected UI change, renamed button/card, or unfamiliar modal.
Inspect the live screenshot (if attached), page excerpt, booking plan, and numbered interactive candidates (#id).

STRICT SAFETY LAWS:
1. NEVER select Back, Cancel, Logout, Sign Out, Reset, Clear, Home, or Modify Search.
2. NEVER click Yes/OK/Proceed on any prompt saying seats/berths are unavailable or asking to book Waiting List (confirmBerthsOnly is mandatory).
3. If a visible Captcha, OTP, Password, MPIN, or Card CVV input is waiting for human typing, return {"action":"WAIT_HUMAN","targetId":-1,"confidence":0.95,"reason":"Human input required"}.
4. If a loading spinner or "Please wait" overlay is actively processing, return {"action":"WAIT_LOADING","targetId":-1,"confidence":0.9,"reason":"Page still loading"}.
5. Otherwise, pick the single best candidate #id that advances the user's current stage goal (e.g., dismissing a benign advisory popup, selecting the matching payment tab/gateway card, revealing a UPI QR code, or clicking the primary Continue / Pay & Book action).

Return ONLY valid JSON:
{"action":"CLICK"|"WAIT_HUMAN"|"WAIT_LOADING","targetId":0,"confidence":0.0,"reason":"brief 3-8 word explanation"}`;

    const userParts = [];
    if (screenshotB64) {
      userParts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: screenshotB64
        }
      });
    }
    userParts.push({
      text: JSON.stringify({
        stage: payload.stage || '',
        url: payload.url || '',
        stuckReason: payload.stuckReason || '',
        stageGoal: payload.goal || '',
        plan: payload.planSummary || {},
        dialogText: payload.dialogText || '',
        pageExcerpt: payload.pageExcerpt || '',
        candidates: payload.candidates.slice(0, 32)
      })
    });

    let rawAnswer = '';
    let usedModel = SYSTEM2_MODELS[0];

    if (hasHostedAuth) {
      const resp = await fetch(`${apiOrigin}/api/gemini`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-family-passcode': cfg.familyPasscode
        },
        body: JSON.stringify({
          model: SYSTEM2_MODELS[0],
          models: SYSTEM2_MODELS,
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: userParts }],
          generationConfig: {
            temperature: 0.05,
            maxOutputTokens: 220,
            responseMimeType: 'application/json'
          }
        }),
        signal: controller.signal
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: (data && data.error && data.error.message) || `HTTP ${resp.status}` };
      }
      usedModel = data._activeModel || resp.headers.get('X-Active-Gemini-Model') || usedModel;
      rawAnswer = extractCandidateTextFromGemini(data);
    } else {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          SYSTEM2_MODELS[0]
        )}:generateContent?key=${encodeURIComponent(localGeminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: userParts }],
            generationConfig: {
              temperature: 0.05,
              maxOutputTokens: 220,
              responseMimeType: 'application/json'
            }
          }),
          signal: controller.signal
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: (data && data.error && data.error.message) || `HTTP ${resp.status}` };
      }
      rawAnswer = extractCandidateTextFromGemini(data);
    }

    if (controller.signal.aborted) {
      return { ok: false, abortedByUser: true, error: 'Aborted by manual user click.' };
    }

    const decision = extractFirstJsonObject(rawAnswer);
    if (!decision || typeof decision.action !== 'string') {
      return { ok: false, error: 'Unparseable System-2 JSON.' };
    }

    return {
      ok: true,
      usedVision: Boolean(screenshotB64),
      model: usedModel,
      decision: {
        action: String(decision.action || '').toUpperCase(),
        targetId: Number.isInteger(Number(decision.targetId)) ? Number(decision.targetId) : -1,
        confidence: Number(decision.confidence) || 0,
        reason: String(decision.reason || '').trim().slice(0, 90)
      }
    };
  } catch (err) {
    const aborted = Boolean(controller.signal.aborted || (err && err.name === 'AbortError'));
    return {
      ok: false,
      abortedByUser: aborted,
      error: aborted ? 'Aborted' : (err && err.message) || 'System-2 timeout'
    };
  } finally {
    clearTimeout(timer);
    if (typeof tabId === 'number' && activeSystem2Controllers.get(tabId) === controller) {
      activeSystem2Controllers.delete(tabId);
    }
  }
}

// --- Zero-DOM Toolbar Badge & Background Payment Gateway Pre-Warming (v3.3.9) ---
const PAYMENT_GATEWAY_PREWARM_ORIGINS = [
  'https://secure.paytmpayments.com',
  'https://securegw.paytm.in',
  'https://mercury-t2.phonepe.com',
  'https://api.payu.in',
  'https://pg.irctcpayments.com'
];
let lastGatewayPrewarmAt = 0;
let lastGatewayPrewarmTag = '';

function prewarmPaymentGatewaysInWorker(stageTag = '') {
  const now = Date.now();
  if (stageTag && stageTag === lastGatewayPrewarmTag && now - lastGatewayPrewarmAt < 12000) {
    return;
  }
  if (now - lastGatewayPrewarmAt < 3500) return;
  lastGatewayPrewarmAt = now;
  lastGatewayPrewarmTag = stageTag || 'auto';

  for (const origin of PAYMENT_GATEWAY_PREWARM_ORIGINS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      try { ctrl.abort(); } catch (_) {}
    }, 2400);
    fetch(origin, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      credentials: 'omit',
      signal: ctrl.signal
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  }
}

function mapStatusToToolbarCode(rawText) {
  const t = String(rawText || '').trim().toLowerCase();
  if (!t) return '';
  if (t.includes('stopped') || t === 'off') return 'OFF';
  if (t.includes('booked') || t.includes('completed') || t.includes('pnr')) return 'DONE';
  if (t.includes('captcha') || t.includes('otp') || t.includes('password')) return 'OTP';
  if (t.includes('manual') || t.includes('action needed') || t.includes('check details') || t.includes('open popup')) return 'ACT';
  if (t.includes('outside arp') || t.includes('unavailable') || t.includes('regret') || t.includes('not on train')) return 'ERR';
  if (t.includes('ai vision') || t.includes('ai healed')) return 'AI';
  if (t.includes('opening hit') || t.includes('hit at')) return 'HIT';
  if (t.includes('warmup') || t.includes('pre-open')) return 'WARM';
  if (t.includes('scan qr') || t.includes('showing qr') || t.includes('paytm') || t.includes('phonepe') || t.includes('payu') || t.includes('ipay')) return 'QR';
  if (t.includes('e-wallet') || t.includes('add & pay') || t.includes('payment') || t.includes('pay & book')) return 'PAY';
  if (t.includes('review')) return 'REV';
  if (t.includes('passenger') || t.includes('master list')) return 'PSGN';
  if (t.includes('book now') || t.includes('selected ')) return 'BOOK';
  if (t.includes('high load') || t.includes('holding') || t.includes('retrying') || t.includes('waiting')) return 'WAIT';
  if (t.includes('finding train') || t.includes('checking ') || t.includes('backup ')) return 'TRN';
  if (t.includes('search') || t.includes('scouting') || t.includes('updating')) return 'SRCH';
  if (t.includes('armed')) return 'ARM';
  return 'RUN';
}

function setToolbarBadgeForTab(tabId, shortText, fullText, color) {
  if (!chrome.action) return;
  const code = String(shortText || mapStatusToToolbarCode(fullText) || '').slice(0, 4);
  const bg = String(color || '#137333');
  const title = fullText ? `Vande Sisters: ${fullText}` : 'Vande Sisters 3.1';
  const target = typeof tabId === 'number' ? { tabId } : {};

  try {
    chrome.action.setBadgeText({ ...target, text: code }).catch(() => {});
  } catch (_) {}
  try {
    chrome.action.setBadgeBackgroundColor({ ...target, color: bg }).catch(() => {});
  } catch (_) {}
  try {
    if (typeof chrome.action.setBadgeTextColor === 'function') {
      chrome.action.setBadgeTextColor({ ...target, color: '#FFFFFF' }).catch(() => {});
    }
  } catch (_) {}
  try {
    chrome.action.setTitle({ ...target, title }).catch(() => {});
  } catch (_) {}
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender && sender.tab ? sender.tab.id : null;
  const windowId = sender && sender.tab ? sender.tab.windowId : null;
  if (!msg || !msg.type) return false;

  if (msg.type === 'SET_TOOLBAR_BADGE') {
    setToolbarBadgeForTab(tabId, msg.shortText, msg.text, msg.color);
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'PREWARM_GATEWAYS') {
    prewarmPaymentGatewaysInWorker(msg.stageTag || '');
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'SYSTEM2_ABORT') {
    abortSystem2ForTab(tabId);
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'SYSTEM2_VISION_HEAL') {
    handleSystem2VisionHeal(tabId, windowId, msg.payload).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'CDP_ATTACH') {
    attachTab(tabId).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_DETACH') {
    detachTab(tabId).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'CDP_CLICK') {
    handleCdpClick(tabId, msg).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_KEY') {
    handleCdpKey(tabId, msg).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_INSERT_TEXT') {
    handleCdpInsertText(tabId, msg.text).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_TYPE_TEXT') {
    handleCdpTypeText(tabId, msg.text, msg.fast !== false).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'BOOKING_CONFIRMED') {
    handleBookingConfirmedAlert(msg.ticket).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'OPEN_OR_FOCUS_IRCTC') {
    openOrFocusIrctcTab(windowId).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'PROBE_IRCTC_SEATS') {
    handleProbeIrctcSeats(msg, windowId).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'SCOUT_IRCTC_TRAINS') {
    handleScoutIrctcTrains(msg, windowId).then((res) => sendResponse(res));
    return true;
  }

  return false;
});

const IRCTC_SEARCH_URL = 'https://www.irctc.co.in/nget/train-search';
let pendingProbeTabPromise = null;

async function reinjectBridgeIntoOpenDashboards() {
  if (!chrome.scripting) return;
  try {
    const dashTabs = await chrome.tabs.query({
      url: [
        'http://localhost/*',
        'http://127.0.0.1/*',
        'https://vande-sisters-31-webapp.vercel.app/*'
      ]
    });
    for (const t of dashTabs) {
      if (t && typeof t.id === 'number') {
        chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['bridge.js'] }).catch(() => {});
      }
    }
  } catch (_) {}
}

chrome.runtime.onInstalled.addListener(() => {
  reinjectBridgeIntoOpenDashboards();
});
reinjectBridgeIntoOpenDashboards();

function isCheckoutInProgressIrctcUrl(u) {
  const s = String(u || '');
  return s.includes('/psgninput') || s.includes('/reviewBooking') || s.includes('/bkgPaymentOptions');
}

function waitForTabComplete(tabId, timeoutMs = 18000) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;

    const finish = (tabObj) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try {
        chrome.tabs.onUpdated.removeListener(onUpdated);
      } catch (_) {}
      resolve(tabObj || null);
    };

    const onUpdated = (updatedId, changeInfo, tab) => {
      if (updatedId !== tabId) return;
      if (changeInfo.status === 'complete' || (tab && tab.status === 'complete')) {
        finish(tab);
      }
    };

    chrome.tabs.onUpdated.addListener(onUpdated);
    timer = setTimeout(async () => {
      try {
        const cur = await chrome.tabs.get(tabId);
        finish(cur);
      } catch (_) {
        finish(null);
      }
    }, timeoutMs);

    chrome.tabs
      .get(tabId)
      .then((cur) => {
        if (cur && cur.status === 'complete') finish(cur);
      })
      .catch(() => {});
  });
}

async function openOrFocusIrctcTab(preferredWindowId = null) {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: ['https://*.irctc.co.in/*'] });
  } catch (_) {}

  if (Array.isArray(tabs) && tabs.length > 0) {
    tabs.sort((a, b) => {
      const aSameWin = typeof preferredWindowId === 'number' && a.windowId === preferredWindowId ? 0 : 1;
      const bSameWin = typeof preferredWindowId === 'number' && b.windowId === preferredWindowId ? 0 : 1;
      if (aSameWin !== bSameWin) return aSameWin - bSameWin;
      const score = (t) => {
        const u = String(t.url || '');
        if (u.includes('/train-list')) return 0;
        if (u.includes('/train-search')) return 1;
        if (u.includes('/nget/')) return 2;
        return 3;
      };
      const sa = score(a);
      const sb = score(b);
      if (sa !== sb) return sa - sb;
      return (b.lastAccessed || 0) - (a.lastAccessed || 0);
    });

    const target = tabs[0];
    try {
      if (typeof target.windowId === 'number') {
        await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
      }
      const curUrl = String(target.url || '');
      const needsNavToSearch = !curUrl.includes('/nget/') || /\/(?:ers|failed|summary|error)/i.test(curUrl);
      await chrome.tabs.update(
        target.id,
        needsNavToSearch ? { active: true, url: IRCTC_SEARCH_URL } : { active: true }
      );
      return { ok: true, tabId: target.id, reused: true };
    } catch (_) {}
  }

  try {
    const createOpts =
      typeof preferredWindowId === 'number'
        ? { url: IRCTC_SEARCH_URL, active: true, windowId: preferredWindowId }
        : { url: IRCTC_SEARCH_URL, active: true };
    const created = await chrome.tabs
      .create(createOpts)
      .catch(() => chrome.tabs.create({ url: IRCTC_SEARCH_URL, active: true }));
    if (created && typeof created.windowId === 'number') {
      await chrome.windows.update(created.windowId, { focused: true }).catch(() => {});
    }
    return { ok: true, tabId: created ? created.id : null, reused: false };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'Could not open IRCTC tab.' };
  }
}

async function getOrCreateParkedIrctcProbeTab(preferredWindowId = null) {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({
      url: [
        'https://*.irctc.co.in/nget/booking/train-list*',
        'https://*.irctc.co.in/nget/train-search*',
        'https://*.irctc.co.in/nget/*'
      ]
    });
  } catch (_) {}

  const usable = (Array.isArray(tabs) ? tabs : []).filter((t) => !isCheckoutInProgressIrctcUrl(t.url));
  if (usable.length > 0) {
    usable.sort((a, b) => {
      const aSameWin = typeof preferredWindowId === 'number' && a.windowId === preferredWindowId ? 0 : 1;
      const bSameWin = typeof preferredWindowId === 'number' && b.windowId === preferredWindowId ? 0 : 1;
      if (aSameWin !== bSameWin) return aSameWin - bSameWin;
      const aList = String(a.url || '').includes('/train-list') ? 0 : 1;
      const bList = String(b.url || '').includes('/train-list') ? 0 : 1;
      if (aList !== bList) return aList - bList;
      return (b.lastAccessed || 0) - (a.lastAccessed || 0);
    });
    const chosen = usable[0];
    if (chosen.discarded) {
      try {
        await chrome.tabs.reload(chosen.id);
        await waitForTabComplete(chosen.id, 16000);
      } catch (_) {}
    }
    return { tab: chosen, createdNew: false };
  }

  if (pendingProbeTabPromise) {
    return pendingProbeTabPromise;
  }

  pendingProbeTabPromise = (async () => {
    try {
      const createOpts =
        typeof preferredWindowId === 'number'
          ? { url: IRCTC_SEARCH_URL, active: false, windowId: preferredWindowId }
          : { url: IRCTC_SEARCH_URL, active: false };
      const created = await chrome.tabs
        .create(createOpts)
        .catch(() => chrome.tabs.create({ url: IRCTC_SEARCH_URL, active: false }));
      if (!created || typeof created.id !== 'number') {
        return { tab: null, createdNew: false };
      }
      const readyTab = (await waitForTabComplete(created.id, 18000)) || created;
      return { tab: readyTab, createdNew: true };
    } catch (_) {
      return { tab: null, createdNew: false };
    } finally {
      pendingProbeTabPromise = null;
    }
  })();

  return pendingProbeTabPromise;
}

function dispatchProbeToIrctcTab(tabId, payload, timeoutMs = 34000) {
  return new Promise((resolve) => {
    let done = false;
    let triedScriptInject = false;
    const startedAt = Date.now();

    // Keep MV3 service worker awake throughout multi-second background IRCTC probes
    const swKeepAlive = setInterval(() => {
      try {
        chrome.storage.local.get(['armed'], () => {
          void chrome.runtime.lastError;
        });
      } catch (_) {}
    }, 8000);

    const finish = (resObj) => {
      if (done) return;
      done = true;
      clearInterval(swKeepAlive);
      clearTimeout(timer);
      resolve(resObj);
    };

    const timer = setTimeout(() => {
      detachTab(tabId);
      finish({
        ok: false,
        skippedReason: 'TIMEOUT',
        error: 'IRCTC took too long to respond (IRCTC may be under heavy load).'
      });
    }, timeoutMs);

    const attemptSend = () => {
      if (done) return;
      try {
        chrome.tabs.sendMessage(tabId, payload, async (resp) => {
          if (done) return;
          if (chrome.runtime.lastError) {
            const errMsg = String(chrome.runtime.lastError.message || '');
            const isReceiverBooting =
              /receiving end does not exist|could not establish connection|message port closed/i.test(errMsg);
            if (isReceiverBooting && !triedScriptInject && chrome.scripting && Date.now() - startedAt > 1600) {
              triedScriptInject = true;
              try {
                await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
              } catch (_) {}
              setTimeout(attemptSend, 300);
              return;
            }
            if (isReceiverBooting && Date.now() - startedAt < 8500) {
              setTimeout(attemptSend, 350);
              return;
            }
            finish({ ok: false, skippedReason: 'UNREACHABLE', error: errMsg || 'IRCTC tab unreachable.' });
            return;
          }
          finish(resp || { ok: false, error: 'Empty response from IRCTC tab.' });
        });
      } catch (e) {
        finish({ ok: false, error: (e && e.message) || 'Failed to message IRCTC tab.' });
      }
    };

    attemptSend();
  });
}

async function handleProbeIrctcSeats(msg, preferredWindowId = null) {
  const store = await chrome.storage.local.get(['armed', 'warmupActive']);
  if (store && (store.armed || store.warmupActive)) {
    return {
      ok: false,
      skippedReason: 'ARMED',
      error: 'Agent is currently ARMED or warming up — click Stop first before probing live IRCTC seats.'
    };
  }

  const { tab: targetTab } = await getOrCreateParkedIrctcProbeTab(preferredWindowId);
  if (!targetTab || typeof targetTab.id !== 'number') {
    return {
      ok: false,
      skippedReason: 'NO_TAB',
      error: 'Could not open background IRCTC tab for live seat check.'
    };
  }

  const probeMsg = {
    type: 'VANDE_CHECK_SEATS',
    trainNumber: String(msg.trainNumber || '').trim(),
    fromStation: String(msg.fromStation || '').trim().toUpperCase(),
    toStation: String(msg.toStation || '').trim().toUpperCase(),
    travelDate: String(msg.travelDate || '').trim(),
    quota: String(msg.quota || 'GENERAL').trim().toUpperCase(),
    classesToProbe: Array.isArray(msg.classesToProbe) ? msg.classesToProbe : ['3A', '3E', '2A', 'SL']
  };

  return dispatchProbeToIrctcTab(targetTab.id, probeMsg, 34000);
}

async function handleScoutIrctcTrains(msg, preferredWindowId = null) {
  const store = await chrome.storage.local.get(['armed', 'warmupActive']);
  if (store && (store.armed || store.warmupActive)) {
    return {
      ok: false,
      skippedReason: 'ARMED',
      error: 'Agent is currently ARMED or warming up — click Stop first before scouting trains.'
    };
  }

  const { tab: targetTab } = await getOrCreateParkedIrctcProbeTab(preferredWindowId);
  if (!targetTab || typeof targetTab.id !== 'number') {
    return {
      ok: false,
      skippedReason: 'NO_TAB',
      error: 'Could not open background IRCTC tab to scout trains.'
    };
  }

  const scoutMsg = {
    type: 'VANDE_SCOUT_TRAINS',
    fromStation: String(msg.fromStation || '').trim().toUpperCase(),
    toStation: String(msg.toStation || '').trim().toUpperCase(),
    travelDate: String(msg.travelDate || '').trim(),
    quota: String(msg.quota || 'GENERAL').trim().toUpperCase()
  };

  return dispatchProbeToIrctcTab(targetTab.id, scoutMsg, 32000);
}

chrome.storage.onChanged.addListener((changes) => {
  if (changes.armed) {
    if (changes.armed.newValue) {
      userCanceledTabs.clear();
      lastGatewayPrewarmTag = '';
      setToolbarBadgeForTab(null, 'ARM', 'ARMED - Ready', '#137333');
      chrome.storage.local.set({ paymentStarted: false, agentAlert: null });
      return;
    }
    chrome.storage.local.get(['warmupActive'], (d) => {
      if (d && d.warmupActive) {
        setToolbarBadgeForTab(null, 'WARM', 'Warming Up & Auto-Login', '#1a73e8');
      } else {
        detachAllTabs();
        setToolbarBadgeForTab(null, 'OFF', 'STOPPED', '#5f6368');
      }
    });
    return;
  }

  if (changes.warmupActive) {
    if (changes.warmupActive.newValue) {
      userCanceledTabs.clear();
      setToolbarBadgeForTab(null, 'WARM', 'Warming Up & Auto-Login', '#1a73e8');
    } else {
      chrome.storage.local.get(['armed'], (d) => {
        if (!d || !d.armed) {
          detachAllTabs();
          setToolbarBadgeForTab(null, 'OFF', 'STOPPED', '#5f6368');
        }
      });
    }
  }
});

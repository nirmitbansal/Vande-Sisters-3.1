(function initVandeSistersContentScript() {
if (window.__vandeSistersContentActive) return;
window.__vandeSistersContentActive = true;

const DEBUG = false;

function focusElementForBackgroundDom(el) {
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
  } catch (_) {
    try { el.focus(); } catch (__) {}
  }
  // Unfocused background tabs (active: false) do not fire DOM focus events natively; PrimeNG requires (focus) to set this.focused = true!
  if (document.hidden || !document.hasFocus()) {
    try {
      el.dispatchEvent(new FocusEvent('focusin', { bubbles: true, cancelable: false, view: window }));
      el.dispatchEvent(new FocusEvent('focus', { bubbles: false, cancelable: false, view: window }));
    } catch (_) {
      el.dispatchEvent(new Event('focus', { bubbles: false }));
    }
  }
}

function blurElementForBackgroundDom(el) {
  if (!el) return;
  try { el.blur(); } catch (_) {}
  if (document.hidden || !document.hasFocus()) {
    try {
      el.dispatchEvent(new FocusEvent('blur', { bubbles: false, cancelable: false, view: window }));
      el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, cancelable: false, view: window }));
    } catch (_) {
      el.dispatchEvent(new Event('blur', { bubbles: false }));
    }
  }
}

let state = {
  armed: false,
  warmupActive: false,
  plan: null,
  paymentStarted: false,
  needsReSearch: false,
  irctcCredentials: null
};
let lastLoginModalOpenAttemptAt = 0;
let loginCaptchaFocusedForAttempt = false;
let loginCaptchaSawUserTyping = false;
let isBusy = false;
let watchActive = false;
function getStageKeyFromUrl(u) {
  const s = String(u || '');
  if (s.includes('irctcpayments.com')) return 'irctcpayments';
  if (s.includes('payu.in') || s.includes('payubiz.in')) return 'payu-pg';
  if (s.includes('phonepe.com') || s.includes('phonepe.in')) return 'phonepe-pg';
  if (s.includes('paytmpayments.com') || s.includes('paytm.com') || s.includes('paytm.in')) return 'paytm-pg';
  if (s.includes('/train-search')) return 'train-search';
  if (s.includes('/train-list')) return 'train-list';
  if (s.includes('/psgninput')) return 'psgninput';
  if (s.includes('/reviewBooking')) return 'reviewBooking';
  if (s.includes('/bkgPaymentOptions')) return 'bkgPaymentOptions';
  return s.split('?')[0].split('#')[0] || s;
}

let lastStageKey = getStageKeyFromUrl(window.location.href);
let normalTrainListUnavailRetries = 0;
let pollTimer = null;
let domKickTimer = null;
let domObserver = null;
let cdpPrewarmed = false;
let activeLoaderEl = null;
let loaderWasVisible = false;
let lastGatewayPrewarmStage = '';
let lastBadgeKey = '';
let lastPausedDialogKey = '';

// Zero-DOM Stealth Mode (v3.3.9): status badges render on the Chrome toolbar icon, never inside IRCTC DOM

let lastCursorX = Math.round((window.innerWidth || 1280) * (0.35 + Math.random() * 0.3));
let lastCursorY = Math.round((window.innerHeight || 720) * (0.35 + Math.random() * 0.3));

let searchSubmittedAt = 0;
let searchSubmitRetries = 0;
let lastAutoReSearchCheckAt = 0;
let lastClassClickTime = 0;
let lastDateBoxClickTime = 0;
let trainBookedAt = 0;
let needsClassRefresh = false;
let triedBackupClass = false;
let ewalletFallbackToCreditCard = false;
let lastContinueClickTime = 0;
let continueRetries = 0;
let lastReviewClickTime = 0;
let reviewRetries = 0;
let lastPayBookClickTime = 0;
let payBookRetries = 0;
let postPaymentSeenAt = 0;
let inFlightHoldUntil = 0;
let stageSubmitSawActivity = false;
let sawRetryableSubmitError = false;
let lastDisarmBadge = null;

let psgnPageEnteredAt = 0;
let psgnMinDwellMs = 0;
let pendingImmediateKick = false;
let microKickQueued = false;
let lastMicroKickAt = 0;
let psgnMissingAlertKey = '';
let psgnMasterRetryUsed = false;
let reviewPageEnteredAt = 0;
let paymentPageEnteredAt = 0;
let lastIpayUpiExpandAt = 0;
let lastIpayPayQrClickAt = 0;
let ipayPayQrAttempts = 0;
let lastIpayShowQrClickAt = 0;
let ipayShowQrAttempts = 0;
let ipayQrModalFirstSeenAt = 0;
let payuPageEnteredAt = 0;
let lastPayuQrClickAt = 0;
let payuQrClickAttempts = 0;

let lastModifySearchTime = 0;
let nextKeepAliveDelayMs = 10000;
let nextRushClassDelayMs = 340;
let rushOpenOffsetSec = 0.02 + Math.random() * 0.035;
let rushSawPreOpen = false;
let rushFinalHitDone = false;
let rushCheckedClassAfterHit = false;
let rushClassAttempts = 0;
let rushConsecutiveUnavailable = 0;
let sawHighLoadRecently = false;

const completedSteps = new Set();
const SHORT_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const FULL_MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'
];
const MONTH_YEAR_RE = /(january|february|march|april|may|june|july|august|september|october|november|december)\s*(20\d{2})/i;

const RIVAL_AGGREGATOR_WITHOUT_PAYTM_RE =
  /\b(payu|pay\s+u|payubiz|phonepe|phone\s+pe|amazon\s*pay|razorpay|mobikwik|freecharge|airtel\s*(?:money|payments)|jio\s*(?:money|pay)|ccavenue|billdesk|pine\s*labs|safexpay|easebuzz|cashfree|irctc\s*ipay|multiple\s*payment\s*service)\b/i;

const RIVAL_AGGREGATOR_WITHOUT_PHONEPE_RE =
  /\b(paytm|payu|pay\s+u|payubiz|amazon\s*pay|razorpay|mobikwik|freecharge|airtel\s*(?:money|payments)|jio\s*(?:money|pay)|ccavenue|billdesk|pine\s*labs|safexpay|easebuzz|cashfree|irctc\s*ipay|multiple\s*payment\s*service)\b/i;

const RIVAL_AGGREGATOR_WITHOUT_PAYU_RE =
  /\b(paytm|phonepe|phone\s+pe|amazon\s*pay|razorpay|mobikwik|freecharge|airtel\s*(?:money|payments)|jio\s*(?:money|pay)|ccavenue|billdesk|pine\s*labs|safexpay|easebuzz|cashfree|irctc\s*ipay|multiple\s*payment\s*service)\b/i;

const GATEWAY_HEADING_BANK_OR_CARD_RE =
  /\b(hdfc|icici|sbi|state\s*bank|axis|kotak|indusind|american\s*express|amex|federal\s*bank|bank\s*of\s*baroda)\b/i;

function extractGatewayHeadingBeforeCharges(txt) {
  if (!txt) return '';
  const cut = String(txt).split(
    /\b(?:pg\s*charges|transaction\s*charge|charges\s*\(upto\)|convenience\s*fee|upi\s*(?:&|:|\/|\-|nil)|credit\s*card|debit\s*card|net\s*banking|netbanking|powered\s*by|also\s*accepts)\b/i
  )[0];
  return (cut || '').trim().slice(0, 80);
}

function isNonPaytmGatewayText(txt) {
  if (!txt) return false;
  if (RIVAL_AGGREGATOR_WITHOUT_PAYTM_RE.test(txt)) return true;
  const heading = extractGatewayHeadingBeforeCharges(txt);
  return GATEWAY_HEADING_BANK_OR_CARD_RE.test(heading);
}

function isNonPhonePeGatewayText(txt) {
  if (!txt) return false;
  if (RIVAL_AGGREGATOR_WITHOUT_PHONEPE_RE.test(txt)) return true;
  const heading = extractGatewayHeadingBeforeCharges(txt);
  return GATEWAY_HEADING_BANK_OR_CARD_RE.test(heading);
}

function isNonPayuGatewayText(txt) {
  if (!txt) return false;
  if (RIVAL_AGGREGATOR_WITHOUT_PAYU_RE.test(txt)) return true;
  const heading = extractGatewayHeadingBeforeCharges(txt);
  return GATEWAY_HEADING_BANK_OR_CARD_RE.test(heading);
}

const OTHER_PREF_BOUNDARY_RE =
  /\b(payment\s*mode|passenger\s*details|contact\s*details|gst\s*details|gst\s*identification|co-branded|fare\s*summary)\b/i;

const MASTER_LIST_OPTION_SELECTORS = [
  '.ui-autocomplete-panel li',
  '.p-autocomplete-panel li',
  'ul.ui-autocomplete-items li',
  'ul.p-autocomplete-items li',
  'ul.p-autocomplete-list li',
  'li.ui-autocomplete-list-item',
  'li.p-autocomplete-item',
  'li.p-autocomplete-option',
  'p-autocomplete li',
  '[role="listbox"] [role="option"]',
  '[role="option"]',
  'ngb-typeahead-window button',
  'mat-option'
].join(', ');

const SELECT_VALUE_ALIASES = {
  m: ['male', 'm'],
  male: ['male', 'm'],
  f: ['female', 'f'],
  female: ['female', 'f'],
  t: ['transgender', 't'],
  transgender: ['transgender', 't'],
  lb: ['lower', 'lb', 'lower berth'],
  lower: ['lower', 'lb', 'lower berth'],
  'lower berth': ['lower', 'lb', 'lower berth'],
  mb: ['middle', 'mb', 'middle berth'],
  middle: ['middle', 'mb', 'middle berth'],
  'middle berth': ['middle', 'mb', 'middle berth'],
  ub: ['upper', 'ub', 'upper berth'],
  upper: ['upper', 'ub', 'upper berth'],
  'upper berth': ['upper', 'ub', 'upper berth'],
  sl: ['side lower', 'sl', 'side lower berth'],
  'side lower': ['side lower', 'sl', 'side lower berth'],
  su: ['side upper', 'su', 'side upper berth'],
  'side upper': ['side upper', 'su', 'side upper berth'],
  ws: ['window side', 'ws'],
  'window side': ['window side', 'ws'],
  np: ['no preference', 'np'],
  'no preference': ['no preference', 'np']
};

const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const randFloat = (min, max) => min + Math.random() * (max - min);
const fastDelay = () => randInt(3, 6);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Browser-Level Trusted Input Bridge + Human-Override Preemption Tracker ---
let activeAgentCdpCount = 0;
let agentCdpDispatchUntil = 0;
let suppressCdpForProbe = false;
function isBackgroundProbeDomMode() {
  return Boolean(suppressCdpForProbe || document.hidden);
}
let system2InFlight = false;
let system2AbortSeq = 0;
let lastHumanManualActionAt = 0;
let lastSystem2CallAt = 0;
let system2StageAttempts = 0;
let ipayPageEnteredAt = 0;
const system2ClickedSignatures = new Set();

function isTrustedHumanManualEvent(ev) {
  if (!ev || !ev.isTrusted) return false;
  return activeAgentCdpCount === 0 && Date.now() > agentCdpDispatchUntil;
}

function abortSystem2OnHumanAction() {
  lastHumanManualActionAt = Date.now();
  system2AbortSeq++;
  if (system2InFlight) {
    try {
      chrome.runtime.sendMessage({ type: 'SYSTEM2_ABORT' });
    } catch (_) {}
  }
}

let localCdpInputQueue = Promise.resolve();

function dispatchRawCdpRuntimeMessage(finalPayload, isInputDispatch) {
  if (isInputDispatch) {
    activeAgentCdpCount++;
    agentCdpDispatchUntil = Date.now() + 220;
  }

  return new Promise((resolve) => {
    const finish = (ok) => {
      if (isInputDispatch) {
        activeAgentCdpCount = Math.max(0, activeAgentCdpCount - 1);
        agentCdpDispatchUntil = Date.now() + 140;
      }
      resolve(ok);
    };
    try {
      chrome.runtime.sendMessage(finalPayload, (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.ok) finish(false);
        else finish(true);
      });
    } catch (_) {
      finish(false);
    }
  });
}

function sendCdpMessage(payload) {
  if (suppressCdpForProbe && payload && payload.type !== 'CDP_DETACH') {
    return Promise.resolve(false);
  }
  const isInputDispatch =
    payload &&
    (payload.type === 'CDP_CLICK' ||
      payload.type === 'CDP_KEY' ||
      payload.type === 'CDP_INSERT_TEXT' ||
      payload.type === 'CDP_TYPE_TEXT');

  if (!isInputDispatch) {
    return dispatchRawCdpRuntimeMessage(payload, false);
  }

  // Serialize concurrent Promise.all CDP inputs back-to-back per tab with live cursor handoff
  const queuedTask = localCdpInputQueue
    .catch(() => {})
    .then(async () => {
      if (suppressCdpForProbe) return false;
      let effectivePayload = payload;
      if (payload.type === 'CDP_CLICK') {
        effectivePayload = {
          ...payload,
          prevX: lastCursorX,
          prevY: lastCursorY
        };
      }
      const ok = await dispatchRawCdpRuntimeMessage(effectivePayload, true);
      if (ok && effectivePayload.type === 'CDP_CLICK') {
        lastCursorX = effectivePayload.x;
        lastCursorY = effectivePayload.y;
      }
      return ok;
    });

  localCdpInputQueue = queuedTask.catch(() => {});
  return queuedTask;
}

function sendRuntimeMessageAsync(payload) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(resp || null);
      });
    } catch (_) {
      resolve(null);
    }
  });
}

function prewarmTrustedInput() {
  if (cdpPrewarmed || !window.location.hostname.includes('irctc.co.in')) return;
  cdpPrewarmed = true;
  sendCdpMessage({ type: 'CDP_ATTACH' }).then((ok) => {
    if (!ok) cdpPrewarmed = false;
  });
}

function detachTrustedInput() {
  cdpPrewarmed = false;
  sendCdpMessage({ type: 'CDP_DETACH' });
}

// Zero-DOM Payment Gateway Pre-Warming: warms DNS/TLS from background.js without mutating IRCTC's <head>
function prewarmPaymentGateways(stageTag) {
  if (lastGatewayPrewarmStage === stageTag) return;
  lastGatewayPrewarmStage = stageTag;
  try {
    chrome.runtime.sendMessage({ type: 'PREWARM_GATEWAYS', stageTag }, () => {
      void chrome.runtime.lastError;
    });
  } catch (_) {}
}

async function sendTrustedKey(targetEl, key, code, keyCode, fast = true) {
  if (targetEl && targetEl.focus && document.activeElement !== targetEl) {
    try { targetEl.focus({ preventScroll: true }); } catch (_) { targetEl.focus(); }
  }

  const cdpOk = await sendCdpMessage({ type: 'CDP_KEY', key, code, keyCode, fast });
  if (cdpOk) return true;

  const target = targetEl || document.activeElement || document;
  const opts = { bubbles: true, cancelable: true, key, code, keyCode, which: keyCode };
  target.dispatchEvent(new KeyboardEvent('keydown', opts));
  if (key === 'Enter') target.dispatchEvent(new KeyboardEvent('keypress', opts));
  await sleep(fast ? 3 : 12);
  target.dispatchEvent(new KeyboardEvent('keyup', opts));
  return false;
}

function getCompactToolbarBadgeCode(rawText) {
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

// Zero-DOM Stealth Badge: updates the Chrome toolbar extension icon & hover title with zero DOM nodes injected on IRCTC
function updateBadge(text, bg = '#137333') {
  const key = `${text}|${bg}`;
  if (key === lastBadgeKey) return;
  lastBadgeKey = key;

  try {
    chrome.runtime.sendMessage(
      {
        type: 'SET_TOOLBAR_BADGE',
        shortText: getCompactToolbarBadgeCode(text),
        text: String(text || ''),
        color: bg
      },
      () => {
        void chrome.runtime.lastError;
      }
    );
  } catch (_) {}
}

function log(msg, badgeText = null, badgeColor = '#137333') {
  if (DEBUG) console.log('[Helper]', msg);
  if (badgeText) updateBadge(badgeText, badgeColor);
}

let sharedAudioCtx = null;
function beep(count = 1, freq = 880) {
  setTimeout(() => {
    try {
      if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        sharedAudioCtx = new Ctx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }
      for (let i = 0; i < count; i++) {
        const osc = sharedAudioCtx.createOscillator();
        osc.frequency.value = freq;
        osc.connect(sharedAudioCtx.destination);
        const start = sharedAudioCtx.currentTime + i * 0.22;
        osc.start(start);
        osc.stop(start + 0.14);
      }
    } catch (_) {}
  }, 0);
}

function isVisible(el) {
  if (!el || !el.isConnected) return false;
  if (el.offsetWidth === 0 && el.offsetHeight === 0 && el.getClientRects().length === 0) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.opacity || '1') > 0.05;
}

function isVisuallyRenderedBox(el) {
  if (!isVisible(el)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return false;
  if (r.right <= 0 || r.left >= window.innerWidth) return false;
  const st = window.getComputedStyle(el);
  if (st.clip === 'rect(0px, 0px, 0px, 0px)') return false;
  return true;
}

function normalize(str) {
  return (str || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function compactAlphaNum(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getSpacedText(root) {
  if (!root) return '';
  const parts = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let node;
  while ((node = walker.nextNode())) {
    const val = (node.nodeValue || '').trim();
    if (val) parts.push(val);
  }
  return normalize(parts.join(' '));
}

function getCleanText(el) {
  if (!el) return '';
  const raw =
    el.innerText ||
    Array.from(el.childNodes)
      .map((n) => n.textContent || '')
      .join(' ');
  return normalize(raw);
}

function getStickyTopObstructionHeight(el) {
  if (!window.location.hostname.includes('irctc.co.in')) return 0;
  const hdr = document.querySelector('app-header, header, .h_container');
  if (!hdr || (el && hdr.contains(el)) || !isVisible(hdr)) return 0;
  const hr = hdr.getBoundingClientRect();
  if (hr.top <= 16 && hr.bottom > 20 && hr.bottom < 175) {
    return Math.ceil(hr.bottom) + 8;
  }
  return 0;
}

function scrollIntoViewIfNeeded(el, margin = 0) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const topMargin = Math.max(margin, getStickyTopObstructionHeight(el));
  if (r.top < topMargin || r.bottom > window.innerHeight - margin || r.left < 0 || r.right > window.innerWidth) {
    const prevX = window.scrollX;
    const prevY = window.scrollY;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    return window.scrollX !== prevX || window.scrollY !== prevY;
  }
  return false;
}

// --- High-Speed Trusted Mouse & Keyboard Helpers ---
function getPrimaryClickableRect(el, fallbackRect) {
  if (!el || typeof el.getClientRects !== 'function') return fallbackRect;
  const rects = Array.from(el.getClientRects()).filter((cr) => cr.width >= 6 && cr.height >= 6);
  if (rects.length === 0) return fallbackRect;
  if (el.tagName === 'LABEL' || rects.length > 1) {
    return rects[0];
  }
  return fallbackRect;
}

function pickHumanPoint(rect, customPoint = null, targetEl = null) {
  const activeRect = !customPoint && targetEl ? getPrimaryClickableRect(targetEl, rect) : rect;
  const safeW = Math.max(2, activeRect.width);
  const safeH = Math.max(2, activeRect.height);
  let x, y;
  if (customPoint) {
    x = customPoint.x + randFloat(-2, 2);
    y = customPoint.y + randFloat(-2, 2);
  } else if (targetEl && targetEl.tagName === 'LABEL' && safeW > 64) {
    // Click near the left side of checkbox/radio labels (right over the box / first word, never trailing whitespace)
    x = activeRect.left + Math.min(48, safeW * 0.35) * randFloat(0.45, 0.95);
    y = activeRect.top + safeH * randFloat(0.28, 0.72);
  } else {
    x = activeRect.left + safeW * randFloat(0.24, 0.76);
    y = activeRect.top + safeH * randFloat(0.26, 0.74);
  }
  const padX = Math.min(2, safeW * 0.2);
  const padY = Math.min(2, safeH * 0.2);
  return {
    cx: Math.round(Math.min(Math.max(x, activeRect.left + padX), activeRect.right - padX)),
    cy: Math.round(Math.min(Math.max(y, activeRect.top + padY), activeRect.bottom - padY))
  };
}

function buildMouseEventInit(cx, cy, buttons = 0, button = 0, detail = 0) {
  const chromeTop = Math.max(0, (window.outerHeight || 0) - (window.innerHeight || 0));
  return {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    detail,
    clientX: cx,
    clientY: cy,
    screenX: Math.round((window.screenX || 0) + cx),
    screenY: Math.round((window.screenY || 0) + chromeTop + cy),
    button,
    buttons
  };
}

function isFloatingObstructionHit(el, hit) {
  if (!hit || !el) return false;
  const stickyHdr = hit.closest && hit.closest('app-header, header, .h_container');
  if (stickyHdr && !stickyHdr.contains(el)) return true;
  const dishaOrOverlay =
    hit.closest &&
    hit.closest('#askDisha, #disha-banner, [id*="disha" i], [class*="disha" i], iframe');
  if (dishaOrOverlay && !dishaOrOverlay.contains(el)) return true;
  return false;
}

function isPointOnElement(el, x, y) {
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return false;
  const hit = document.elementFromPoint(x, y);
  if (!hit) return true;
  if (isFloatingObstructionHit(el, hit)) return false;
  return hit === el || el.contains(hit) || hit.contains(el);
}

async function humanClick(el, options = {}) {
  if (!el || !el.isConnected) return false;
  const {
    scrollMode = 'comfortable',
    holdMin = 0,
    holdMax = 0,
    customPoint = null,
    focusOnPress = false,
    skipApproachMove = true,
    skipPostClickSleep = true,
    fastClick = true
  } = options;

  let didScroll = false;
  if (scrollMode === 'comfortable') didScroll = scrollIntoViewIfNeeded(el, 32);
  else if (scrollMode === 'safeMargin') didScroll = scrollIntoViewIfNeeded(el, 26);
  else if (scrollMode === 'ifNeeded') didScroll = scrollIntoViewIfNeeded(el, 6);

  // Let Chrome's compositor commit the new scroll offset in 1 frame (~6-12ms)
  if (didScroll) {
    await new Promise((r) => {
      if (typeof requestAnimationFrame === 'function' && !document.hidden) {
        let done = false;
        const finish = () => {
          if (!done) { done = true; r(); }
        };
        requestAnimationFrame(finish);
        setTimeout(finish, 12);
      } else {
        setTimeout(r, 8);
      }
    });
    if (!el.isConnected) return false;
  }

  let rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    el.click();
    return true;
  }

  let { cx, cy } = pickHumanPoint(rect, customPoint, el);

  let cdpEligible = isPointOnElement(el, cx, cy);
  if (!cdpEligible && !customPoint) {
    // If covered by sticky header or bottom floating widget, center once and re-measure
    if (scrollMode !== 'none') {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      rect = el.getBoundingClientRect();
    }
    const primaryRect = getPrimaryClickableRect(el, rect);
    const centerX = Math.round(
      el.tagName === 'LABEL' && primaryRect.width > 64
        ? primaryRect.left + Math.min(28, primaryRect.width * 0.25)
        : primaryRect.left + primaryRect.width / 2
    );
    const centerY = Math.round(primaryRect.top + primaryRect.height / 2);
    if (isPointOnElement(el, centerX, centerY)) {
      cx = centerX;
      cy = centerY;
      cdpEligible = true;
    }
  }

  if (cdpEligible) {
    let domClickObserved = false;
    const onObservedClick = () => {
      domClickObserved = true;
    };
    el.addEventListener('click', onObservedClick, { capture: true, once: true });

    const holdMs = holdMax > 0 ? randInt(holdMin, holdMax) : 0;
    const cdpOk = await sendCdpMessage({
      type: 'CDP_CLICK',
      x: cx,
      y: cy,
      holdMs,
      prevX: lastCursorX,
      prevY: lastCursorY,
      skipApproachMove,
      fastClick
    });

    if (cdpOk && !domClickObserved && el.isConnected) {
      await new Promise((resolve) => setTimeout(resolve, skipPostClickSleep ? 2 : 8));
    }
    try {
      el.removeEventListener('click', onObservedClick, { capture: true });
    } catch (_) {}

    // Only return early if CDP_CLICK actually landed a DOM click on `el` (or unmounted `el` via navigation)!
    if (cdpOk && (domClickObserved || !el.isConnected)) {
      lastCursorX = cx;
      lastCursorY = cy;
      if (focusOnPress && el.isConnected && el.focus && document.activeElement !== el) {
        try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }
      }
      return true;
    }
  }

  if (!skipApproachMove) {
    const midX = Math.round((lastCursorX + cx) / 2 + randFloat(-5, 5));
    const midY = Math.round((lastCursorY + cy) / 2 + randFloat(-4, 4));
    const midTarget = document.elementFromPoint(midX, midY) || document.body;
    const midInit = buildMouseEventInit(midX, midY, 0, 0, 0);
    if (typeof PointerEvent !== 'undefined') {
      midTarget.dispatchEvent(
        new PointerEvent('pointermove', { ...midInit, pointerId: 1, pointerType: 'mouse', isPrimary: true })
      );
    }
    midTarget.dispatchEvent(new MouseEvent('mousemove', midInit));
    await sleep(randInt(3, 7));
  }

  if (!el.isConnected) return false;

  const hoverInit = buildMouseEventInit(cx, cy, 0, 0, 0);
  if (typeof PointerEvent !== 'undefined') {
    el.dispatchEvent(new PointerEvent('pointermove', { ...hoverInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    el.dispatchEvent(new PointerEvent('pointerover', { ...hoverInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
  }
  el.dispatchEvent(new MouseEvent('mousemove', hoverInit));
  el.dispatchEvent(new MouseEvent('mouseover', hoverInit));
  lastCursorX = cx;
  lastCursorY = cy;

  const downInit = buildMouseEventInit(cx, cy, 1, 0, 1);
  if (typeof PointerEvent !== 'undefined') {
    el.dispatchEvent(new PointerEvent('pointerdown', { ...downInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
  }
  const notCancelled = el.dispatchEvent(new MouseEvent('mousedown', downInit));

  if (
    focusOnPress ||
    (notCancelled && el.matches && el.matches('input, textarea, select, button, [tabindex]') && document.activeElement !== el)
  ) {
    try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }
  }

  if (holdMax > 0) await sleep(randInt(holdMin, holdMax));
  if (!el.isConnected) return true;

  const upInit = buildMouseEventInit(cx, cy, 0, 0, 1);
  if (typeof PointerEvent !== 'undefined') {
    el.dispatchEvent(new PointerEvent('pointerup', { ...upInit, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
  }
  el.dispatchEvent(new MouseEvent('mouseup', upInit));
  if (typeof el.click === 'function') {
    el.click();
  } else {
    el.dispatchEvent(new MouseEvent('click', upInit));
  }
  return true;
}

async function realClick(el) {
  return humanClick(el, {
    scrollMode: 'comfortable',
    holdMin: 0,
    holdMax: 3,
    skipApproachMove: true,
    skipPostClickSleep: true,
    fastClick: true
  });
}

async function clickWithoutScrollJump(el) {
  return humanClick(el, {
    scrollMode: 'ifNeeded',
    holdMin: 0,
    holdMax: 2,
    skipApproachMove: true,
    skipPostClickSleep: true,
    fastClick: true
  });
}

async function dispatchZeroScrollClick(el) {
  return humanClick(el, {
    scrollMode: 'none',
    holdMin: 0,
    holdMax: 0,
    skipApproachMove: true,
    skipPostClickSleep: true,
    fastClick: true
  });
}

async function fastFillClick(el) {
  return humanClick(el, {
    scrollMode: 'ifNeeded',
    holdMin: 0,
    holdMax: 0,
    skipApproachMove: true,
    skipPostClickSleep: true,
    fastClick: true
  });
}

async function instantTrustedSubmitClick(el) {
  return humanClick(el, {
    scrollMode: 'safeMargin',
    holdMin: 0,
    holdMax: 0,
    skipApproachMove: true,
    skipPostClickSleep: true,
    fastClick: true
  });
}

async function fastFillFocusClick(el) {
  return humanClick(el, {
    scrollMode: 'ifNeeded',
    holdMin: 0,
    holdMax: 0,
    focusOnPress: true,
    skipApproachMove: true,
    skipPostClickSleep: true,
    fastClick: true
  });
}

async function fastWaitForMatch(fn, timeoutMs = 1500, intervalMs = 6, observeRoot = null) {
  const immediate = fn();
  if (immediate) return immediate;
  if (timeoutMs <= 0) return null;

  // Use MutationObserver in BOTH foreground and background tabs so DOM updates wake in <0.2ms (no 15.6ms timer clamp!)
  const targetRoot = (observeRoot && observeRoot.isConnected && observeRoot) || document.documentElement;
  if (typeof MutationObserver !== 'undefined' && targetRoot) {
    return new Promise((resolve) => {
      let settled = false;
      let pollId = null;
      let timeoutId = null;
      let obs = null;

      const finish = (val) => {
        if (settled) return;
        settled = true;
        if (obs) {
          try { obs.disconnect(); } catch (_) {}
        }
        if (pollId) clearInterval(pollId);
        if (timeoutId) clearTimeout(timeoutId);
        resolve(val || null);
      };

      const check = () => {
        if (settled) return;
        try {
          const res = fn();
          if (res) finish(res);
        } catch (_) {}
      };

      obs = new MutationObserver(check);
      obs.observe(targetRoot, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true
      });
      pollId = setInterval(check, Math.max(12, intervalMs));
      timeoutId = setTimeout(() => {
        check();
        finish(null);
      }, timeoutMs);
    });
  }

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await sleep(intervalMs);
    const res = fn();
    if (res) return res;
  }
  return null;
}

function setNativeValueOnly(input, value) {
  const proto = Object.getPrototypeOf(input);
  const desc =
    Object.getOwnPropertyDescriptor(proto, 'value') ||
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  if (desc && desc.set) desc.set.call(input, value);
  else input.value = value;
}

// Trusted bulk input filler for Angular reactive inputs (non-Master-List Name & Age)
async function fillInputInstant(input, text) {
  if (!input) return false;
  const str = String(text || '');

  if (document.activeElement !== input) {
    try { input.focus({ preventScroll: true }); } catch (_) { input.focus(); }
  }

  if ((input.value || '') === str) {
    inputDispatchChangeAndBlur(input);
    return true;
  }

  // Prefer hardware-trusted CDP_INSERT_TEXT first in live mode so InputEvent has isTrusted: true
  if (!isBackgroundProbeDomMode()) {
    if ((input.value || '').length > 0) {
      if (input.select) {
        try { input.select(); } catch (_) {}
      } else {
        setNativeValueOnly(input, '');
      }
    }
    const cdpInserted = await sendCdpMessage({ type: 'CDP_INSERT_TEXT', text: str });
    if (cdpInserted && (input.value || '') === str) {
      inputDispatchChangeAndBlur(input);
      return true;
    }
  }

  setNativeValueOnly(input, str);
  input.dispatchEvent(
    typeof InputEvent !== 'undefined'
      ? new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: str })
      : new Event('input', { bubbles: true })
  );
  inputDispatchChangeAndBlur(input);
  return true;
}

// Unthrottled trusted burst typer for PrimeNG <p-autocomplete> triggers (station codes & Master List prefix)
async function typeTextForAutocomplete(input, text, appendOnly = false) {
  if (document.activeElement !== input) {
    try { input.focus({ preventScroll: true }); } catch (_) { input.focus(); }
  }

  if (!appendOnly && (input.value || '').length > 0) {
    setNativeValueOnly(input, '');
    if (input.setSelectionRange) {
      try { input.setSelectionRange(0, 0); } catch (_) {}
    }
    if (isBackgroundProbeDomMode()) {
      input.dispatchEvent(
        typeof InputEvent !== 'undefined'
          ? new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'deleteContentBackward', data: null })
          : new Event('input', { bubbles: true })
      );
    }
  } else if (appendOnly && input.setSelectionRange) {
    const len = (input.value || '').length;
    try { input.setSelectionRange(len, len); } catch (_) {}
  }

  const cdpTyped = await sendCdpMessage({ type: 'CDP_TYPE_TEXT', text, fast: true });
  if (cdpTyped) {
    const afterNorm = normalize(input.value || '');
    const wantNorm = normalize(text);
    if (!appendOnly ? afterNorm === wantNorm : afterNorm.endsWith(wantNorm)) {
      return true;
    }
  }

  let current = appendOnly ? input.value || '' : '';
  if (!appendOnly && current.length > 0) {
    setNativeValueOnly(input, '');
    current = '';
  }
  for (const ch of text) {
    current += ch;
    const keyOpts = { bubbles: true, cancelable: true, key: ch };
    input.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
    input.dispatchEvent(new KeyboardEvent('keypress', keyOpts));
    setNativeValueOnly(input, current);
    input.dispatchEvent(
      typeof InputEvent !== 'undefined'
        ? new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: ch })
        : new Event('input', { bubbles: true })
    );
    input.dispatchEvent(new KeyboardEvent('keyup', keyOpts));
  }
  return false;
}

function parseTargetDate(dateStr) {
  const parts = (dateStr || '').trim().split(/[\/\-]/);
  if (parts.length !== 3) return null;

  let day, month, year;
  if (parts[0].length === 4) {
    year = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    day = parseInt(parts[2], 10);
  } else {
    day = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10);
    year = parseInt(parts[2], 10);
  }

  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 2020) return null;
  const monShort = SHORT_MONTHS[month - 1];
  return {
    day,
    month,
    monthIdx: month - 1,
    year,
    formatted: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
    dateRegex: new RegExp(`\\b0?${day}[\\s\\-]+${monShort}(?:\\b|(?=[a-z]))`, 'i'),
    variants: [`${String(day).padStart(2, '0')} ${monShort}`, `${day} ${monShort}`]
  };
}

function isSameInputDate(inputValue, target) {
  const parsed = parseTargetDate(inputValue);
  if (!parsed || !target) return false;
  return parsed.day === target.day && parsed.month === target.month && parsed.year === target.year;
}

function isActionControlDisabledOrBusy(el) {
  if (!el) return true;
  const btn = el.closest('button, input, a, [role="button"]') || el;
  if (btn.disabled || el.disabled) return true;
  if (btn.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-disabled') === 'true') return true;
  if (btn.getAttribute('aria-busy') === 'true' || el.getAttribute('aria-busy') === 'true') return true;
  const cls = `${typeof el.className === 'string' ? el.className : ''} ${
    typeof btn.className === 'string' ? btn.className : ''
  }`;
  if (/\b(disabled|disable|p-disabled|ui-state-disabled|btn-disabled)\b/i.test(cls)) return true;
  const st = window.getComputedStyle(btn);
  if (st.pointerEvents === 'none' || st.cursor === 'not-allowed') return true;
  const innerSpin = btn.querySelector('.fa-spinner, .pi-spin, .spinner-border, .loader');
  if (innerSpin && isVisible(innerSpin)) return true;
  return false;
}

function hasDisabledVisibleButtonByText(text, exact = false) {
  const needle = normalize(text);
  return Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"]')).some((el) => {
    if (!isVisible(el)) return false;
    const txt = normalize(el.value || getCleanText(el));
    if (!txt || !(exact ? txt === needle : txt.includes(needle))) return false;
    return isActionControlDisabledOrBusy(el);
  });
}

async function clickByText(root, selector, text, exact = false) {
  const needle = normalize(text);
  const matches = Array.from(root.querySelectorAll(selector))
    .filter((el) => {
      const txt = getCleanText(el);
      return txt && (exact ? txt === needle : txt.includes(needle));
    })
    .filter((el) => isVisible(el) && !isActionControlDisabledOrBusy(el))
    .sort((a, b) => getCleanText(a).length - getCleanText(b).length);

  if (matches.length > 0) {
    await realClick(matches[0]);
    return true;
  }
  return false;
}

async function waitForMatch(fn, timeoutMs = 2000, intervalMs = 12) {
  const immediate = fn();
  if (immediate) return immediate;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await sleep(intervalMs);
    const res = fn();
    if (res) return res;
  }
  return null;
}

function isLoaderTrulyBlocking(el) {
  if (!el || !el.isConnected) return false;
  if (el.offsetWidth === 0 && el.offsetHeight === 0 && el.getClientRects().length === 0) return false;
  const st = window.getComputedStyle(el);
  if (st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none') return false;
  // Ignore fading-out overlays (<=0.45 opacity) so page transitions wake immediately!
  if (parseFloat(st.opacity || '1') <= 0.45) return false;
  return true;
}

function isActiveLoaderStillSpinningFast() {
  if (activeLoaderEl && isLoaderTrulyBlocking(activeLoaderEl)) {
    return true;
  }
  activeLoaderEl = null;
  return false;
}

let lastPleaseWaitFullScanAt = 0;
function isLoadingOverlayVisible() {
  if (isActiveLoaderStillSpinningFast()) return true;

  const spinners = document.querySelectorAll(
    '.preloader, .loader, .loader-overlay, p-progressspinner, .ui-progress-spinner, .p-progress-spinner, .ui-blockui, .p-blockui, .ui-blockui-document, #preloaderP, .loading-bg, ngx-spinner, .spinner-border, .lds-roller, .lds-ring, .lds-dual-ring, .lds-ellipsis, .fa-spinner, .pi-spin, [aria-busy="true"], app-loader'
  );
  for (const sp of spinners) {
    if (isLoaderTrulyBlocking(sp)) {
      activeLoaderEl = sp;
      return true;
    }
  }

  // Fast targeted check for "Please wait" overlays (avoids scanning 10,000+ train-list DOM nodes every 3ms!)
  const likelyOverlays = document.querySelectorAll(
    '[class*="load"], [class*="wait"], [class*="spin"], [class*="overlay"], [class*="modal"], [role="progressbar"], [role="status"]'
  );
  for (const el of likelyOverlays) {
    if (el.children.length > 4) continue;
    const raw = el.textContent;
    if (!raw || raw.length > 36 || !/please\s+wait/i.test(raw)) continue;
    const t = normalize(raw);
    if ((t === 'please wait...' || t === 'please wait') && isVisible(el)) {
      activeLoaderEl = el;
      return true;
    }
  }

  // Throttled full-DOM safety check at most once every 250ms
  const now = Date.now();
  if (now - lastPleaseWaitFullScanAt >= 250) {
    lastPleaseWaitFullScanAt = now;
    const nodes = document.querySelectorAll('div, span, p');
    for (const el of nodes) {
      if (el.children.length > 3) continue;
      const raw = el.textContent;
      if (!raw || raw.length > 36 || !/please\s+wait/i.test(raw)) continue;
      const t = normalize(raw);
      if ((t === 'please wait...' || t === 'please wait') && isVisible(el)) {
        activeLoaderEl = el;
        return true;
      }
    }
  }
  return false;
}

function isUnderProcessMessageText(txt) {
  if (!txt) return false;
  return (
    txt.includes('under process') ||
    txt.includes('already in process') ||
    txt.includes('request in process') ||
    txt.includes('being processed') ||
    txt.includes('multiple requests') ||
    txt.includes('do not submit multiple') ||
    txt.includes('don\'t submit multiple') ||
    txt.includes('previous request is') ||
    (txt.includes('please wait') && !txt.includes('waiting list'))
  );
}

function isRetryableServerFailureText(txt) {
  if (!txt || isUnderProcessMessageText(txt)) return false;
  return (
    txt.includes('unable to process') ||
    txt.includes('unable to retrieve') ||
    txt.includes('service unavailable') ||
    txt.includes('try after some time') ||
    txt.includes('internal server error') ||
    txt.includes('error occurred while processing') ||
    txt.includes('network error') ||
    txt.includes('connection timed out')
  );
}

function hasActiveStageSubmissionInFlight() {
  const u = window.location.href;
  if (u.includes('/train-search')) return completedSteps.has('search-submitted') && searchSubmittedAt > 0;
  if (u.includes('/train-list')) return completedSteps.has('train-booked') && trainBookedAt > 0;
  if (u.includes('/psgninput')) return lastContinueClickTime > 0;
  if (u.includes('/reviewBooking')) return lastReviewClickTime > 0;
  if (u.includes('/bkgPaymentOptions')) return completedSteps.has('payment-triggered') && lastPayBookClickTime > 0;
  return false;
}

function extendAllSubmitTimersForInFlight(holdMs = 16000) {
  if (!hasActiveStageSubmissionInFlight()) return;
  const now = Date.now();
  stageSubmitSawActivity = true;
  inFlightHoldUntil = Math.max(inFlightHoldUntil, now + holdMs);
  sawRetryableSubmitError = false;
  if (searchSubmittedAt > 0) searchSubmittedAt = now;
  if (trainBookedAt > 0) trainBookedAt = now;
  if (lastContinueClickTime > 0) lastContinueClickTime = now;
  if (lastReviewClickTime > 0) lastReviewClickTime = now;
  if (lastPayBookClickTime > 0) lastPayBookClickTime = now;
}

async function inspectAndHandleIrctcToasts() {
  const u = window.location.href;
  const onTrainListSearching = u.includes('/train-list') && !completedSteps.has('train-booked');
  const onPaymentOptionsSubmitting =
    u.includes('/bkgPaymentOptions') && completedSteps.has('payment-triggered');

  const banners = Array.from(
    document.querySelectorAll(
      'p-toastitem, .ui-toast-message, .p-toast-message, [role="alert"], .alert-danger, .error-msg'
    )
  ).filter(isVisible);

  for (const el of banners) {
    const txt = getCleanText(el);
    if (!txt) continue;

    if (isUnderProcessMessageText(txt)) {
      // Never pause Modify Search or class-tab polling on /train-list before Book Now is clicked
      if (onTrainListSearching || !hasActiveStageSubmissionInFlight()) {
        const closeBtn = el.querySelector('.ui-toast-close-icon, .p-toast-icon-close, button.close');
        if (closeBtn && isVisible(closeBtn)) {
          await dispatchZeroScrollClick(closeBtn);
        }
        return 'none';
      }
      extendAllSubmitTimersForInFlight(17000);
      return 'under_process';
    }

    // Let Stage 6 inspect & cascade across payment gateway tiers on /bkgPaymentOptions
    if (onPaymentOptionsSubmitting) {
      continue;
    }

    if (isRetryableServerFailureText(txt)) {
      if (!onTrainListSearching) {
        sawRetryableSubmitError = true;
        inFlightHoldUntil = Math.max(inFlightHoldUntil, Date.now() + randInt(1350, 1800));
      }
      const closeBtn = el.querySelector('.ui-toast-close-icon, .p-toast-icon-close, button.close');
      if (closeBtn && isVisible(closeBtn)) {
        await dispatchZeroScrollClick(closeBtn);
      }
      return 'retryable_error';
    }
  }
  return 'none';
}

// --- Schedule, Food, Payment Preference & Backup Class Helpers ---
function getNormalizedFoodPreference(plan) {
  const raw = compactAlphaNum(plan && plan.foodPreference);
  if (raw === 'no' || raw === 'nofood' || raw === 'skipfood' || raw === 'withoutfood') {
    return 'NO_FOOD';
  }
  return 'WANT_FOOD';
}

function getNormalizedPaymentMethod(plan) {
  const raw = compactAlphaNum(plan && plan.paymentMethod);
  if (raw.includes('netbank')) return 'NETBANKING';
  if (raw.includes('credit') || raw.includes('card') || raw.includes('ipay')) return 'CREDIT_CARD';
  if (raw.includes('wallet')) return 'E_WALLET';
  return 'QR_SCAN';
}

function isTatkalQuota(quota) {
  return normalize(quota).includes('tatkal');
}

function isArpMode(plan) {
  if (!plan || isTatkalQuota(plan.quota)) return false;
  return normalize(plan.mode || plan.bookingMode || '') === 'arp';
}

function getActiveTravelClass(plan) {
  if (
    triedBackupClass &&
    plan &&
    plan.backupClass &&
    !isTatkalQuota(plan.quota) &&
    normalize(plan.backupClass) !== normalize(plan.travelClass)
  ) {
    return plan.backupClass;
  }
  return plan ? plan.travelClass : '';
}

function canFallbackToBackupClass(plan) {
  return Boolean(
    plan &&
      !isTatkalQuota(plan.quota) &&
      !triedBackupClass &&
      plan.backupClass &&
      normalize(plan.backupClass) !== normalize(plan.travelClass)
  );
}

function isClassSpecificUnavailability(statusLabel) {
  return statusLabel === 'REGRET' || statusLabel === 'NOT AVAILABLE' || statusLabel === 'CHART PREPARED';
}

function switchToBackupClass(plan, reasonLabel) {
  triedBackupClass = true;
  needsClassRefresh = true;
  lastClassClickTime = 0;
  rushConsecutiveUnavailable = 0;
  beep(1, 740);
  updateBadge(`${plan.travelClass} (${reasonLabel}) -> Trying backup ${plan.backupClass}...`, '#1a73e8');
}

function getTimedRushConfig(plan) {
  if (isArpMode(plan)) {
    const openSec = 8 * 3600;
    return {
      kind: 'arp',
      label: 'ARP 8:00 AM',
      openSec,
      cutoffSec: openSec - 5,
      openLabel: '08:00:00',
      cutoffLabel: '07:59:55',
      checkClassPreOpen: false
    };
  }

  const cls = normalize(plan.travelClass);
  const isNonAc =
    cls === 'sl' || cls === '2s' || cls === 'fc' || cls.includes('sleeper') || cls.includes('second sitting');

  const openHour = isNonAc ? 11 : 10;
  const openSec = openHour * 3600;
  return {
    kind: 'tatkal',
    label: isNonAc ? 'Tatkal 11:00 AM' : 'Tatkal 10:00 AM',
    openSec,
    cutoffSec: openSec - 5,
    openLabel: isNonAc ? '11:00:00' : '10:00:00',
    cutoffLabel: isNonAc ? '10:59:55' : '09:59:55',
    checkClassPreOpen: true
  };
}

function getDeviceTimeInfo() {
  const d = new Date();
  const hh = d.getHours();
  const mm = d.getMinutes();
  const ss = d.getSeconds();
  const secInt = hh * 3600 + mm * 60 + ss;
  return {
    secInt,
    secFloat: secInt + d.getMilliseconds() / 1000,
    formatted: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`,
    source: 'device'
  };
}

function rollKeepAliveIntervalMs(secsToOpen) {
  return secsToOpen > 90 ? randInt(16500, 24500) : randInt(9400, 10800);
}

function rollPostOpenClassIntervalMs() {
  if (sawHighLoadRecently) {
    sawHighLoadRecently = false;
    return randInt(1200, 1650);
  }
  return randInt(480, 680);
}

function isLoggedIn() {
  const loginInput = document.querySelector(
    'app-login input[placeholder*="User Name" i], input[formcontrolname="userid"]'
  );
  if (loginInput && isVisible(loginInput)) return false;

  const header = document.querySelector('app-header, header, .h_container');
  if (!header) return false;

  const hasVisibleLoginBtn = Array.from(header.querySelectorAll('a, button, span')).some((el) => {
    const t = normalize(el.textContent);
    return (t === 'login' || t === 'login / register') && isVisible(el);
  });
  if (hasVisibleLoginBtn) return false;

  const hasVisibleAccountMarker = Array.from(header.querySelectorAll('span, a, strong, div')).some((el) => {
    const t = normalize(el.textContent);
    return (t.startsWith('welcome ') || t === 'my account' || t === 'logout') && isVisible(el);
  });
  if (hasVisibleAccountMarker) return true;

  // Narrow split-screen viewport fallback (when IRCTC collapses top header links into its hamburger drawer)
  const hasDomLoginLink = Array.from(header.querySelectorAll('a, button')).some((el) => {
    const t = normalize(el.textContent);
    return t === 'login' || t === 'login / register' || el.classList.contains('loginText');
  });
  if (hasDomLoginLink) return false;

  return Array.from(header.querySelectorAll('span, a, strong')).some((el) => {
    const t = normalize(el.textContent);
    return t.length <= 64 && (t === 'logout' || t.startsWith('welcome '));
  });
}

function hasSavedIrctcCredentials() {
  const c = state.irctcCredentials;
  return Boolean(
    c &&
      typeof c.username === 'string' &&
      c.username.trim() &&
      typeof c.password === 'string' &&
      c.password.length > 0
  );
}

function resetLoginAttemptTracking() {
  loginCaptchaFocusedForAttempt = false;
  loginCaptchaSawUserTyping = false;
}

function findIrctcLoginModalControls() {
  const userInp = Array.from(
    document.querySelectorAll(
      'app-login input[formcontrolname="userid"], input[formcontrolname="userid"], app-login input[placeholder*="User Name" i], .login-bg input[placeholder*="User Name" i], p-dialog input[placeholder*="User Name" i]'
    )
  ).find(isVisible);
  if (!userInp) return null;

  const modalRoot =
    userInp.closest('app-login, p-dialog, .ui-dialog, .p-dialog, .modal-content, form') || document;

  const passInp =
    Array.from(
      modalRoot.querySelectorAll(
        'input[formcontrolname="pwd"], input[type="password"], input[placeholder*="Password" i]'
      )
    ).find(isVisible) || null;

  const captchaInp =
    Array.from(
      modalRoot.querySelectorAll(
        'input[formcontrolname="captcha"], app-captcha input:not([type="hidden"]), #captcha, input[placeholder*="Captcha" i], input[name*="captcha" i]'
      )
    ).find(
      (el) =>
        isVisible(el) &&
        el !== userInp &&
        el !== passInp &&
        !/^(checkbox|radio|hidden|password|submit|button)$/i.test(el.type || '')
    ) || null;

  const signInBtn =
    Array.from(modalRoot.querySelectorAll('button[type="submit"], button.search_btn, button')).find((b) => {
      if (!isVisible(b) || isActionControlDisabledOrBusy(b)) return false;
      const t = getCleanText(b);
      return t === 'sign in' || t === 'login';
    }) || null;

  return { modalRoot, userInp, passInp, captchaInp, signInBtn };
}

function findFatalIrctcCredentialRejectionText() {
  const nodes = Array.from(
    document.querySelectorAll(
      'p-toastitem, .ui-toast-message, .p-toast-message, .loginError, app-login .alert-danger, app-login .error-msg, [role="alert"]'
    )
  ).filter(isVisible);

  for (const el of nodes) {
    const txt = getCleanText(el);
    if (!txt || /captcha/i.test(txt)) continue;
    if (
      /\b(bad\s+credentials|invalid\s+user|invalid\s+login|incorrect\s+password|invalid\s+password|user\s+id\s+does\s+not\s+exist|user\s+disabled|account\s+(?:is\s+)?locked)\b/i.test(
        txt
      )
    ) {
      return txt;
    }
  }
  return '';
}

async function openIrctcLoginModalIfClosed() {
  if (findIrctcLoginModalControls()) return true;
  const now = Date.now();
  if (now - lastLoginModalOpenAttemptAt < 1700) return false;

  const header = document.querySelector('app-header, header, .h_container');
  if (!header) return false;

  dismissHarmlessProbeDialogsSync();

  const findVisibleLoginTrigger = () =>
    Array.from(document.querySelectorAll('app-header a, app-header button, header a, header button, .h_container a, .sidenav a, a.loginText')).find(
      (el) => {
        if (!isVisible(el)) return false;
        const t = normalize(el.textContent);
        return t === 'login' || t === 'login / register';
      }
    ) || null;

  let loginBtn = findVisibleLoginTrigger();
  if (!loginBtn) {
    // On narrow split-screen windows, click IRCTC's hamburger menu toggle first to reveal LOGIN
    const menuBtn = Array.from(
      header.querySelectorAll('.h_menu_drop_button, a[aria-label*="Menu" i], button[aria-label*="Menu" i], .fa-bars, .pi-bars')
    ).find(isVisible);
    if (menuBtn) {
      const targetMenu = menuBtn.closest('a, button, [role="button"]') || menuBtn;
      dispatchDirectDomOptionClick(targetMenu);
      loginBtn = await fastWaitForMatch(findVisibleLoginTrigger, 380, 12);
    }
  }

  if (!loginBtn) return false;

  lastLoginModalOpenAttemptAt = Date.now();
  updateBadge('Opening IRCTC Login...', '#1a73e8');
  if (isBackgroundProbeDomMode()) {
    dispatchDirectDomOptionClick(loginBtn);
  } else {
    await fastFillClick(loginBtn);
  }
  let controls = await fastWaitForMatch(findIrctcLoginModalControls, 650, 10);
  if (!controls && isVisible(loginBtn)) {
    dispatchDirectDomOptionClick(loginBtn);
    controls = await fastWaitForMatch(findIrctcLoginModalControls, 400, 12);
  }
  return Boolean(controls);
}

async function handleAutoLoginIfNeeded(options = {}) {
  const { openModalEvenWithoutCreds = false } = options;
  if (isLoggedIn()) {
    resetLoginAttemptTracking();
    return false;
  }

  // Stop immediately on bad saved password so we never lock out the user's IRCTC account
  const fatalCredErr = findFatalIrctcCredentialRejectionText();
  if (fatalCredErr && hasSavedIrctcCredentials()) {
    state.armed = false;
    state.warmupActive = false;
    state.paymentStarted = false;
    resetLoginAttemptTracking();
    stopWatching();
    detachTrustedInput();
    const badgeText = 'IRCTC rejected saved login — check Auto-Login on dashboard';
    await chrome.storage.local.set({
      armed: false,
      warmupActive: false,
      paymentStarted: false,
      agentAlert: {
        type: 'login_error',
        statusLabel: 'LOGIN REJECTED',
        badgeText,
        message: `IRCTC rejected the saved User ID or Password ("${fatalCredErr.slice(0, 90)}"). Open "IRCTC Auto-Login" on your dashboard, update your credentials, and try again.`,
        createdAt: Date.now()
      }
    });
    beep(3, 520);
    updateBadge(badgeText, '#d93025');
    return true;
  }

  const hasCreds = hasSavedIrctcCredentials();
  if (!hasCreds && !openModalEvenWithoutCreds) {
    updateBadge('Waiting for manual login...', '#e37400');
    return true;
  }

  let controls = findIrctcLoginModalControls();
  if (!controls) {
    await openIrctcLoginModalIfClosed();
    controls = findIrctcLoginModalControls();
    if (!controls) {
      updateBadge(hasCreds ? 'Opening IRCTC Login...' : 'Waiting for manual login...', '#1a73e8');
      return true;
    }
  }

  if (!hasCreds) {
    if (!loginCaptchaFocusedForAttempt && controls.userInp) {
      loginCaptchaFocusedForAttempt = true;
      try { controls.userInp.focus({ preventScroll: true }); } catch (_) { controls.userInp.focus(); }
      beep(1, 840);
    }
    updateBadge('Enter IRCTC Login & Captcha', '#e37400');
    return true;
  }

  const wantUser = state.irctcCredentials.username.trim();
  const wantPass = state.irctcCredentials.password;

  let didFillCreds = false;
  if (controls.userInp && (controls.userInp.value || '').trim() !== wantUser) {
    await fillInputInstant(controls.userInp, wantUser);
    didFillCreds = true;
  }
  if (controls.passInp && (controls.passInp.value || '') !== wantPass) {
    await fillInputInstant(controls.passInp, wantPass);
    didFillCreds = true;
  }

  let captchaInp = controls.captchaInp;
  if (!captchaInp) {
    const refreshed = await fastWaitForMatch(() => {
      const c = findIrctcLoginModalControls();
      return c && c.captchaInp ? c : null;
    }, 750, 12);
    if (refreshed) captchaInp = refreshed.captchaInp;
  }

  if (captchaInp) {
    const curCaptchaVal = (captchaInp.value || '').trim();
    if (curCaptchaVal.length > 0) {
      // User is actively typing the Login Captcha — NEVER touch focus!
      loginCaptchaSawUserTyping = true;
      loginCaptchaFocusedForAttempt = true;
      updateBadge('Press Enter after typing Captcha', '#e37400');
      return true;
    }

    // Mistyped captcha recovery: captcha was typed, submitted, and IRCTC refreshed/cleared it back to empty
    if (loginCaptchaSawUserTyping && curCaptchaVal.length === 0) {
      loginCaptchaSawUserTyping = false;
      scrollIntoViewIfNeeded(captchaInp, 20);
      try { captchaInp.focus({ preventScroll: true }); } catch (_) { captchaInp.focus(); }
      beep(1, 740);
      updateBadge('Retry Login Captcha & Press Enter', '#e37400');
      return true;
    }

    if (!loginCaptchaFocusedForAttempt || didFillCreds || document.activeElement !== captchaInp) {
      const firstFocus = !loginCaptchaFocusedForAttempt;
      loginCaptchaFocusedForAttempt = true;
      scrollIntoViewIfNeeded(captchaInp, 20);
      try { captchaInp.focus({ preventScroll: true }); } catch (_) { captchaInp.focus(); }
      if (firstFocus) {
        beep(2, 880);
      }
    }
    updateBadge('Enter Login Captcha & Press Enter', '#e37400');
    return true;
  }

  updateBadge('Login Filled — Complete Captcha / OTP', '#e37400');
  return true;
}

async function disarmAgent(reason, badgeColor = '#5f6368') {
  state.armed = false;
  state.warmupActive = false;
  state.paymentStarted = false;
  state.needsReSearch = false;
  resetLoginAttemptTracking();
  lastDisarmBadge = { text: reason, color: badgeColor, at: Date.now() };
  stopWatching();
  detachTrustedInput();
  log(reason, reason, badgeColor);
  await chrome.storage.local.set({
    armed: false,
    warmupActive: false,
    paymentStarted: false,
    needsReSearch: false
  });
  updateBadge(reason, badgeColor);
}

// --- Journey-Check Alerts (Outside ARP / REGRET / NOT AVAILABLE / Departed / Cancelled) ---
function isOutsideArpText(txt) {
  return txt.includes('outside advance reservation period') || txt.includes('(80012)') || /\b80012\b/.test(txt);
}

function getOutsideArpError(card) {
  if (card && isOutsideArpText(getCleanText(card))) {
    return 'Outside Advance Reservation Period (80012)';
  }
  const toasts = Array.from(
    document.querySelectorAll('p-toastitem, .ui-toast-message, .p-toast-message, [role="alert"]')
  ).filter(isVisible);
  for (const toast of toasts) {
    if (isOutsideArpText(getCleanText(toast))) {
      return 'Outside Advance Reservation Period (80012)';
    }
  }
  return null;
}

function getUnavailableBoxReason(box) {
  if (!box) return null;
  const txt = getSpacedText(box) || getCleanText(box);
  if (/\bregret\b/i.test(txt)) return 'REGRET';
  if (/\bnot\s*available\b/i.test(txt)) return 'NOT AVAILABLE';
  if (/\btrain\s*departed\b/i.test(txt)) return 'TRAIN DEPARTED';
  if (/\bchart\s*prepared\b/i.test(txt)) return 'CHART PREPARED';
  if (/\btrain\s*cancelled\b|\bcancelled\b/i.test(txt)) return 'TRAIN CANCELLED';
  return null;
}

function getCardInlineUnavailableReason(card) {
  if (!card) return null;
  if (findTrainDateBoxes(card).length > 0) return null;
  const txt = getCleanText(card);
  if (/\bnot\s*available\b/i.test(txt)) return 'NOT AVAILABLE';
  if (/\bregret\b/i.test(txt)) return 'REGRET';
  if (/\btrain\s*departed\b/i.test(txt)) return 'TRAIN DEPARTED';
  if (/\bchart\s*prepared\b/i.test(txt)) return 'CHART PREPARED';
  if (/\btrain\s*cancelled\b|\bcancelled\b/i.test(txt)) return 'TRAIN CANCELLED';
  return null;
}

async function dismissVisibleErrorToasts() {
  const closeBtns = Array.from(
    document.querySelectorAll(
      'p-toastitem .ui-toast-close-icon, p-toastitem .p-toast-icon-close, .ui-toast-close-icon, .p-toast-icon-close'
    )
  ).filter(isVisible);
  for (const btn of closeBtns) {
    await dispatchZeroScrollClick(btn);
    await sleep(10);
  }
}

async function pauseForJourneyCheck(plan, reasonType, statusLabel) {
  state.armed = false;
  state.paymentStarted = false;
  state.needsReSearch = true;
  stopWatching();
  detachTrustedInput();

  const isArpErr = reasonType === 'outside_arp';
  const checkedClassLabel =
    triedBackupClass && plan.backupClass
      ? `${plan.travelClass} & backup ${plan.backupClass}`
      : plan.travelClass;

  const badgeText = isArpErr
    ? 'Outside ARP - Open popup, check details & confirm'
    : `${statusLabel} - Open popup & check journey details`;

  const message = isArpErr
    ? `IRCTC says "${statusLabel}" for ${plan.travelDate} (${plan.fromStation} -> ${plan.toStation}, Train ${plan.trainNumber}). Please check your journey details (Date / Station / Train / Mode) below and click "Confirm & Start Booking".`
    : `Train ${plan.trainNumber} (${checkedClassLabel}) on ${plan.travelDate} shows "${statusLabel}". Please check your journey details (try another Class, Date, Train, or Quota) below and click "Confirm & Start Booking".`;

  const alertPayload = {
    type: reasonType,
    statusLabel,
    badgeText,
    message,
    failedPlan: {
      mode: plan.mode || 'NORMAL',
      quota: plan.quota || 'GENERAL',
      fromStation: plan.fromStation || '',
      toStation: plan.toStation || '',
      travelDate: plan.travelDate || '',
      trainNumber: plan.trainNumber || '',
      travelClass: plan.travelClass || '',
      backupClass: plan.backupClass || ''
    },
    createdAt: Date.now()
  };

  await chrome.storage.local.set({
    armed: false,
    paymentStarted: false,
    needsReSearch: true,
    agentAlert: alertPayload
  });

  beep(2, 620);
  updateBadge(badgeText, '#e37400');
}

async function confirmNoFoodDialogIfOpen() {
  const dialogs = Array.from(
    document.querySelectorAll('p-confirmdialog, p-dialog, .ui-dialog, .p-dialog, [role="dialog"], .modal.show')
  ).filter((el) => isVisible(el) && !el.closest('p-toast, .ui-toast, .p-toast'));

  for (const dialog of dialogs) {
    const txt = getCleanText(dialog);
    if (!txt) continue;
    if (
      txt.includes('food/beverages will not be provided') ||
      (txt.includes('food/beverages') && txt.includes('proceed')) ||
      (txt.includes('food') && txt.includes('beverages') && txt.includes('do you want to proceed'))
    ) {
      let okClicked = await clickByText(dialog, 'button, span, a', 'ok', true);
      if (!okClicked) okClicked = await clickByText(dialog, 'button, span, a', 'ok');
      if (!okClicked) okClicked = await clickByText(dialog, 'button, span, a', 'yes', true);
      if (okClicked) {
        await sleep(randInt(15, 30));
        return true;
      }
    }
  }
  return false;
}

function isSeatUnavailablePromptText(txt) {
  if (!txt) return false;
  if (txt.includes('food/beverages') || txt.includes('travel insurance')) return false;
  return (
    txt.includes('cannot be met') ||
    txt.includes('unavailability of berth') ||
    txt.includes('unavailability of seat') ||
    txt.includes('seats are not available') ||
    txt.includes('seat not available') ||
    txt.includes('seats not available') ||
    txt.includes('berths are not available') ||
    txt.includes('berth not available') ||
    txt.includes('confirm berths are not available') ||
    txt.includes('confirmed berths are not available') ||
    txt.includes('choice is not met') ||
    txt.includes('all seats have been booked') ||
    txt.includes('all seats are booked') ||
    txt.includes('seats have been booked') ||
    txt.includes('proceed with waiting') ||
    txt.includes('book waiting list') ||
    ((txt.includes('berth') || txt.includes('seat') || txt.includes('waiting list')) &&
      (txt.includes('still want to') ||
        txt.includes('still like to') ||
        txt.includes('do you want to book') ||
        txt.includes('want to continue')))
  );
}

async function handleInlinePostPaymentBerthUnmet() {
  if (!document.body) return false;
  const bodyTxt = normalize(document.body.innerText || '');
  if (!isSeatUnavailablePromptText(bodyTxt)) return false;

  const noBtns = Array.from(
    document.querySelectorAll('button, input[type="button"], input[type="submit"], a[role="button"], a.btn')
  ).filter((el) => {
    if (!isVisible(el) || isActionControlDisabledOrBusy(el)) return false;
    const t = normalize(el.value || getCleanText(el));
    return t === 'no' || t === 'cancel';
  });

  if (noBtns.length === 0) return false;

  prewarmTrustedInput();
  const targetNo = noBtns[0];
  await realClick(targetNo);
  await sleep(20);
  if (targetNo.isConnected && isVisible(targetNo)) {
    try { targetNo.click(); } catch (_) {}
  }
  beep(3, 520);
  await disarmAgent('Stopped - Confirm Berths Unavailable (Clicked No)', '#d93025');
  return true;
}

function isWithinPeakOpeningRushWindow() {
  const sec = getDeviceTimeInfo().secInt;
  const inArp8Am = sec >= 7 * 3600 + 59 * 60 && sec <= 8 * 3600 + 15 * 60;
  const inTatkal10Am = sec >= 9 * 3600 + 59 * 60 && sec <= 10 * 3600 + 20 * 60;
  const inTatkal11Am = sec >= 10 * 3600 + 59 * 60 && sec <= 11 * 3600 + 20 * 60;
  return inArp8Am || inTatkal10Am || inTatkal11Am;
}

const SYSTEM2_FORBIDDEN_CLICK_RE =
  /\b(cancel|back|logout|sign\s*out|abort|decline|delete|remove|reset|clear|home|modify\s*search)\b/i;

function hasHumanRequiredInputVisible() {
  const sensitiveInputs = Array.from(
    document.querySelectorAll(
      'input[formcontrolname*="captcha" i], app-captcha input:not([type="hidden"]), .captcha_div input[type="text"], input[id*="captcha" i], input[placeholder*="Captcha" i], input[name*="captcha" i], input[type="password"], input[placeholder*="OTP" i], input[id*="otp" i], input[placeholder*="CVV" i], input[placeholder*="PIN" i]'
    )
  ).filter(isVisible);
  return sensitiveInputs.length > 0;
}

function buildCompactPlanForSystem2(plan) {
  if (!plan) return {};
  return {
    mode: plan.mode || 'NORMAL',
    quota: plan.quota || 'GENERAL',
    fromStation: plan.fromStation || '',
    toStation: plan.toStation || '',
    travelDate: plan.travelDate || '',
    trainNumber: plan.trainNumber || '',
    travelClass: getActiveTravelClass(plan) || plan.travelClass || '',
    paymentMethod: getNormalizedPaymentMethod(plan),
    netbankingBank: plan.netbankingBank || '',
    foodPreference: getNormalizedFoodPreference(plan),
    passengersCount: Array.isArray(plan.passengers) ? plan.passengers.length : 0
  };
}

function isSystem2CandidateSafe(el, txt, contextText) {
  if (!el || !isVisible(el) || isActionControlDisabledOrBusy(el)) return false;
  if (el.closest('header, app-header, nav, .h_container')) return false;
  const clean = normalize(txt);
  if (!clean) return false;
  if (SYSTEM2_FORBIDDEN_CLICK_RE.test(clean)) return false;

  // Hard Prefrontal Veto: NEVER allow Yes/OK/Proceed/Continue on any berth-unmet or Waiting List prompt!
  if (isSeatUnavailablePromptText(contextText) && /\b(yes|ok|proceed|continue|confirm|book)\b/i.test(clean)) {
    return false;
  }
  return true;
}

function collectSystem2Candidates(scopeRoot = document) {
  const root = scopeRoot && scopeRoot.querySelectorAll ? scopeRoot : document;
  const rawNodes = Array.from(
    root.querySelectorAll(
      'button, a, input[type="submit"], input[type="button"], input[type="radio"], [role="button"], [role="tab"], [role="radio"], label, li, .bank-type, .pre-avl, div, span'
    )
  );

  const candidates = [];
  const elById = new Map();
  const seenSignatures = new Set();

  for (const el of rawNodes) {
    if (!isVisible(el) || isActionControlDisabledOrBusy(el)) continue;
    if (el.closest('header, app-header, nav, .h_container')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 22 || r.height < 14 || r.width > 1220 || r.height > 270) continue;
    if (r.bottom < 0 || r.top > (window.innerHeight || 900) + 40) continue;

    const tag = (el.tagName || '').toLowerCase();
    const role = el.getAttribute('role') || '';
    const st = window.getComputedStyle(el);
    const isNativeAction =
      tag === 'button' ||
      tag === 'a' ||
      tag === 'label' ||
      (tag === 'input' && /^(submit|button|radio)$/i.test(el.type || '')) ||
      role === 'button' ||
      role === 'tab' ||
      role === 'radio';
    const looksClickableCard =
      st.cursor === 'pointer' ||
      (parseFloat(st.borderTopWidth) >= 0.5 && r.width >= 95 && r.height >= 28 && r.height <= 230);

    if (!isNativeAction && !looksClickableCard) continue;

    // Skip huge wrapper containers holding multiple distinct buttons
    if ((tag === 'div' || tag === 'li') && el.querySelectorAll('button, input[type="radio"]').length > 2) {
      continue;
    }

    const txt = normalize(el.value || el.getAttribute('aria-label') || getCleanText(el));
    if (!txt || txt.length > 220) continue;
    if (SYSTEM2_FORBIDDEN_CLICK_RE.test(txt)) continue;

    const dedupeSig = `${txt.slice(0, 72)}|${Math.round(r.top / 16)}`;
    if (seenSignatures.has(dedupeSig)) continue;
    seenSignatures.add(dedupeSig);

    const id = candidates.length;
    elById.set(id, el);
    candidates.push({
      id,
      tag,
      role: role || undefined,
      text: txt.slice(0, 140),
      x: Math.round(r.left),
      y: Math.round(r.top),
      w: Math.round(r.width),
      h: Math.round(r.height)
    });

    if (candidates.length >= 32) break;
  }

  return { candidates, elById };
}

async function trySystem2VisionSelfHeal({ stage, stuckReason, goal, scopeRoot = document }) {
  const now = Date.now();
  // Never run System 2 if user just clicked manually, or if cooldown / attempt cap is active
  if (!state.armed || system2InFlight || system2StageAttempts >= 3) return false;
  if (now - lastSystem2CallAt < 2400 || now - lastHumanManualActionAt < 2000) return false;
  if (isLoadingOverlayVisible() || hasHumanRequiredInputVisible()) return false;

  const pageBodyText = normalize((document.body && document.body.innerText) || '');
  const scopeText = scopeRoot !== document ? getCleanText(scopeRoot) : '';
  const combinedContext = `${scopeText} ${pageBodyText.slice(0, 600)}`.trim();
  if (isSeatUnavailablePromptText(combinedContext)) return false;

  const { candidates, elById } = collectSystem2Candidates(scopeRoot);
  if (candidates.length === 0) return false;

  const callSeq = system2AbortSeq;
  const startUrl = window.location.href;
  const scopeWasDialog = scopeRoot !== document;

  system2InFlight = true;
  lastSystem2CallAt = now;
  system2StageAttempts++;
  updateBadge('🧠 AI Vision Self-Healing... (or click manually)', '#7c3aed');

  try {
    const resp = await sendRuntimeMessageAsync({
      type: 'SYSTEM2_VISION_HEAL',
      payload: {
        stage,
        url: startUrl,
        stuckReason,
        goal,
        planSummary: buildCompactPlanForSystem2(state.plan),
        dialogText: scopeText.slice(0, 360),
        pageExcerpt: pageBodyText.slice(0, 520),
        candidates
      }
    });

    // INSTANT HUMAN-OVERRIDE PREEMPTION:
    // If the user clicked manually, disarmed, or the page/dialog already moved forward while Gemini was thinking,
    // discard the AI click immediately so we NEVER double-click or conflict with the human!
    if (
      !state.armed ||
      callSeq !== system2AbortSeq ||
      Date.now() - lastHumanManualActionAt < 2200 ||
      window.location.href !== startUrl ||
      (scopeWasDialog && (!scopeRoot.isConnected || !isVisible(scopeRoot)))
    ) {
      if (callSeq !== system2AbortSeq || Date.now() - lastHumanManualActionAt < 2200) {
        updateBadge('Manual click detected — Continuing...', '#137333');
      }
      return true;
    }

    if (!resp || !resp.ok || !resp.decision) return false;
    const { action, targetId, confidence, reason } = resp.decision;
    if (action === 'WAIT_LOADING') return true;
    if (action !== 'CLICK' || confidence < 0.72) return false;

    const targetEl = elById.get(targetId);
    if (!targetEl || !targetEl.isConnected || !isVisible(targetEl)) return false;

    const targetTxt = normalize(targetEl.value || targetEl.getAttribute('aria-label') || getCleanText(targetEl));
    const clickSig = `${stage}|${targetEl.tagName}|${targetTxt.slice(0, 56)}`;
    if (system2ClickedSignatures.has(clickSig)) return false;
    if (!isSystem2CandidateSafe(targetEl, targetTxt, `${combinedContext} ${targetTxt}`)) return false;

    // Final micro-check right before dispatching the click
    if (callSeq !== system2AbortSeq || Date.now() - lastHumanManualActionAt < 2200) {
      updateBadge('Manual click detected — Continuing...', '#137333');
      return true;
    }

    system2ClickedSignatures.add(clickSig);
    const shortReason = reason || targetTxt.slice(0, 32) || 'Recovered UI step';
    updateBadge(`🧠 AI Healed: ${shortReason}`, '#137333');

    if (startUrl.includes('irctcpayments.com')) {
      dispatchDirectDomOptionClick(targetEl);
    } else {
      await fastFillClick(targetEl);
    }

    chrome.storage.local.set({
      lastSystem2Heal: {
        stage,
        reason: shortReason,
        usedVision: Boolean(resp.usedVision),
        model: resp.model || '',
        at: Date.now()
      }
    });
    await sleep(35);
    return true;
  } finally {
    system2InFlight = false;
  }
}

async function handleDialogs() {
  const dialogs = Array.from(
    document.querySelectorAll('p-confirmdialog, p-dialog, .ui-dialog, .p-dialog, [role="dialog"], .modal.show')
  ).filter((el) => isVisible(el) && !el.closest('p-toast, .ui-toast, .p-toast'));

  let foundUnexpectedDialog = null;

  for (const dialog of dialogs) {
    const txt = getCleanText(dialog);
    if (!txt) continue;

    if (
      txt.includes('sign in') ||
      txt.includes('user name') ||
      txt.includes('otp login') ||
      txt.includes('forgot account')
    ) {
      continue;
    }

    const isNoFoodConfirmDialog =
      txt.includes('food/beverages will not be provided') ||
      (txt.includes('food/beverages') && txt.includes('proceed')) ||
      (txt.includes('food') && txt.includes('beverages') && txt.includes('do you want to proceed'));

    if (isNoFoodConfirmDialog) {
      const wantNoFood = getNormalizedFoodPreference(state.plan) === 'NO_FOOD';
      if (wantNoFood) {
        (await clickByText(dialog, 'button, span, a', 'ok', true)) ||
          (await clickByText(dialog, 'button, span, a', 'ok')) ||
          (await clickByText(dialog, 'button, span, a', 'yes', true));
        await sleep(randInt(15, 30));
      } else {
        (await clickByText(dialog, 'button, span, a', 'cancel', true)) ||
          (await clickByText(dialog, 'button, span, a', 'no', true));
        await sleep(randInt(15, 30));
      }
      continue;
    }

    if (isUnderProcessMessageText(txt)) {
      const onTrainListBeforeBook =
        window.location.href.includes('/train-list') && !completedSteps.has('train-booked');
      if (onTrainListBeforeBook || !hasActiveStageSubmissionInFlight()) {
        const closeIcon = dialog.querySelector('.ui-dialog-titlebar-close, .p-dialog-header-close, button.close');
        if (closeIcon && isVisible(closeIcon)) await clickWithoutScrollJump(closeIcon);
        else {
          const okClicked = await clickByText(dialog, 'button, span, a', 'ok', true);
          if (!okClicked) await clickByText(dialog, 'button, span, a', 'close', true);
        }
        continue;
      }

      extendAllSubmitTimersForInFlight(17000);
      updateBadge('IRCTC Processing Request — Holding (No extra clicks)...', '#1a73e8');
      await sleep(randInt(240, 360));
      const closeIcon = dialog.querySelector('.ui-dialog-titlebar-close, .p-dialog-header-close, button.close');
      if (closeIcon && isVisible(closeIcon)) {
        await clickWithoutScrollJump(closeIcon);
      } else {
        const okClicked = await clickByText(dialog, 'button, span, a', 'ok', true);
        if (!okClicked) await clickByText(dialog, 'button, span, a', 'close', true);
      }
      return 'paused';
    }

    if (isSeatUnavailablePromptText(txt)) {
      prewarmTrustedInput();
      let clickedNo = await clickByText(dialog, 'button, span, a', 'no', true);
      if (!clickedNo) clickedNo = await clickByText(dialog, 'button, span, a', 'cancel', true);
      if (!clickedNo) clickedNo = await clickByText(dialog, 'button', 'no');
      if (!clickedNo) {
        const fallbackNoBtn = Array.from(dialog.querySelectorAll('button, a, [role="button"]')).find(
          (b) => isVisible(b) && /^(no|cancel)$/i.test(getCleanText(b))
        );
        if (fallbackNoBtn) {
          fallbackNoBtn.click();
          clickedNo = true;
        }
      }
      beep(3, 520);
      await disarmAgent(
        clickedNo ? 'Stopped - Confirm Berths Unavailable (Clicked No)' : 'Stopped - Confirm Berths Unavailable',
        '#d93025'
      );
      return 'stopped';
    }

    const isRushMode = state.plan && (isTatkalQuota(state.plan.quota) || isArpMode(state.plan));
    const onTrainList = window.location.href.includes('/train-list');
    const isTransientHighLoadDialog =
      txt.includes('high load') ||
      txt.includes('heavy load') ||
      txt.includes('heavy traffic') ||
      txt.includes('experiencing') ||
      isRetryableServerFailureText(txt) ||
      (isRushMode &&
        onTrainList &&
        (txt.includes('booking not yet started') || txt.includes('outside advance reservation period')));

    if (isTransientHighLoadDialog) {
      sawHighLoadRecently = true;
      nextRushClassDelayMs = randInt(1150, 1580);
      if (!onTrainList) {
        sawRetryableSubmitError = true;
        inFlightHoldUntil = Math.max(inFlightHoldUntil, Date.now() + randInt(1450, 1950));
      }
      await sleep(randInt(60, 120));
      const closeIcon = dialog.querySelector('.ui-dialog-titlebar-close, .p-dialog-header-close, button.close');
      if (closeIcon && isVisible(closeIcon)) await clickWithoutScrollJump(closeIcon);
      else {
        const okClicked = await clickByText(dialog, 'button, span, a', 'ok', true);
        if (!okClicked) await clickByText(dialog, 'button, span, a', 'close', true);
      }
      updateBadge('IRCTC High Load — Retrying safely...', '#e37400');
      continue;
    }

    // Auto-acknowledge harmless single-button informational notices (no inputs, no Yes/No decision)
    const hasInteractiveInput = Boolean(
      dialog.querySelector('input:not([type="hidden"]), select, textarea')
    );
    const dialogButtons = Array.from(dialog.querySelectorAll('button, a[role="button"]')).filter(isVisible);
    const btnLabels = dialogButtons.map((b) => getCleanText(b)).filter(Boolean);
    const hasYesNoChoice = btnLabels.some((t) => /^(yes|no|cancel|proceed)$/i.test(t));
    const isValidationNotice =
      /please enter|invalid|required|mandatory|valid captcha|valid mobile|select gender|enter age/i.test(txt);

    if (!hasInteractiveInput && !hasYesNoChoice && !isValidationNotice && dialogButtons.length === 1 && /^(ok|close|got it)$/i.test(btnLabels[0] || '')) {
      await clickWithoutScrollJump(dialogButtons[0]);
      await sleep(randInt(25, 50));
      continue;
    }

    const healedDialog = await trySystem2VisionSelfHeal({
      stage: 'unexpected-dialog',
      stuckReason: `Unrecognized IRCTC modal: ${txt.slice(0, 140)}`,
      goal: 'Acknowledge or dismiss benign advisory/info popup safely to continue checkout, or wait if human input is required.',
      scopeRoot: dialog
    });
    if (healedDialog) {
      continue;
    }

    foundUnexpectedDialog = txt.slice(0, 120);
  }

  if (foundUnexpectedDialog) {
    if (lastPausedDialogKey !== foundUnexpectedDialog) {
      lastPausedDialogKey = foundUnexpectedDialog;
      beep(1, 780);
      log('Unexpected dialog - waiting for user click.', 'Action needed - Click manually', '#e37400');
    }
    return 'paused';
  }

  lastPausedDialogKey = '';
  return false;
}

// --- Stage 1 Helpers: Station, Arrow-Navigated Calendar Date, Quota ---
function extractIrctcStationCode(rawStr) {
  if (!rawStr) return '';
  const upper = String(rawStr).toUpperCase();
  const matches = Array.from(
    upper.matchAll(/(?:^|[\s\u2013\u2014-])-\s*([A-Z0-9]{1,6})(?=$|[\s(\r\n,|])/g)
  );
  if (matches.length > 0) {
    return matches[matches.length - 1][1];
  }
  const trimmed = upper.trim();
  const parenMatch = trimmed.match(/^([A-Z0-9]{1,6})\s*\(/);
  if (parenMatch) return parenMatch[1];
  return '';
}

function isStationAlreadySelected(input, code) {
  if (!input) return false;
  const target = String(code || '').trim().toUpperCase();
  if (!target) return false;
  const rawVal = (input.value || '').trim();
  if (!rawVal.includes('-')) return false;
  return extractIrctcStationCode(rawVal) === target;
}

function getStationInput(containerSelector, fallbackIndex) {
  let input = document.querySelector(`${containerSelector} input`);
  if (!input) {
    const autoInputs = Array.from(document.querySelectorAll('p-autocomplete input')).filter(isVisible);
    input = autoInputs[fallbackIndex];
  }
  return input && isVisible(input) ? input : null;
}

async function fillStationAutocomplete(containerSelector, fallbackIndex, stationCode) {
  const input = getStationInput(containerSelector, fallbackIndex);
  if (!input) return false;

  const code = (stationCode || '').trim().toUpperCase();
  if (!code) return false;
  if (isStationAlreadySelected(input, code)) return true;

  const hostAuto = input.closest('p-autocomplete');
  const itemSelectors = [
    '.p-autocomplete-panel li',
    '.ui-autocomplete-panel li',
    'ul.p-autocomplete-list li',
    'ul.p-autocomplete-items li',
    'ul.ui-autocomplete-items li',
    'li.p-autocomplete-option',
    'li.p-autocomplete-item',
    'li.ui-autocomplete-list-item',
    '[role="listbox"] [role="option"]',
    '[role="option"]'
  ].join(', ');

  const getScopedStationItems = () => {
    if (hostAuto) {
      const ownItems = Array.from(hostAuto.querySelectorAll(itemSelectors)).filter(
        (el) => isVisible(el) && el.querySelectorAll('li').length === 0
      );
      if (ownItems.length > 0) {
        ownItems.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        return ownItems;
      }
    }

    const inputRect = input.getBoundingClientRect();
    const bodyItems = Array.from(document.querySelectorAll(itemSelectors)).filter((el) => {
      if (!isVisible(el) || el.querySelectorAll('li').length > 0) return false;
      if (el.closest('#journeyQuota, p-dropdown, .p-dropdown-panel, .ui-dropdown-panel')) return false;
      const otherAuto = el.closest('p-autocomplete');
      if (otherAuto && hostAuto && otherAuto !== hostAuto) return false;
      if (suppressCdpForProbe || document.hidden) return true;
      const r = el.getBoundingClientRect();
      return r.top >= inputRect.bottom - 260 && r.top <= inputRect.bottom + 360 && Math.abs(r.left - inputRect.left) < 220;
    });
    bodyItems.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return bodyItems;
  };

  const findExactStationOption = () => {
    const curVal = (input.value || '').trim().toUpperCase();
    if (curVal !== code && extractIrctcStationCode(curVal) !== code) return null;

    const panelItems = getScopedStationItems();
    if (panelItems.length === 0) return null;

    if (panelItems.length >= 6) {
      const firstChar = code[0];
      const unrelatedCount = panelItems.filter(
        (el) => !(el.textContent || el.innerText || '').toUpperCase().includes(firstChar)
      ).length;
      if (unrelatedCount >= 3) {
        return null;
      }
    }

    const exactMatches = panelItems.filter(
      (el) => extractIrctcStationCode(el.textContent || el.innerText || '') === code
    );
    if (exactMatches.length === 0) return null;
    const chosen = exactMatches[0];
    return { item: chosen, index: panelItems.indexOf(chosen) };
  };

  const maxAttempts = suppressCdpForProbe || document.hidden ? 4 : 2;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    scrollIntoViewIfNeeded(input, 16);
    focusElementForBackgroundDom(input);
    if (attempt > 0) {
      if (suppressCdpForProbe || document.hidden) {
        dispatchDirectDomOptionClick(input);
        await sleep(380);
        focusElementForBackgroundDom(input);
      } else {
        await fastFillFocusClick(input);
      }
    }

    const usedTrustedStationType = await typeTextForAutocomplete(input, code, false);
    if (!usedTrustedStationType) {
      focusElementForBackgroundDom(input);
      nudgeAutocompleteEvents(input, code);
    }

    const matchInfo = await fastWaitForMatch(findExactStationOption, 2400, 10);
    if (!matchInfo || !matchInfo.item) continue;

    scrollOptionInsidePanelOnly(matchInfo.item);
    const innerSpan = Array.from(matchInfo.item.querySelectorAll('span, div, strong')).find(
      (c) => isVisible(c) && extractIrctcStationCode(c.textContent || c.innerText || '') === code
    );
    if (isBackgroundProbeDomMode()) {
      dispatchDirectDomOptionClick(matchInfo.item);
      if (!isStationAlreadySelected(input, code) && innerSpan) {
        dispatchDirectDomOptionClick(innerSpan);
      }
    } else {
      await dispatchZeroScrollClick(matchInfo.item);
      if (!isStationAlreadySelected(input, code) && innerSpan && isVisible(innerSpan)) {
        await dispatchZeroScrollClick(innerSpan);
      }
    }

    await fastWaitForMatch(() => (isStationAlreadySelected(input, code) ? true : null), 140, 4);
    if (isStationAlreadySelected(input, code)) {
      blurElementForBackgroundDom(input);
      return true;
    }

    if ((input.value || '').includes('-') && !isStationAlreadySelected(input, code)) {
      setNativeValueOnly(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      continue;
    }

    const retryInfo = findExactStationOption();
    if (retryInfo && retryInfo.item && isVisible(retryInfo.item)) {
      scrollOptionInsidePanelOnly(retryInfo.item);
      if (suppressCdpForProbe || document.hidden) {
        dispatchDirectDomOptionClick(retryInfo.item);
      } else {
        await dispatchZeroScrollClick(retryInfo.item);
      }
      await fastWaitForMatch(() => (isStationAlreadySelected(input, code) ? true : null), 130, 4);
      if (isStationAlreadySelected(input, code)) {
        blurElementForBackgroundDom(input);
        return true;
      }
    }

    const topCheck = findExactStationOption();
    if (topCheck && topCheck.index === 0) {
      await sendTrustedKey(input, 'ArrowDown', 'ArrowDown', 40, true);
      await sleep(8);
      await sendTrustedKey(input, 'Enter', 'Enter', 13, true);
      await fastWaitForMatch(() => (isStationAlreadySelected(input, code) ? true : null), 140, 4);
      if (isStationAlreadySelected(input, code)) {
        blurElementForBackgroundDom(input);
        return true;
      }
    }
  }

  const okFinal = isStationAlreadySelected(input, code);
  if (okFinal) blurElementForBackgroundDom(input);
  return okFinal;
}

function findDateInput() {
  const direct =
    document.querySelector('#jDate input') ||
    document.querySelector('p-calendar[formcontrolname="journeyDate"] input') ||
    document.querySelector('p-calendar input') ||
    document.querySelector('input[placeholder*="DD/MM/YYYY" i]');
  if (direct && isVisible(direct)) return direct;

  return (
    Array.from(document.querySelectorAll('input')).find(
      (inp) => isVisible(inp) && /^\d{2}\/\d{2}\/\d{4}$/.test((inp.value || '').trim())
    ) || null
  );
}

function parseMonthIndex(str) {
  const s = normalize(str);
  if (!s) return -1;
  const fullIdx = FULL_MONTHS.findIndex((m) => s === m || s.includes(m));
  if (fullIdx !== -1) return fullIdx;
  return SHORT_MONTHS.findIndex((m) => s === m || s.startsWith(m));
}

function readCalendarMonthYear(popup) {
  if (!popup) return null;

  const monthEl = popup.querySelector('.ui-datepicker-month, .p-datepicker-month');
  const yearEl = popup.querySelector('.ui-datepicker-year, .p-datepicker-year');
  if (monthEl && yearEl) {
    const mText = monthEl.tagName === 'SELECT' && monthEl.selectedOptions[0] ? monthEl.selectedOptions[0].text : monthEl.textContent;
    const yText = yearEl.tagName === 'SELECT' && yearEl.selectedOptions[0] ? yearEl.selectedOptions[0].text : yearEl.textContent;
    const monthIdx = parseMonthIndex(mText);
    const year = parseInt((yText || '').trim(), 10);
    if (monthIdx !== -1 && year >= 2020) {
      return { monthIdx, year, total: year * 12 + monthIdx, label: `${FULL_MONTHS[monthIdx]} ${year}` };
    }
  }

  const titleNode =
    popup.querySelector('.ui-datepicker-title, .p-datepicker-title, .ui-datepicker-header, .p-datepicker-header') || popup;
  const spaced = getSpacedText(titleNode);
  const m = spaced.match(MONTH_YEAR_RE) || (popup.textContent || '').match(MONTH_YEAR_RE);
  if (m) {
    const monthIdx = FULL_MONTHS.indexOf(m[1].toLowerCase());
    const year = parseInt(m[2], 10);
    if (monthIdx !== -1 && year >= 2020) {
      return { monthIdx, year, total: year * 12 + monthIdx, label: `${FULL_MONTHS[monthIdx]} ${year}` };
    }
  }

  return null;
}

function findCalendarPopup() {
  const popupSelectors = [
    '#jDate .ui-datepicker',
    '#jDate .p-datepicker',
    'p-calendar .ui-datepicker',
    'p-calendar .p-datepicker',
    '.ui-datepicker',
    '.p-datepicker',
    '.datepicker',
    'ngb-datepicker',
    'mat-datepicker-content',
    'div[class*="datepicker"]'
  ].join(', ');

  const known = Array.from(document.querySelectorAll(popupSelectors)).find(
    (el) => isVisible(el) && readCalendarMonthYear(el) !== null
  );
  if (known) return known;

  const tables = Array.from(document.querySelectorAll('table')).filter((tbl) => {
    if (!isVisible(tbl)) return false;
    const t = getSpacedText(tbl);
    return t.includes('su') && t.includes('mo') && t.includes('tu') && t.includes('15');
  });

  for (const tbl of tables) {
    let curr = tbl.parentElement;
    for (let depth = 0; depth < 5 && curr && curr !== document.body; depth++) {
      if (readCalendarMonthYear(curr) !== null) return curr;
      curr = curr.parentElement;
    }
  }

  return null;
}

async function openCalendarPopup(dateInput) {
  let popup = findCalendarPopup();
  if (popup) return popup;

  if (document.activeElement && document.activeElement !== dateInput) {
    blurElementForBackgroundDom(document.activeElement);
  }

  if (isBackgroundProbeDomMode()) {
    focusElementForBackgroundDom(dateInput);
    dispatchDirectDomOptionClick(dateInput);
    popup = await fastWaitForMatch(findCalendarPopup, 900, 10);
    if (popup) return popup;
  } else {
    await fastFillFocusClick(dateInput);
    popup = await fastWaitForMatch(findCalendarPopup, 1200, 10);
    if (popup) return popup;
    dispatchDirectDomOptionClick(dateInput);
    popup = await fastWaitForMatch(findCalendarPopup, 500, 10);
    if (popup) return popup;
  }

  const fallbackTarget =
    document.querySelector('#jDate .ui-datepicker-trigger, #jDate .p-datepicker-trigger') ||
    dateInput.closest('.ui-calendar, .p-calendar') ||
    dateInput.parentElement;

  if (fallbackTarget && isVisible(fallbackTarget)) {
    dispatchDirectDomOptionClick(fallbackTarget);
    popup = await fastWaitForMatch(findCalendarPopup, 900, 10);
  }

  return popup;
}

function findCalendarNavButton(popup, direction) {
  const btnSelectors =
    direction === 'next'
      ? '.ui-datepicker-next, .p-datepicker-next, .p-datepicker-next-button, [data-pc-section="nextbutton"], button[aria-label*="Next" i], a[aria-label*="Next" i]'
      : '.ui-datepicker-prev, .p-datepicker-prev, .p-datepicker-prev-button, [data-pc-section="previousbutton"], button[aria-label*="Prev" i], a[aria-label*="Prev" i]';

  const directBtn = Array.from(popup.querySelectorAll(btnSelectors)).find(isVisible);
  if (directBtn) return directBtn;

  const iconSelectors =
    direction === 'next'
      ? '.ui-datepicker-next-icon, .p-datepicker-next-icon, .pi-chevron-right, .pi-angle-right, .fa-chevron-right, .fa-angle-right, chevronrighticon'
      : '.ui-datepicker-prev-icon, .p-datepicker-prev-icon, .pi-chevron-left, .pi-angle-left, .fa-chevron-left, .fa-angle-left, chevronlefticon';

  const iconEl = Array.from(popup.querySelectorAll(iconSelectors)).find(isVisible);
  if (iconEl) return iconEl.closest('a, button, [role="button"]') || iconEl;

  const header = popup.querySelector('.ui-datepicker-header, .p-datepicker-header') || popup;
  const popupRect = popup.getBoundingClientRect();
  const midX = popupRect.left + popupRect.width / 2;

  const candidates = Array.from(header.querySelectorAll('a, button, [role="button"], span, i, svg'))
    .filter((el) => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.width > 70 || r.height === 0 || r.height > 70) return false;
      if (r.top > popupRect.top + 70) return false;
      return direction === 'next' ? r.left > midX + 20 : r.right < midX - 20;
    })
    .sort((a, b) => {
      const aBtn = a.matches('a, button, [role="button"]') ? 0 : 1;
      const bBtn = b.matches('a, button, [role="button"]') ? 0 : 1;
      if (aBtn !== bBtn) return aBtn - bBtn;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });

  return candidates[0] || null;
}

function getCellDayText(cell) {
  const clone = cell.cloneNode(true);
  Array.from(clone.querySelectorAll('.p-ink')).forEach((n) => n.remove());
  return (clone.textContent || '').trim();
}

function isCalendarCellDisabled(td) {
  const inner = td.querySelector('a, button, span:not(.p-ink)');
  const cls = `${td.className || ''} ${inner ? inner.className || '' : ''}`;
  if (/other-month|outside|disabled|ui-state-disabled|p-disabled|muted|inactive|prev-month|next-month/i.test(cls)) {
    return true;
  }
  if (td.disabled || (inner && inner.disabled)) return true;
  if (td.getAttribute('aria-disabled') === 'true' || (inner && inner.getAttribute('aria-disabled') === 'true')) {
    return true;
  }
  const target = inner || td;
  const st = window.getComputedStyle(target);
  if (st.pointerEvents === 'none' || st.cursor === 'not-allowed') return true;
  if (parseFloat(st.opacity) < 0.65 || parseFloat(window.getComputedStyle(td).opacity) < 0.65) return true;
  return false;
}

async function clickCalendarDay(popup, targetDay, useTrustedFallback = false) {
  const dayStr = String(targetDay);
  const allCells = Array.from(popup.querySelectorAll('tbody td, [role="gridcell"]')).filter(isVisible);
  const calendarUsesAnchors = allCells.some((td) => !!td.querySelector('a'));

  let matchingCells = allCells.filter((td) => {
    if (getCellDayText(td) !== dayStr) return false;
    if (isCalendarCellDisabled(td)) return false;
    if (calendarUsesAnchors && !td.querySelector('a')) return false;
    return true;
  });

  if (matchingCells.length === 0) {
    matchingCells = allCells.filter((td) => getCellDayText(td) === dayStr && !isCalendarCellDisabled(td));
  }
  if (matchingCells.length === 0) return false;

  matchingCells.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    if (Math.abs(ra.top - rb.top) > 8) return ra.top - rb.top;
    return ra.left - rb.left;
  });

  const chosenTd = targetDay <= 15 ? matchingCells[0] : matchingCells[matchingCells.length - 1];
  const clickTarget =
    chosenTd.querySelector('a') ||
    chosenTd.querySelector('button') ||
    chosenTd.querySelector('span:not(.p-ink)') ||
    chosenTd;

  if (isBackgroundProbeDomMode()) {
    dispatchDirectDomOptionClick(clickTarget);
  } else {
    await fastFillClick(clickTarget);
  }
  return true;
}

async function tryDirectTypeTravelDate(dateInput, target) {
  if (!dateInput || !target) return false;
  try {
    focusElementForBackgroundDom(dateInput);
    await typeTextForAutocomplete(dateInput, target.formatted, false);
    await sendTrustedKey(dateInput, 'Enter', 'Enter', 13, true);
    dateInput.dispatchEvent(new Event('change', { bubbles: true }));
    blurElementForBackgroundDom(dateInput);
    await sleep(25);
    return isSameInputDate(dateInput.value, target);
  } catch (_) {
    return false;
  }
}

async function fillTravelDate(ddmmyyyy) {
  const target = parseTargetDate(ddmmyyyy);
  if (!target) return false;

  const dateInput = findDateInput();
  if (!dateInput) return false;

  if (isSameInputDate(dateInput.value, target) && !findCalendarPopup()) return true;

  let popup = await openCalendarPopup(dateInput);
  if (!popup) {
    return tryDirectTypeTravelDate(dateInput, target);
  }

  const targetTotal = target.year * 12 + target.monthIdx;

  for (let step = 0; step < 18; step++) {
    popup = findCalendarPopup();
    if (!popup) {
      popup = await openCalendarPopup(dateInput);
      if (!popup) return tryDirectTypeTravelDate(dateInput, target);
    }

    const info = readCalendarMonthYear(popup);
    if (!info) return tryDirectTypeTravelDate(dateInput, target);
    if (info.total === targetTotal) break;

    const dir = targetTotal > info.total ? 'next' : 'prev';
    const navBtn = findCalendarNavButton(popup, dir);
    if (!navBtn) return tryDirectTypeTravelDate(dateInput, target);

    const prevTotal = info.total;
    if (suppressCdpForProbe || document.hidden) {
      dispatchDirectDomOptionClick(navBtn);
    } else {
      await dispatchZeroScrollClick(navBtn);
    }

    let advanced = await fastWaitForMatch(() => {
      const p = findCalendarPopup();
      const updated = readCalendarMonthYear(p);
      return updated && updated.total !== prevTotal ? updated : null;
    }, 950, 8);

    if (!advanced) {
      const innerIcon = navBtn.querySelector('span, i, svg');
      if (innerIcon && isVisible(innerIcon)) dispatchDirectDomOptionClick(innerIcon);
      else navBtn.click();

      advanced = await fastWaitForMatch(() => {
        const p = findCalendarPopup();
        const updated = readCalendarMonthYear(p);
        return updated && updated.total !== prevTotal ? updated : null;
      }, 950, 8);

      if (!advanced) return tryDirectTypeTravelDate(dateInput, target);
    }
  }

  popup = findCalendarPopup();
  const finalInfo = readCalendarMonthYear(popup);
  if (!popup || !finalInfo || finalInfo.monthIdx !== target.monthIdx || finalInfo.year !== target.year) {
    return tryDirectTypeTravelDate(dateInput, target);
  }

  if (!(await clickCalendarDay(popup, target.day, false))) {
    return tryDirectTypeTravelDate(dateInput, target);
  }

  let updated = await fastWaitForMatch(() => isSameInputDate(dateInput.value, target), 1100, 8);
  if (!updated) {
    const retryPopup = findCalendarPopup() || (await openCalendarPopup(dateInput));
    if (retryPopup) {
      await clickCalendarDay(retryPopup, target.day, true);
      updated = await fastWaitForMatch(() => isSameInputDate(dateInput.value, target), 900, 8);
    }
  }

  if (!isSameInputDate(dateInput.value, target)) {
    return tryDirectTypeTravelDate(dateInput, target);
  }
  return true;
}

function findQuotaDropdown() {
  const direct =
    document.querySelector('#journeyQuota') ||
    document.querySelector('p-dropdown[formcontrolname="journeyQuota"]');
  if (direct && isVisible(direct)) return direct;

  return (
    Array.from(document.querySelectorAll('p-dropdown')).find((dd) => {
      if (!isVisible(dd)) return false;
      const lbl = normalize((dd.querySelector('.ui-dropdown-label, .p-dropdown-label') || dd).textContent);
      return /\b(general|tatkal|ladies|lower berth|sr\.?\s*citizen|duty pass|divyaang)\b/i.test(lbl);
    }) || null
  );
}

async function selectQuota(quotaName) {
  if (!quotaName) return true;
  const target = normalize(quotaName);
  const quotaWrap = findQuotaDropdown();
  if (!quotaWrap) return false;

  const labelEl = quotaWrap.querySelector('.ui-dropdown-label, .p-dropdown-label') || quotaWrap;
  if (normalize(labelEl.textContent) === target) return true;

  const findQuotaOpt = () => {
    const items = Array.from(
      document.querySelectorAll('li.ui-dropdown-item, li.p-dropdown-item, p-dropdownitem li, [role="option"]')
    ).filter(isVisible);
    return (
      items.find((li) => normalize(li.textContent) === target) ||
      items.find((li) => normalize(li.textContent).includes(target))
    );
  };

  const trigger = quotaWrap.querySelector('.ui-dropdown, .p-dropdown, [role="button"]') || quotaWrap;
  let option = null;
  if (isBackgroundProbeDomMode()) {
    dispatchDirectDomOptionClick(trigger);
    option = await fastWaitForMatch(findQuotaOpt, 900, 8);
  } else {
    await fastFillClick(trigger);
    option = await fastWaitForMatch(findQuotaOpt, 1200, 4);
    if (!option) {
      dispatchDirectDomOptionClick(trigger);
      option = await fastWaitForMatch(findQuotaOpt, 260, 4);
    }
  }

  if (option) {
    if (isBackgroundProbeDomMode()) {
      dispatchDirectDomOptionClick(option);
    } else {
      await dispatchZeroScrollClick(option);
    }
    const doneFast = await fastWaitForMatch(() => (normalize(labelEl.textContent) === target ? true : null), 80, 4);
    if (!doneFast && isVisible(option)) {
      dispatchDirectDomOptionClick(option);
      await fastWaitForMatch(() => (normalize(labelEl.textContent) === target ? true : null), 80, 4);
    }
    return true;
  }
  return false;
}

// --- Stage 2/3 Helpers: Modify Search, Re-Search, Train Card, Class, Date Box, Book Now ---
function findModifySearchBtn() {
  const candidates = Array.from(
    document.querySelectorAll('button, a, div[role="button"], span[role="button"], input[type="submit"], input[type="button"]')
  ).filter((el) => {
    if (!isVisible(el)) return false;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    const txt = normalize(el.value || getCleanText(el));
    return txt === 'modify search' || (txt.includes('modify search') && txt.length < 25);
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aBtn = a.tagName === 'BUTTON' ? 0 : 1;
    const bBtn = b.tagName === 'BUTTON' ? 0 : 1;
    return aBtn !== bBtn ? aBtn - bBtn : getCleanText(a).length - getCleanText(b).length;
  });

  return candidates[0];
}

async function applyUpdatedSearchOnTrainList(plan, targetDate) {
  const fromInp = getStationInput('#origin', 0);
  const toInp = getStationInput('#destination', 1);
  const dateInp = findDateInput();
  const quotaWrap = findQuotaDropdown();
  const modifyBtn = findModifySearchBtn();

  // Fast 0ms check BEFORE scrolling or sleeping: if search criteria already match, skip immediately!
  if (dateInp && modifyBtn) {
    const fromChangedFast = Boolean(fromInp && !isStationAlreadySelected(fromInp, plan.fromStation));
    const toChangedFast = Boolean(toInp && !isStationAlreadySelected(toInp, plan.toStation));
    const dateChangedFast = !isSameInputDate(dateInp.value, targetDate);
    const currQuotaFast = quotaWrap
      ? normalize((quotaWrap.querySelector('.ui-dropdown-label, .p-dropdown-label') || quotaWrap).textContent)
      : '';
    const quotaChangedFast = Boolean(quotaWrap && plan.quota && currQuotaFast !== normalize(plan.quota));

    if (!fromChangedFast && !toChangedFast && !dateChangedFast && !quotaChangedFast) {
      state.needsReSearch = false;
      triedBackupClass = false;
      chrome.storage.local.set({ needsReSearch: false });
      return false;
    }
  }

  await dismissVisibleErrorToasts();
  window.scrollTo({ top: 0, behavior: 'instant' });
  await sleep(randInt(25, 45));

  const fromInpLive = getStationInput('#origin', 0);
  const toInpLive = getStationInput('#destination', 1);
  const dateInpLive = findDateInput();
  const quotaWrapLive = findQuotaDropdown();
  const modifyBtnLive = findModifySearchBtn();

  if (!dateInpLive || !modifyBtnLive) {
    const homeLink =
      Array.from(document.querySelectorAll('a, button')).find((el) => {
        if (!isVisible(el)) return false;
        const href = el.getAttribute('href') || '';
        return href.includes('/train-search') || !!el.querySelector('.fa-home, .pi-home');
      }) || null;

    state.needsReSearch = false;
    needsClassRefresh = true;
    triedBackupClass = false;
    await chrome.storage.local.set({ needsReSearch: false });

    if (homeLink) {
      updateBadge('Returning to Search with new details...', '#1a73e8');
      await clickWithoutScrollJump(homeLink);
      return true;
    }
    return false;
  }

  const fromChanged = Boolean(fromInpLive && !isStationAlreadySelected(fromInpLive, plan.fromStation));
  const toChanged = Boolean(toInpLive && !isStationAlreadySelected(toInpLive, plan.toStation));
  const dateChanged = !isSameInputDate(dateInpLive.value, targetDate);
  const currentQuota = quotaWrapLive
    ? normalize((quotaWrapLive.querySelector('.ui-dropdown-label, .p-dropdown-label') || quotaWrapLive).textContent)
    : '';
  const quotaChanged = Boolean(quotaWrapLive && plan.quota && currentQuota !== normalize(plan.quota));

  if (!fromChanged && !toChanged && !dateChanged && !quotaChanged) {
    state.needsReSearch = false;
    triedBackupClass = false;
    chrome.storage.local.set({ needsReSearch: false });
    return false;
  }

  updateBadge('Updating search with new details...', '#1a73e8');

  let ok = true;
  if (fromChanged) ok = (await fillStationAutocomplete('#origin', 0, plan.fromStation)) && ok;
  if (toChanged) ok = (await fillStationAutocomplete('#destination', 1, plan.toStation)) && ok;
  if (quotaChanged) ok = (await selectQuota(plan.quota)) && ok;
  const dateInpAfterQuota = findDateInput();
  if (dateChanged || (dateInpAfterQuota && !isSameInputDate(dateInpAfterQuota.value, targetDate))) {
    ok = (await fillTravelDate(plan.travelDate)) && ok;
  }

  if (!ok) {
    await sleep(randInt(120, 200));
    return true;
  }

  const freshModifyBtn = findModifySearchBtn();
  if (freshModifyBtn) {
    state.needsReSearch = false;
    await chrome.storage.local.set({ needsReSearch: false });
    resetStageCounters();
    needsClassRefresh = true;
    await humanClick(freshModifyBtn, { scrollMode: 'ifNeeded', holdMin: 16, holdMax: 32, skipApproachMove: false });
    updateBadge('Searching updated trains...', '#1a73e8');

    await sleep(randInt(120, 180));
    const spinStart = Date.now();
    while (isLoadingOverlayVisible() && Date.now() - spinStart < 10500) {
      await sleep(25);
    }
    await sleep(randInt(80, 140));
    return true;
  }

  return false;
}

function hasTrainListSearchMismatch(plan, targetDate) {
  if (!plan || !targetDate || !findModifySearchBtn() || isLoadingOverlayVisible()) return false;
  if (isTatkalQuota(plan.quota) || isArpMode(plan)) {
    const cfg = getTimedRushConfig(plan);
    const clk = getDeviceTimeInfo();
    // Never interrupt the Modify Search warmup countdown or exact OPENING HIT window
    if ((rushSawPreOpen && !rushFinalHitDone) || Math.abs(clk.secFloat - cfg.openSec) <= 12) {
      return false;
    }
  }
  const fromInp = getStationInput('#origin', 0);
  const toInp = getStationInput('#destination', 1);
  const dateInp = findDateInput();
  const quotaWrap = findQuotaDropdown();

  const fromVal = fromInp ? (fromInp.value || '').trim() : '';
  const toVal = toInp ? (toInp.value || '').trim() : '';
  const dateVal = dateInp ? (dateInp.value || '').trim() : '';

  const fromMismatch = Boolean(fromInp && fromVal.length > 0 && plan.fromStation && !isStationAlreadySelected(fromInp, plan.fromStation));
  const toMismatch = Boolean(toInp && toVal.length > 0 && plan.toStation && !isStationAlreadySelected(toInp, plan.toStation));
  const dateMismatch = Boolean(dateInp && dateVal.length >= 8 && !isSameInputDate(dateVal, targetDate));
  const currentQuota = quotaWrap
    ? normalize((quotaWrap.querySelector('.ui-dropdown-label, .p-dropdown-label') || quotaWrap).textContent)
    : '';
  const quotaMismatch = Boolean(quotaWrap && plan.quota && currentQuota && currentQuota !== normalize(plan.quota));
  return fromMismatch || toMismatch || dateMismatch || quotaMismatch;
}

function findTargetTrainCard(trainNumber) {
  const num = String(trainNumber || '').trim();
  const cards = Array.from(document.querySelectorAll('app-train-avl-enq'));
  return (
    cards.find((c) => c.textContent.includes(`(${num})`)) ||
    cards.find((c) => c.textContent.includes(num)) ||
    null
  );
}

const TRAIN_DATE_BOX_STATUS_RE =
  /(?:^|[^a-z]|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))(available|curr_avbl|avbl|avl|rac|wl|pqwl|rlwl|gnwl|tqwl|swl|regret|not\s*available|train\s*departed|chart\s*prepared|cancelled)/i;
const TRAIN_DATE_BOX_DATE_RE =
  /\b\d{1,2}[\s\-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:\b|(?=[a-z]))/i;

function isValidDateBoxText(txt) {
  if (!txt || txt.length > 84) return false;
  if (
    txt.includes('refresh') ||
    txt.includes('|') ||
    txt.includes('book now') ||
    txt.includes('other dates') ||
    txt.includes('updated') ||
    txt.includes('please check') ||
    txt.includes('train schedule')
  ) {
    return false;
  }
  return TRAIN_DATE_BOX_DATE_RE.test(txt) && TRAIN_DATE_BOX_STATUS_RE.test(txt);
}

function findTrainDateBoxes(card) {
  if (!card) return [];

  // Fast Path 1: check IRCTC's native `.pre-avl` tiles first using zero-reflow getSpacedText (preserves spaces between child divs!)
  const fastTiles = [];
  for (const el of card.querySelectorAll('.pre-avl')) {
    const txt = getSpacedText(el);
    if (!isValidDateBoxText(txt)) continue;
    if (!isVisible(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width >= 25 && rect.width <= 300 && rect.height >= 20 && rect.height <= 165) {
      fastTiles.push(el);
    }
  }
  if (fastTiles.length > 0) return fastTiles;

  // Fallback Path 2: pre-filter by length + zero-reflow getSpacedText BEFORE calling isVisible / getBoundingClientRect
  const candidates = [];
  for (const el of card.querySelectorAll('td, li, button, [role="button"], div')) {
    const raw = el.textContent;
    if (!raw || raw.length > 105) continue;
    const txt = getSpacedText(el);
    if (!isValidDateBoxText(txt)) continue;
    if (!isVisible(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 25 || rect.width > 300 || rect.height < 20 || rect.height > 165) continue;
    candidates.push(el);
  }

  const leafTiles = candidates.filter((el) => !candidates.some((other) => other !== el && el.contains(other)));
  const resolved = [];
  for (const tile of leafTiles) {
    const preAvl = tile.closest('.pre-avl');
    const target = preAvl && card.contains(preAvl) ? preAvl : tile;
    if (!resolved.includes(target)) resolved.push(target);
  }
  return resolved;
}

function findMatchingDateBox(card, targetDate) {
  if (!targetDate) return null;
  const boxes = findTrainDateBoxes(card);
  return (
    boxes.find((box) => {
      const txt = getSpacedText(box);
      return targetDate.dateRegex.test(txt) || targetDate.variants.some((v) => txt.includes(v));
    }) || null
  );
}

function isDateBoxEnabled(box) {
  const target = box.closest('.pre-avl, button, td') || box;
  const cls = `${box.className || ''} ${target.className || ''}`;
  if (/disabled|inactive|ui-state-disabled|p-disabled/i.test(cls)) return false;
  if (box.disabled || target.disabled) return false;
  if (box.getAttribute('aria-disabled') === 'true' || target.getAttribute('aria-disabled') === 'true') return false;
  if (getUnavailableBoxReason(box)) return false;
  const st = window.getComputedStyle(target);
  if (st.pointerEvents === 'none' || st.cursor === 'not-allowed') return false;
  return true;
}

function findEnabledBookNowBtn(card) {
  for (const b of card.querySelectorAll('button')) {
    const raw = b.textContent;
    if (!raw || !/book\s*now/i.test(raw)) continue;
    if (b.disabled || b.getAttribute('aria-disabled') === 'true') continue;
    if (/disable/i.test(b.className || '')) continue;
    if (!isVisible(b)) continue;
    const st = window.getComputedStyle(b);
    if (st.pointerEvents === 'none' || st.cursor === 'not-allowed') continue;
    return b;
  }
  return null;
}

function snapshotCardDateBoxes(card) {
  if (!card) return '';
  return findTrainDateBoxes(card)
    .map((b) => getSpacedText(b))
    .join('|');
}

function hasCardInlineLoaderOrActiveTab(card, clickTarget, beforeClassName) {
  if (isLoadingOverlayVisible()) return true;
  if (card && card.querySelector('.fa-spinner, .pi-spin, .spinner-border, p-progressspinner')) return true;
  if (clickTarget && clickTarget.className !== beforeClassName) return true;
  return false;
}

async function clickClassTab(card, travelClass, avoidJump = false) {
  const code = normalize(travelClass);
  const needle = `(${code})`;
  const scoredTabs = [];

  // Pre-filter with zero-reflow textContent before checking visibility/styles!
  for (const el of card.querySelectorAll('strong, span, a, div, td, li, button')) {
    const raw = el.textContent;
    if (!raw || raw.length > 56) continue;
    const t = getSpacedText(el);
    if (!t || t.length >= 40 || (!t.includes(needle) && t !== code)) continue;
    if (!isVisible(el)) continue;
    if (window.getComputedStyle(el).pointerEvents === 'none') continue;
    scoredTabs.push({ el, len: t.length });
  }

  if (scoredTabs.length === 0) return false;
  scoredTabs.sort((a, b) => a.len - b.len);

  const primaryTab = scoredTabs[0].el;
  const beforeSnap = snapshotCardDateBoxes(card);
  scrollIntoViewIfNeeded(card, avoidJump ? 0 : 16);

  const tabTile = primaryTab.closest('.pre-avl, li, td');
  const clickTarget =
    tabTile && card.contains(tabTile) && getSpacedText(tabTile).length < 44 ? tabTile : primaryTab;
  const beforeCls = clickTarget.className || '';

  // Live checkout: real hardware CDP click (isTrusted: true); background probe keeps DOM click
  if (isBackgroundProbeDomMode()) {
    dispatchDirectDomOptionClick(clickTarget);
  } else {
    await instantTrustedSubmitClick(clickTarget);
    const reacted = await fastWaitForMatch(
      () =>
        hasCardInlineLoaderOrActiveTab(card, clickTarget, beforeCls) || snapshotCardDateBoxes(card) !== beforeSnap
          ? true
          : null,
      65,
      4
    );
    if (!reacted && isVisible(clickTarget)) {
      dispatchDirectDomOptionClick(clickTarget);
    }
  }
  return true;
}

async function waitForDateBoxAfterClassClick(
  card,
  targetDate,
  boxTimeoutMs = 420,
  abortAtSecFloat = null,
  hadPreExistingBoxes = false
) {
  if (hadPreExistingBoxes) {
    await sleep(6);
  }

  // MutationObserver-backed wait: wakes in <0.2ms the instant IRCTC clears the spinner and renders the target date box!
  const waitBudget = isLoadingOverlayVisible() ? Math.max(boxTimeoutMs, 9500) : boxTimeoutMs;
  const result = await fastWaitForMatch(
    () => {
      if (abortAtSecFloat !== null && getDeviceTimeInfo().secFloat >= abortAtSecFloat) {
        return { aborted: true };
      }
      if (isLoadingOverlayVisible()) return null;
      const box = findMatchingDateBox(card, targetDate);
      return box ? { box } : null;
    },
    waitBudget,
    12
  );

  if (result && result.aborted) return null;
  return (result && result.box) || findMatchingDateBox(card, targetDate);
}

async function submitBookNowBtnInstant(bookBtn) {
  if (!bookBtn) return false;
  completedSteps.add('train-booked');
  stageSubmitSawActivity = false;
  trainBookedAt = Date.now();
  sawRetryableSubmitError = false;
  inFlightHoldUntil = Date.now() + 8000;
  log('Clicking Book Now...', 'Submitted Book Now — Waiting for Passenger Page...');
  await instantTrustedSubmitClick(bookBtn);
  return true;
}

async function trySelectBoxAndBookNow(card, matchedBox, targetDate, bookWaitMs = 420) {
  if (!matchedBox || !isDateBoxEnabled(matchedBox)) return false;

  lastDateBoxClickTime = Date.now();
  // Frame the train card once so BOTH the small date box AND Book Now button are inside the viewport (0ms scroll delay!)
  const rawBookNow = Array.from(card.querySelectorAll('button')).find((b) => /book\s*now/i.test(b.textContent || ''));
  if (rawBookNow) {
    const br = rawBookNow.getBoundingClientRect();
    const mr = matchedBox.getBoundingClientRect();
    if (mr.top < 0 || br.bottom > window.innerHeight || mr.bottom > window.innerHeight) {
      scrollIntoViewIfNeeded(card, 12);
    }
  } else {
    scrollIntoViewIfNeeded(matchedBox, 12);
  }

  // 1. Real hardware CDP click (isTrusted: true) on the target date box + scoped MutationObserver wakeup
  await instantTrustedSubmitClick(matchedBox);
  let bookBtn =
    findEnabledBookNowBtn(card) ||
    (await fastWaitForMatch(() => findEnabledBookNowBtn(card), Math.min(110, bookWaitMs), 4, card));

  if (!bookBtn && isVisible(matchedBox)) {
    const tdHost = matchedBox.closest('td.link, td');
    if (tdHost && tdHost !== matchedBox && isVisible(tdHost)) {
      await instantTrustedSubmitClick(tdHost);
      bookBtn = await fastWaitForMatch(
        () => findEnabledBookNowBtn(card),
        Math.min(120, Math.max(40, bookWaitMs - 110)),
        4,
        card
      );
    }
  }

  // 2. Last-resort fallback only if CDP click did not enable Book Now
  if (!bookBtn && isVisible(matchedBox)) {
    dispatchDirectDomOptionClick(matchedBox);
    bookBtn = await fastWaitForMatch(() => findEnabledBookNowBtn(card), Math.max(40, bookWaitMs - 230), 4, card);
  }

  log(`Selected date box: ${getSpacedText(matchedBox)}`, `Selected ${targetDate.variants[0].toUpperCase()}`);

  if (bookBtn) {
    return submitBookNowBtnInstant(bookBtn);
  }

  return false;
}

async function handleTimedRushTrainList(plan, targetDate) {
  const config = getTimedRushConfig(plan);
  const clock = getDeviceTimeInfo();
  const openTriggerSec = config.openSec + rushOpenOffsetSec;
  const card = findTargetTrainCard(plan.trainNumber);
  const activeClass = getActiveTravelClass(plan);

  if (card && !needsClassRefresh) {
    const readyBookBtn = findEnabledBookNowBtn(card);
    if (readyBookBtn) {
      await submitBookNowBtnInstant(readyBookBtn);
      return;
    }
  }

  if (clock.secFloat < openTriggerSec) {
    rushSawPreOpen = true;
    rushConsecutiveUnavailable = 0;
    const secsToOpen = openTriggerSec - clock.secFloat;

    if (!lastModifySearchTime) {
      lastModifySearchTime = Date.now();
      nextKeepAliveDelayMs = rollKeepAliveIntervalMs(secsToOpen);
    } else if (secsToOpen <= 90 && nextKeepAliveDelayMs > 11200) {
      nextKeepAliveDelayMs = randInt(9400, 10800);
    }

    if (config.checkClassPreOpen && !rushCheckedClassAfterHit && secsToOpen > 3.0) {
      if (card) {
        rushCheckedClassAfterHit = true;
        const hadBoxesBefore = findTrainDateBoxes(card).length > 0;
        if (await clickClassTab(card, activeClass, true)) {
          lastClassClickTime = Date.now();
          updateBadge(`Pre-open ${activeClass} (${clock.formatted})`, '#137333');
          const preBox = await waitForDateBoxAfterClassClick(card, targetDate, 380, openTriggerSec, hadBoxesBefore);
          if (preBox && isDateBoxEnabled(preBox)) {
            if (await trySelectBoxAndBookNow(card, preBox, targetDate, 380)) return;
          }
        }
        return;
      }
    }

    if (clock.secInt <= config.cutoffSec) {
      const elapsedMs = Date.now() - lastModifySearchTime;
      if (elapsedMs >= nextKeepAliveDelayMs) {
        const modifyBtn = findModifySearchBtn();
        if (modifyBtn) {
          lastModifySearchTime = Date.now();
          nextKeepAliveDelayMs = rollKeepAliveIntervalMs(secsToOpen);
          rushCheckedClassAfterHit = false;
          await humanClick(modifyBtn, { scrollMode: 'ifNeeded', holdMin: 16, holdMax: 32, skipApproachMove: false });
          updateBadge(`${config.label} Warmup (${clock.formatted})`, '#1a73e8');
        }
        return;
      }

      const nextInSec = Math.max(1, Math.ceil((nextKeepAliveDelayMs - elapsedMs) / 1000));
      updateBadge(`${config.label} (${clock.formatted}) | Next: ${nextInSec}s`, '#1a73e8');
      return;
    }

    const secToOpenInt = Math.max(1, Math.ceil(secsToOpen));
    updateBadge(`${config.label} Hit at ${config.openLabel} in ${secToOpenInt}s...`, '#e37400');
    return;
  }

  if (rushSawPreOpen && !rushFinalHitDone) {
    const modifyBtn = findModifySearchBtn();
    if (modifyBtn) {
      rushFinalHitDone = true;
      lastModifySearchTime = Date.now();
      lastClassClickTime = 0;
      needsClassRefresh = true;
      await instantTrustedSubmitClick(modifyBtn);
      beep(1, 980);
      updateBadge(`OPENING HIT (${clock.formatted})!`, '#137333');
      const loaderStarted = await fastWaitForMatch(
        () => (isLoadingOverlayVisible() || isActionControlDisabledOrBusy(modifyBtn) ? true : null),
        55,
        3
      );
      if (!loaderStarted && isVisible(modifyBtn) && !isActionControlDisabledOrBusy(modifyBtn)) {
        await fastFillClick(modifyBtn);
      }
      return;
    }
    rushFinalHitDone = true;
  }

  if (rushFinalHitDone && Date.now() - lastModifySearchTime < 25) return;

  if (!card) {
    if (Date.now() - lastAutoReSearchCheckAt > 4500 && hasTrainListSearchMismatch(plan, targetDate)) {
      lastAutoReSearchCheckAt = Date.now();
      await applyUpdatedSearchOnTrainList(plan, targetDate);
      return;
    }
    updateBadge(`Finding Train ${plan.trainNumber}...`, '#1a73e8');
    return;
  }

  if (isLoadingOverlayVisible()) {
    updateBadge(`Waiting for IRCTC (${activeClass})...`, '#1a73e8');
    return;
  }

  let matchedBox = !needsClassRefresh ? findMatchingDateBox(card, targetDate) : null;

  if (!needsClassRefresh && matchedBox && isDateBoxEnabled(matchedBox)) {
    rushConsecutiveUnavailable = 0;
    if (!(await trySelectBoxAndBookNow(card, matchedBox, targetDate, 850))) needsClassRefresh = true;
    return;
  }

  if (Date.now() - lastClassClickTime < nextRushClassDelayMs) return;

  const hadBoxesBefore = findTrainDateBoxes(card).length > 0;
  const clickedClass = await clickClassTab(card, activeClass, true);
  if (!clickedClass) {
    if (canFallbackToBackupClass(plan)) {
      switchToBackupClass(plan, 'not on train');
    } else {
      await pauseForJourneyCheck(plan, 'unavailable', `${activeClass} CLASS NOT ON TRAIN`);
    }
    return;
  }

  lastClassClickTime = Date.now();
  nextRushClassDelayMs = rollPostOpenClassIntervalMs();
  needsClassRefresh = false;
  rushClassAttempts++;
  const classTag = triedBackupClass ? `Backup ${activeClass}` : activeClass;
  updateBadge(`Checking ${classTag} (#${rushClassAttempts})...`, '#137333');

  matchedBox = await waitForDateBoxAfterClassClick(card, targetDate, 2600, null, hadBoxesBefore);
  if (matchedBox && isDateBoxEnabled(matchedBox)) {
    rushConsecutiveUnavailable = 0;
    if (!(await trySelectBoxAndBookNow(card, matchedBox, targetDate, 850))) needsClassRefresh = true;
    return;
  }

  const unavail = getUnavailableBoxReason(matchedBox) || getCardInlineUnavailableReason(card);
  const secsSinceOpen = getDeviceTimeInfo().secFloat - config.openSec;
  const isFinalPostOpenState =
    (unavail === 'REGRET' && secsSinceOpen >= 6) ||
    ((unavail === 'TRAIN CANCELLED' || unavail === 'TRAIN DEPARTED') && secsSinceOpen >= 5) ||
    (unavail && unavail !== 'REGRET' && secsSinceOpen >= 150);

  if (isFinalPostOpenState) {
    rushConsecutiveUnavailable++;
    const requiredStrikes = unavail === 'REGRET' ? 2 : 4;
    if (rushConsecutiveUnavailable >= requiredStrikes) {
      if (isClassSpecificUnavailability(unavail) && canFallbackToBackupClass(plan)) {
        switchToBackupClass(plan, unavail);
        return;
      }
      await pauseForJourneyCheck(plan, 'unavailable', unavail);
      return;
    }
  } else {
    rushConsecutiveUnavailable = 0;
  }
}

// --- Stage 4 Helpers: Fast Master List, Instant Direct Fill, Preferences & Payment Mode ---
function stripAngularNgValuePrefix(val) {
  return normalize(val).replace(/^\d+:\s*/, '').replace(/^'|'$/g, '');
}

function setSelectByText(selectEl, valueText) {
  if (!selectEl || !valueText) return false;
  const needle = normalize(valueText);
  if (!needle) return false;

  const aliases = SELECT_VALUE_ALIASES[needle] || [needle];
  const options = Array.from(selectEl.options);

  let opt =
    options.find((o) => {
      const t = normalize(o.text);
      const v = stripAngularNgValuePrefix(o.value);
      return aliases.some((a) => t === a || v === a);
    }) ||
    options.find((o) => {
      const t = normalize(o.text);
      return aliases.some((a) => a.length >= 3 && t.includes(a));
    });

  if (!opt) return false;
  if (selectEl.value === opt.value) return true;

  const proto = Object.getPrototypeOf(selectEl);
  const desc =
    Object.getOwnPropertyDescriptor(proto, 'value') ||
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (desc && desc.set) desc.set.call(selectEl, opt.value);
  else selectEl.value = opt.value;

  selectEl.dispatchEvent(new Event('input', { bubbles: true }));
  selectEl.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function isExcludedNonCheckboxControl(el) {
  return !!el.closest(
    'select, p-dropdown, p-multiselect, .ui-dropdown, .p-dropdown, .ui-multiselect, .p-multiselect, p-radiobutton, .ui-radiobutton, .p-radiobutton'
  );
}

function findVisibleLabelByForId(forId, scopeContainer) {
  if (!forId) return null;
  const esc = CSS.escape(forId);
  if (scopeContainer) {
    const scoped = Array.from(scopeContainer.querySelectorAll(`label[for="${esc}"]`));
    const visScoped = scoped.find(isVisuallyRenderedBox);
    if (visScoped) return visScoped;
  }
  const all = Array.from(document.querySelectorAll(`label[for="${esc}"]`));
  return all.find(isVisuallyRenderedBox) || all[0] || null;
}

function buildCheckboxItem(input, scopeContainer) {
  if ((input.type || '').toLowerCase() !== 'checkbox') return null;
  if (isExcludedNonCheckboxControl(input)) return null;
  if (input.disabled || input.getAttribute('aria-disabled') === 'true') return null;

  const pChk = input.closest('p-checkbox');
  if (pChk && /disabled|p-disabled|ui-state-disabled/i.test(pChk.className || '')) return null;

  const chkWrapper = pChk || input.closest('.ui-chkbox, .p-checkbox');
  const primeBox = chkWrapper
    ? chkWrapper.querySelector('.ui-chkbox-box, .p-checkbox-box, [data-pc-section="box"], [role="checkbox"]')
    : null;

  let label = null;
  if (input.id) {
    label = findVisibleLabelByForId(input.id, scopeContainer);
  }
  if (!label && pChk && pChk.id) {
    label = findVisibleLabelByForId(pChk.id, scopeContainer);
  }
  if (!label) label = input.closest('label');
  if (!label && pChk) {
    label =
      pChk.querySelector('label') ||
      (pChk.nextElementSibling && pChk.nextElementSibling.tagName === 'LABEL' ? pChk.nextElementSibling : null);
  }
  if (!label && input.nextElementSibling && input.nextElementSibling.tagName === 'LABEL') {
    label = input.nextElementSibling;
  }
  if (
    !label &&
    input.parentElement &&
    input.parentElement.querySelectorAll('input[type="checkbox"]').length === 1
  ) {
    const siblingLbl = input.parentElement.querySelector('label, .css-label_c');
    if (siblingLbl && isVisuallyRenderedBox(siblingLbl)) label = siblingLbl;
  }

  const anchorEl =
    (primeBox && isVisuallyRenderedBox(primeBox) && primeBox) ||
    (label && isVisuallyRenderedBox(label) && label) ||
    (pChk && isVisuallyRenderedBox(pChk) && pChk) ||
    (isVisuallyRenderedBox(input) && input) ||
    null;

  if (!anchorEl) return null;
  return { input, pChk, primeBox, label, roleEl: null, anchorEl };
}

function getCheckboxRowText(item) {
  if (!item) return '';
  if (item.label) {
    const lt = getCleanText(item.label);
    if (lt) return lt;
  }
  if (item.pChk) {
    const aria = normalize(item.pChk.getAttribute('label') || item.pChk.getAttribute('aria-label') || '');
    if (aria) return aria;
  }
  if (item.input) {
    const meta = normalize(
      `${item.input.id || ''} ${item.input.name || ''} ${item.input.getAttribute('formcontrolname') || ''} ${
        item.input.getAttribute('aria-label') || ''
      }`
    );
    if (meta.includes('autoupgrad')) return 'consider for auto upgradation';
  }
  let curr = item.anchorEl && item.anchorEl.parentElement;
  for (let d = 0; d < 4 && curr && curr !== document.body; d++) {
    if (curr.querySelectorAll('input[type="checkbox"]').length > 1) break;
    const t = getCleanText(curr);
    if (t && t.length <= 160) return t;
    curr = curr.parentElement;
  }
  return '';
}

function isOtherPrefCheckboxChecked(item) {
  if (!item) return false;
  if (item.primeBox) {
    if (item.primeBox.getAttribute('aria-checked') === 'true') return true;
    if (item.primeBox.getAttribute('data-p-highlight') === 'true') return true;
    if (
      /\b(ui-state-active|p-highlight|p-checkbox-checked|ui-chkbox-checked|checked)\b/i.test(
        item.primeBox.className || ''
      )
    ) {
      return true;
    }
    if (item.primeBox.querySelector('.pi-check, .fa-check, .p-checkbox-icon')) return true;
  }
  if (
    item.pChk &&
    (/\b(p-checkbox-checked|ui-chkbox-checked|p-highlight)\b/i.test(item.pChk.className || '') ||
      item.pChk.getAttribute('data-p-checked') === 'true')
  ) {
    return true;
  }
  if (item.roleEl && item.roleEl.getAttribute('aria-checked') === 'true') return true;
  if (item.input && item.input.checked) return true;
  return false;
}

function canSafelyClickLabelForInput(label, input, pChk = null) {
  if (!label || !isVisuallyRenderedBox(label)) return false;
  const forId = label.getAttribute('for');
  if (!forId || !input) return true;
  if (input.id === forId || (pChk && pChk.id === forId)) return true;
  if (label.contains(input)) return true;
  if (input.parentElement && input.parentElement.contains(label) && input.parentElement.querySelectorAll('input[type="checkbox"]').length === 1) {
    return true;
  }
  const byId = document.getElementById(forId);
  return byId === input || (pChk && byId === pChk);
}

async function tickOtherPrefCheckbox(item) {
  if (isOtherPrefCheckboxChecked(item)) return true;

  // 1. Real hardware CDP click (isTrusted: true) on visible PrimeNG box / label / input
  const trustedTargets = [];
  if (item.primeBox && isVisuallyRenderedBox(item.primeBox)) trustedTargets.push(item.primeBox);
  if (canSafelyClickLabelForInput(item.label, item.input, item.pChk) && !trustedTargets.includes(item.label)) {
    trustedTargets.push(item.label);
  }
  if (item.input && isVisuallyRenderedBox(item.input) && !trustedTargets.includes(item.input)) {
    trustedTargets.push(item.input);
  }
  if (item.pChk && isVisuallyRenderedBox(item.pChk) && !trustedTargets.includes(item.pChk)) {
    trustedTargets.push(item.pChk);
  }
  if (item.roleEl && isVisuallyRenderedBox(item.roleEl) && !trustedTargets.includes(item.roleEl)) {
    trustedTargets.push(item.roleEl);
  }

  for (const target of trustedTargets) {
    await fastFillClick(target);
    if (isOtherPrefCheckboxChecked(item)) return true;
    const ok = await fastWaitForMatch(() => (isOtherPrefCheckboxChecked(item) ? true : null), 45, 4);
    if (ok) return true;
  }

  // 2. Emergency fallback only if CDP click did not toggle the checkbox
  for (const target of trustedTargets) {
    dispatchDirectDomOptionClick(target);
    await Promise.resolve();
    if (isOtherPrefCheckboxChecked(item)) return true;
  }

  if (item.input && !item.input.checked) {
    if (typeof item.input.click === 'function') {
      item.input.click();
    }
    if (!item.input.checked) {
      item.input.checked = true;
      item.input.dispatchEvent(new Event('input', { bubbles: true }));
      item.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  return isOtherPrefCheckboxChecked(item);
}

function findNoFoodCheckboxItem() {
  const candidates = Array.from(document.querySelectorAll('input[type="checkbox"], p-checkbox, [role="checkbox"]'));
  for (const raw of candidates) {
    const input = raw.tagName && raw.tagName.toLowerCase() === 'input' ? raw : raw.querySelector('input[type="checkbox"]');
    const item = input ? buildCheckboxItem(input, null) : null;
    if (!item) continue;

    let rowText = getCleanText(item.label) || '';
    if (!rowText) {
      let curr = item.anchorEl.parentElement;
      for (let d = 0; d < 4 && curr && curr !== document.body; d++) {
        const t = getCleanText(curr);
        if (t && t.length <= 120) {
          rowText = t;
          if (t.includes("don't want food") || t.includes('dont want food') || t.includes('food/beverages')) break;
        }
        curr = curr.parentElement;
      }
    }

    if (
      rowText.includes("don't want food") ||
      rowText.includes('dont want food') ||
      (rowText.includes('food/beverages') && rowText.includes('want'))
    ) {
      return item;
    }
  }
  return null;
}

async function applyFoodPreferenceOnPsgn(plan) {
  const wantNoFood = getNormalizedFoodPreference(plan) === 'NO_FOOD';
  const foodItem = findNoFoodCheckboxItem();
  if (!foodItem) return false;

  if (wantNoFood) {
    if (!isOtherPrefCheckboxChecked(foodItem)) {
      await tickOtherPrefCheckbox(foodItem);
      await fastWaitForMatch(
        () =>
          document.querySelector('p-confirmdialog, p-dialog, .ui-dialog, .p-dialog, [role="dialog"], .modal.show')
            ? true
            : null,
        30,
        3
      );
    }
    await confirmNoFoodDialogIfOpen();
    return true;
  }

  if (isOtherPrefCheckboxChecked(foodItem)) {
    await fastFillClick(foodItem.anchorEl);
    if (isOtherPrefCheckboxChecked(foodItem)) {
      dispatchDirectDomOptionClick(foodItem.anchorEl);
    }
  }
  return true;
}

function findOtherPreferencesSection() {
  const headings = Array.from(
    document.querySelectorAll('p-header, span, strong, b, div, label, a, p, legend, h1, h2, h3, h4, h5, h6')
  )
    .filter((el) => {
      if (!isVisible(el)) return false;
      const t = getCleanText(el);
      return t === 'other preferences' || (t.startsWith('other preferences') && t.length <= 28);
    })
    .sort((a, b) => getCleanText(a).length - getCleanText(b).length);

  if (headings.length === 0) return null;

  const titleEl = headings[0];
  const collapsedToggle =
    titleEl.closest('[aria-expanded="false"]') ||
    (titleEl.parentElement && titleEl.parentElement.querySelector('[aria-expanded="false"]'));

  let topExclusive = titleEl;
  let curr = titleEl.parentElement;
  while (curr && curr !== document.body) {
    if (OTHER_PREF_BOUNDARY_RE.test(getCleanText(curr))) break;
    topExclusive = curr;
    curr = curr.parentElement;
  }

  const containers = [topExclusive];
  let sib = topExclusive.nextElementSibling;
  let steps = 0;
  while (sib && steps < 6) {
    if (OTHER_PREF_BOUNDARY_RE.test(getCleanText(sib))) break;
    containers.push(sib);
    sib = sib.nextElementSibling;
    steps++;
  }

  const titleRect = titleEl.getBoundingClientRect();
  const topY = titleRect.top - 6;
  let bottomY = Infinity;

  const lowerBoundaries = Array.from(
    document.querySelectorAll('p-header, span, strong, b, div, label, a, button, h1, h2, h3, h4, h5, h6')
  ).filter((el) => {
    if (!isVisible(el)) return false;
    const t = getCleanText(el);
    if (t !== 'payment mode' && !t.startsWith('payment mode') && t !== 'continue') return false;
    return el.getBoundingClientRect().top > titleRect.bottom + 10;
  });

  if (lowerBoundaries.length > 0) {
    bottomY = Math.min(...lowerBoundaries.map((el) => el.getBoundingClientRect().top)) + 4;
  }

  return { titleEl, collapsedToggle, containers, topY, bottomY };
}

function findOtherPreferencesCheckboxes() {
  const section = findOtherPreferencesSection();
  if (!section) return [];

  const { containers, topY, bottomY } = section;
  const items = [];
  const seenInputs = new Set();
  const seenWrappers = new Set();

  const isInOtherPrefBand = (el) => {
    if (!el) return false;
    const inContainer = containers.some((c) => c.contains(el));
    const r = el.getBoundingClientRect();
    const midY = (r.top + r.bottom) / 2;
    return inContainer || (midY >= topY && midY <= bottomY);
  };

  for (const input of Array.from(document.querySelectorAll('input[type="checkbox"]'))) {
    if (seenInputs.has(input)) continue;
    const scope = containers.find((c) => c.contains(input)) || null;
    const item = buildCheckboxItem(input, scope);
    if (!item) continue;
    if (!isInOtherPrefBand(item.anchorEl) && !scope) continue;
    if (item.anchorEl.closest('app-passenger')) continue;
    const rowTxt = getCheckboxRowText(item);
    if (
      rowTxt.includes("don't want food") ||
      rowTxt.includes('dont want food') ||
      (rowTxt.includes('food/beverages') && rowTxt.includes('want')) ||
      rowTxt.includes('travel insurance') ||
      rowTxt.includes('gst')
    ) {
      continue;
    }

    seenInputs.add(input);
    if (item.pChk) seenWrappers.add(item.pChk);
    if (item.primeBox) seenWrappers.add(item.primeBox);
    items.push(item);
  }

  for (const box of Array.from(document.querySelectorAll('p-checkbox, [role="checkbox"]'))) {
    if (seenWrappers.has(box)) continue;
    if (Array.from(seenWrappers).some((w) => w.contains(box) || box.contains(w))) continue;
    if (box.querySelector('input[type="checkbox"]')) continue;
    if (isExcludedNonCheckboxControl(box)) continue;
    if (!isVisuallyRenderedBox(box) || !isInOtherPrefBand(box)) continue;
    if (box.getAttribute('aria-disabled') === 'true' || /disabled|p-disabled|ui-state-disabled/i.test(box.className || '')) {
      continue;
    }

    const primeBox = box.matches('.ui-chkbox-box, .p-checkbox-box, [role="checkbox"]')
      ? box
      : box.querySelector('.ui-chkbox-box, .p-checkbox-box, [role="checkbox"]');
    seenWrappers.add(box);
    items.push({
      input: null,
      pChk: box.tagName.toLowerCase() === 'p-checkbox' ? box : null,
      primeBox,
      label: null,
      roleEl: box,
      anchorEl: primeBox || box
    });
  }

  return items;
}

async function selectAllOtherPreferencesCheckboxes() {
  const sec = findOtherPreferencesSection();
  if (sec && sec.collapsedToggle && isVisible(sec.collapsedToggle)) {
    await fastFillClick(sec.collapsedToggle);
    if (sec.collapsedToggle.getAttribute('aria-expanded') === 'false') {
      dispatchDirectDomOptionClick(sec.collapsedToggle);
    }
  }

  let checkboxes = findOtherPreferencesCheckboxes();
  if (checkboxes.length === 0) {
    checkboxes =
      (await fastWaitForMatch(() => {
        const found = findOtherPreferencesCheckboxes();
        return found.length > 0 ? found : null;
      }, 60, 3)) || [];
  }

  if (checkboxes.length === 0) {
    await ensureAutoUpgradationChecked();
    await ensureConfirmBerthsOnlyChecked();
    return 0;
  }

  for (const item of checkboxes) {
    if (!isOtherPrefCheckboxChecked(item)) {
      await tickOtherPrefCheckbox(item);
    }
  }

  // Second verification sweep only if any checkbox remained unchecked
  if (!checkboxes.every(isOtherPrefCheckboxChecked)) {
    for (const item of findOtherPreferencesCheckboxes()) {
      if (!isOtherPrefCheckboxChecked(item)) {
        await tickOtherPrefCheckbox(item);
      }
    }
  }

  await ensureAutoUpgradationChecked();
  await ensureConfirmBerthsOnlyChecked();
  return checkboxes.filter(isOtherPrefCheckboxChecked).length;
}

async function ensureAutoUpgradationChecked() {
  // 1. Direct ID / formcontrolname / name match (fastest & immune to layout boundaries)
  const directCandidates = Array.from(
    document.querySelectorAll(
      'input#autoUpgradation, input[formcontrolname*="autoUpgrad" i], input[name*="autoUpgrad" i], p-checkbox[formcontrolname*="autoUpgrad" i] input[type="checkbox"]'
    )
  );
  for (const inp of directCandidates) {
    if (inp.closest('app-passenger')) continue;
    const item = buildCheckboxItem(inp, null);
    if (!item) continue;
    if (!isOtherPrefCheckboxChecked(item)) {
      await tickOtherPrefCheckbox(item);
    }
    if (isOtherPrefCheckboxChecked(item)) return true;
  }

  // 2. Label & row-text match across all non-passenger checkboxes / p-checkboxes
  for (const input of Array.from(document.querySelectorAll('input[type="checkbox"]'))) {
    if (input.closest('app-passenger')) continue;
    const item = buildCheckboxItem(input, null);
    if (!item) continue;
    const txt = getCheckboxRowText(item);
    if (txt.includes('auto upgradation') || txt.includes('consider for auto upgrad')) {
      if (!isOtherPrefCheckboxChecked(item)) {
        await tickOtherPrefCheckbox(item);
      }
      return isOtherPrefCheckboxChecked(item);
    }
  }

  for (const pBox of Array.from(document.querySelectorAll('p-checkbox, [role="checkbox"]'))) {
    if (pBox.closest('app-passenger') || pBox.querySelector('input[type="checkbox"]')) continue;
    if (!isVisuallyRenderedBox(pBox)) continue;
    if (pBox.getAttribute('aria-disabled') === 'true' || /disabled|p-disabled|ui-state-disabled/i.test(pBox.className || '')) {
      continue;
    }
    let rowTxt = getCleanText(pBox);
    if (!rowTxt && pBox.parentElement) rowTxt = getCleanText(pBox.parentElement);
    if (rowTxt.includes('auto upgradation') || rowTxt.includes('consider for auto upgrad')) {
      const primeBox = pBox.matches('.ui-chkbox-box, .p-checkbox-box, [data-pc-section="box"], [role="checkbox"]')
        ? pBox
        : pBox.querySelector('.ui-chkbox-box, .p-checkbox-box, [data-pc-section="box"], [role="checkbox"]');
      const item = {
        input: null,
        pChk: pBox.tagName.toLowerCase() === 'p-checkbox' ? pBox : null,
        primeBox,
        label: null,
        roleEl: pBox,
        anchorEl: primeBox || pBox
      };
      if (!isOtherPrefCheckboxChecked(item)) {
        await tickOtherPrefCheckbox(item);
      }
      return isOtherPrefCheckboxChecked(item);
    }
  }

  return false;
}

async function ensureConfirmBerthsOnlyChecked() {
  for (const input of Array.from(document.querySelectorAll('input[type="checkbox"]'))) {
    if (input.closest('app-passenger')) continue;
    const item = buildCheckboxItem(input, null);
    if (!item) continue;
    let txt = getCleanText(item.label) || '';
    if (!txt) {
      let curr = item.anchorEl.parentElement;
      for (let d = 0; d < 3 && curr && curr !== document.body; d++) {
        const t = getCleanText(curr);
        if (t && t.length <= 140) {
          txt = t;
          if (t.includes('confirm berths')) break;
        }
        curr = curr.parentElement;
      }
    }
    if (txt.includes('confirm berths are allotted') || txt.includes('only if confirm berth')) {
      if (!isOtherPrefCheckboxChecked(item)) {
        await tickOtherPrefCheckbox(item);
      }
      return true;
    }
  }
  return false;
}

function matchesReservationChoiceText(candidateText, desiredChoice) {
  const cand = normalize(candidateText);
  const want = normalize(desiredChoice);
  if (!cand || !want) return false;
  if (cand === want || cand.includes(want)) return true;
  if (want.includes('same coach')) return cand.includes('same coach');
  if (want.includes('2 lower')) return cand.includes('2 lower');
  if (want.includes('1 lower') || want.includes('at least 1')) {
    return cand.includes('1 lower') || cand.includes('at least 1 lower');
  }
  return false;
}

function findReservationChoiceControl() {
  const sec = findOtherPreferencesSection();
  const isInBand = (el) => {
    if (!sec || !el) return false;
    if (sec.containers.some((c) => c.contains(el))) return true;
    const r = el.getBoundingClientRect();
    const midY = (r.top + r.bottom) / 2;
    return midY >= sec.topY && midY <= sec.bottomY;
  };

  const directSelect = document.querySelector('select[formcontrolname="reservationChoice"]');
  if (directSelect && isVisible(directSelect)) return { kind: 'select', el: directSelect };

  const allSelects = Array.from(document.querySelectorAll('select')).filter(isVisible);
  const matchedSelect = allSelects.find((sel) => {
    if (sel.closest('app-passenger')) return false;
    const optTexts = Array.from(sel.options).map((o) => normalize(o.text)).join(' | ');
    if (
      optTexts.includes('reservation choice') ||
      optTexts.includes('same coach') ||
      optTexts.includes('at least 1 lower berth') ||
      optTexts.includes('2 lower berths')
    ) {
      return true;
    }
    return isInBand(sel);
  });
  if (matchedSelect) return { kind: 'select', el: matchedSelect };

  const directPrime = document.querySelector('p-dropdown[formcontrolname="reservationChoice"]');
  if (directPrime && isVisible(directPrime)) return { kind: 'prime', el: directPrime };

  const allPrime = Array.from(document.querySelectorAll('p-dropdown')).filter(isVisible);
  const matchedPrime = allPrime.find((dd) => {
    if (dd.closest('app-passenger')) return false;
    const lbl = getCleanText(dd.querySelector('.ui-dropdown-label, .p-dropdown-label') || dd);
    if (
      lbl.includes('reservation choice') ||
      lbl.includes('same coach') ||
      lbl.includes('1 lower berth') ||
      lbl.includes('2 lower berths')
    ) {
      return true;
    }
    return isInBand(dd);
  });
  if (matchedPrime) return { kind: 'prime', el: matchedPrime };

  return null;
}

async function selectReservationChoice(choiceText, quickCheckOnly = false) {
  const desired = (choiceText || '').trim();
  if (!desired) return true;

  const ctrl = quickCheckOnly
    ? findReservationChoiceControl()
    : await fastWaitForMatch(findReservationChoiceControl, 120, 6);
  if (!ctrl) return false;

  if (ctrl.kind === 'select') {
    const sel = ctrl.el;
    const currentOpt = sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].text : '';
    if (matchesReservationChoiceText(currentOpt, desired)) return true;

    const matchOpt = Array.from(sel.options).find((o) => matchesReservationChoiceText(o.text, desired));
    if (!matchOpt) return false;

    const proto = Object.getPrototypeOf(sel);
    const desc =
      Object.getOwnPropertyDescriptor(proto, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(sel, matchOpt.value);
    else sel.value = matchOpt.value;

    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  const dd = ctrl.el;
  const labelEl = dd.querySelector('.ui-dropdown-label, .p-dropdown-label') || dd;
  if (matchesReservationChoiceText(getCleanText(labelEl), desired)) return true;

  const findResOpt = () => {
    const items = Array.from(
      document.querySelectorAll('li.ui-dropdown-item, li.p-dropdown-item, p-dropdownitem li, [role="option"]')
    ).filter(isVisible);
    return items.find((li) => matchesReservationChoiceText(getCleanText(li), desired)) || null;
  };

  const trigger = dd.querySelector('.ui-dropdown, .p-dropdown, [role="button"]') || dd;
  await fastFillClick(trigger);
  let option = await fastWaitForMatch(findResOpt, 320, 4);
  if (!option) {
    dispatchDirectDomOptionClick(trigger);
    option = await fastWaitForMatch(findResOpt, 180, 4);
  }

  if (option) {
    await dispatchZeroScrollClick(option);
    const ok = await fastWaitForMatch(
      () => (matchesReservationChoiceText(getCleanText(labelEl), desired) ? true : null),
      70,
      4
    );
    if (!ok && isVisible(option)) {
      dispatchDirectDomOptionClick(option);
    }
    return true;
  }

  await sendTrustedKey(null, 'Escape', 'Escape', 27, true);
  return false;
}

function inspectPsgnPaymentRadios() {
  const radios = Array.from(document.querySelectorAll('input[type="radio"]'));
  let bhimEntry = null;
  let cardsEntry = null;

  for (const radio of radios) {
    if (radio.closest('app-passenger')) continue;
    const pRadio = radio.closest('p-radiobutton');
    let linkedLabel = radio.id ? document.querySelector(`label[for="${CSS.escape(radio.id)}"]`) : null;
    if (!linkedLabel && pRadio && pRadio.id) {
      linkedLabel = document.querySelector(`label[for="${CSS.escape(pRadio.id)}"]`);
    }
    if (!linkedLabel) linkedLabel = radio.closest('label');
    if (!linkedLabel && pRadio && pRadio.nextElementSibling && pRadio.nextElementSibling.tagName === 'LABEL') {
      linkedLabel = pRadio.nextElementSibling;
    }

    // Only inspect a wrapper if it contains THIS single radio input (never a multi-radio container!)
    let singleScope = pRadio || linkedLabel || radio.parentElement;
    if (
      singleScope &&
      singleScope.parentElement &&
      singleScope.parentElement.querySelectorAll('input[type="radio"]').length === 1
    ) {
      singleScope = singleScope.parentElement;
    }

    const scopeTxt =
      singleScope && singleScope.querySelectorAll('input[type="radio"]').length <= 1
        ? normalize(singleScope.textContent)
        : '';
    const lblTxt = linkedLabel ? normalize(linkedLabel.textContent) : '';
    const ariaTxt = normalize(radio.getAttribute('aria-label') || (pRadio && pRadio.getAttribute('label')) || '');
    const ownText = `${lblTxt} ${ariaTxt} ${scopeTxt}`.trim();

    if (!ownText) continue;
    if (
      ownText.includes('travel insurance') ||
      ownText.includes('terms & conditions') ||
      ownText.includes("don't want travel")
    ) {
      continue;
    }

    const primeBox =
      (pRadio && pRadio.querySelector('.ui-radiobutton-box, .p-radiobutton-box, [role="radio"]')) ||
      (singleScope &&
      singleScope.querySelectorAll('input[type="radio"]').length <= 1 &&
      singleScope.querySelector('.ui-radiobutton-box, .p-radiobutton-box, [role="radio"]')) ||
      null;

    const isChecked = () => {
      if (radio.checked) return true;
      if (primeBox) {
        if (primeBox.getAttribute('aria-checked') === 'true') return true;
        if (/\b(ui-state-active|p-highlight|p-radiobutton-checked)\b/i.test(primeBox.className || '')) {
          return true;
        }
      }
      if (pRadio && /\b(p-radiobutton-checked|ui-radiobutton-checked)\b/i.test(pRadio.className || '')) {
        return true;
      }
      return false;
    };

    const isBhim =
      ownText.includes('bhim') &&
      ownText.includes('upi') &&
      !ownText.includes('credit') &&
      !ownText.includes('debit') &&
      !ownText.includes('net banking');

    const isCards =
      (ownText.includes('credit') ||
        ownText.includes('debit') ||
        ownText.includes('net banking') ||
        ownText.includes('wallets')) &&
      !isBhim;

    if (isBhim && !bhimEntry) {
      bhimEntry = { radio, pRadio, primeBox, linkedLabel, singleScope, isChecked };
    } else if (isCards && !cardsEntry) {
      cardsEntry = { radio, pRadio, primeBox, linkedLabel, singleScope, isChecked };
    }
  }

  return { bhimEntry, cardsEntry };
}

function isExpectedPsgnPaymentModeActive(wantBhimUpi) {
  const { bhimEntry, cardsEntry } = inspectPsgnPaymentRadios();
  const target = wantBhimUpi ? bhimEntry : cardsEntry;
  const opposite = wantBhimUpi ? cardsEntry : bhimEntry;
  if (!target) return false;
  return target.isChecked() && (!opposite || !opposite.radio.checked);
}

async function selectPaymentModeRadioOnPsgn(wantBhimUpi) {
  const { bhimEntry, cardsEntry } = inspectPsgnPaymentRadios();
  const target = wantBhimUpi ? bhimEntry : cardsEntry;
  const opposite = wantBhimUpi ? cardsEntry : bhimEntry;

  if (target) {
    const isTargetActive = () => target.isChecked() && (!opposite || !opposite.radio.checked);
    if (isTargetActive()) return true;

    const clickCandidates = [
      target.primeBox,
      target.linkedLabel,
      target.radio,
      target.pRadio
    ].filter((el) => el && isVisible(el));

    // 1. Real hardware CDP click (isTrusted: true) on PrimeNG <p-radiobutton>
    for (const el of clickCandidates) {
      await fastFillClick(el);
      const ok = await fastWaitForMatch(() => (isTargetActive() ? true : null), 55, 4);
      if (ok) return true;
    }

    // 2. Fallback only if CDP click did not activate the radio
    for (const el of clickCandidates) {
      dispatchDirectDomOptionClick(el);
      await Promise.resolve();
      if (isTargetActive()) return true;
    }

    target.radio.click();
    target.radio.checked = true;
    if (opposite && opposite.radio) opposite.radio.checked = false;
    target.radio.dispatchEvent(new Event('input', { bubbles: true }));
    target.radio.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
    if (isTargetActive()) return true;
  }

  // Fallback leaf-label locator (strictly rejects any container holding >1 radio or opposite option text)
  const leafEl = Array.from(document.querySelectorAll('label, span, div'))
    .filter((el) => {
      if (!isVisible(el)) return false;
      if (el.querySelectorAll('input[type="radio"]').length > 1) return false;
      const t = normalize(el.textContent);
      if (!t || t.length > 160) return false;
      return wantBhimUpi
        ? (t.includes('pay through bhim') || t.includes('bhim/upi') || t.includes('bhim / upi')) &&
            !t.includes('credit') &&
            !t.includes('debit')
        : (t.includes('credit & debit') || t.includes('cards, net banking') || t.includes('wallets & other')) &&
            !t.includes('pay through bhim');
    })
    .sort((a, b) => a.textContent.length - b.textContent.length)[0];

  if (leafEl) {
    const singleRow =
      [leafEl.closest('p-radiobutton'), leafEl.closest('label'), leafEl.parentElement].find(
        (node) => node && node.querySelectorAll('input[type="radio"]').length === 1
      ) || leafEl;
    const box = singleRow.querySelector('.ui-radiobutton-box, .p-radiobutton-box, input[type="radio"]');
    const targetNode = box && isVisible(box) ? box : leafEl;
    await fastFillClick(targetNode);
    const okLeaf = await fastWaitForMatch(
      () => (isExpectedPsgnPaymentModeActive(wantBhimUpi) ? true : null),
      55,
      4
    );
    if (okLeaf) return true;
    dispatchDirectDomOptionClick(targetNode);
    await Promise.resolve();
    if (isExpectedPsgnPaymentModeActive(wantBhimUpi)) return true;
  }

  return false;
}

function getPassengerNameInputs() {
  return Array.from(
    document.querySelectorAll(
      'app-passenger p-autocomplete input, app-passenger input[placeholder*="Name" i], input[placeholder*="Full Name" i], input[placeholder*="Passenger Name" i]'
    )
  ).filter(isVisible);
}

function findAddPassengerBtn() {
  return (
    Array.from(document.querySelectorAll('span, a, button')).find((el) => {
      if (!isVisible(el)) return false;
      const t = getCleanText(el);
      return t.includes('add passenger') && !t.includes('without berth');
    }) || null
  );
}

async function ensurePassengerRowsCount(targetCount) {
  if (targetCount <= 1) return true;
  for (let guard = 0; guard < targetCount - 1; guard++) {
    const currentCount = getPassengerNameInputs().length;
    if (currentCount >= targetCount) return true;
    const addBtn = findAddPassengerBtn();
    if (!addBtn) break;
    await fastFillClick(addBtn);
    let grew = await fastWaitForMatch(() => getPassengerNameInputs().length > currentCount, 260, 4);
    if (!grew) {
      dispatchDirectDomOptionClick(addBtn);
      grew = await fastWaitForMatch(() => getPassengerNameInputs().length > currentCount, 180, 4);
    }
    if (!grew) break;
  }
  return getPassengerNameInputs().length >= targetCount;
}

function findPassengerRowContainer(nameInput) {
  const appPsgn = nameInput.closest('app-passenger');
  if (appPsgn) return appPsgn;

  let curr = nameInput.parentElement;
  for (let depth = 0; depth < 8 && curr && curr !== document.body; depth++) {
    const ageInputs = curr.querySelectorAll('input[placeholder*="Age" i], input[formcontrolname="passengerAge"]');
    if (ageInputs.length === 1) return curr;
    if (ageInputs.length > 1) break;
    curr = curr.parentElement;
  }

  return nameInput.parentElement ? nameInput.parentElement.parentElement : document.body;
}

function getPassengerRowFields(rowContainer) {
  if (!rowContainer) return { ageInput: null, genderSelect: null, berthSelect: null };
  const ageInput = rowContainer.querySelector('input[placeholder*="Age" i], input[formcontrolname="passengerAge"]');
  const selects = Array.from(rowContainer.querySelectorAll('select')).filter(isVisible);

  const genderSelect =
    rowContainer.querySelector('select[formcontrolname="passengerGender"]') ||
    selects.find((s) => Array.from(s.options).some((o) => normalize(o.text) === 'male')) ||
    selects[0] ||
    null;

  const berthSelect =
    rowContainer.querySelector('select[formcontrolname="passengerBerthChoice"]') ||
    selects.find((s) =>
      Array.from(s.options).some((o) => {
        const t = normalize(o.text);
        return t.includes('lower') || t.includes('no preference') || t.includes('window side');
      })
    ) ||
    (selects.length > 1 ? selects[selects.length - 1] : null);

  return { ageInput, genderSelect, berthSelect };
}

function isSelectPopulated(selectEl) {
  if (!selectEl || !selectEl.value) return false;
  const rawVal = stripAngularNgValuePrefix(selectEl.value);
  if (!rawVal || rawVal === 'null' || rawVal === 'undefined') return false;
  const txt = normalize(
    selectEl.selectedOptions && selectEl.selectedOptions[0] ? selectEl.selectedOptions[0].text : rawVal
  );
  return Boolean(
    txt &&
      txt !== 'gender' &&
      txt !== 'null' &&
      txt !== 'undefined' &&
      !txt.includes('select') &&
      txt !== 'berth preference'
  );
}

function extractMasterOptionNameOnly(rawOptionText) {
  const s = String(rawOptionText || '')
    .split(/[\r\n(|,/\-]/)[0]
    .replace(/\b\d+\b/g, ' ')
    .replace(/[^a-zA-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!s) return '';
  const metaStop = new Set(['male', 'female', 'transgender', 'india', 'lower', 'upper', 'middle', 'side']);
  const words = s.split(' ').filter((w) => w && !metaStop.has(w));
  return words.join(' ');
}

function doesPassengerNameMatch(actualVal, expectedRaw, maxLen = 16) {
  const actualClean = normalize(actualVal)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const expectedClean = normalize(expectedRaw)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!actualClean || !expectedClean) return false;

  const effMax = Number.isInteger(maxLen) && maxLen >= 8 ? maxLen : 16;
  if (expectedClean.length > effMax) {
    const truncExpected = expectedClean.slice(0, effMax).trim();
    if (actualClean === truncExpected || actualClean.startsWith(truncExpected)) {
      return true;
    }
  }

  const actualWords = actualClean.split(' ').filter(Boolean);
  const expectedWords = expectedClean.split(' ').filter(Boolean);
  if (actualWords.length === 0 || expectedWords.length === 0) return false;

  for (const expW of expectedWords) {
    if (actualWords.includes(expW)) continue;
    // Allow trailing word prefix ONLY when IRCTC's 16-char input maxlength truncated the last word
    if (
      actualClean.length >= effMax - 1 &&
      actualWords.length > 0 &&
      expW.startsWith(actualWords[actualWords.length - 1])
    ) {
      continue;
    }
    return false;
  }

  return true;
}

function dispatchDirectDomOptionClick(targetEl) {
  if (!targetEl) return false;
  if (typeof PointerEvent !== 'undefined') {
    targetEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true }));
  }
  targetEl.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
  if (typeof PointerEvent !== 'undefined') {
    targetEl.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, isPrimary: true }));
  }
  targetEl.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
  if (typeof targetEl.click === 'function') targetEl.click();
  return true;
}

function isMasterPassengerPopulated(nameInput, rowContainer, rawName) {
  if (!nameInput) return false;
  const maxLen = nameInput.maxLength > 0 ? nameInput.maxLength : 16;
  if (!doesPassengerNameMatch(nameInput.value, rawName, maxLen)) return false;

  const { ageInput, genderSelect } = getPassengerRowFields(rowContainer);
  const ageVal = ageInput ? (ageInput.value || '').trim() : '';
  const ageFilled = !ageInput || (/^\d+$/.test(ageVal) && parseInt(ageVal, 10) > 0);
  const genderFilled = !genderSelect || isSelectPopulated(genderSelect);

  return (Boolean(ageInput) || Boolean(genderSelect)) && ageFilled && genderFilled;
}

function getVisibleLeafMasterOptions(nameInput) {
  const inputRect = nameInput.getBoundingClientRect();
  const hostAuto = nameInput.closest('p-autocomplete');
  const rawCandidates = Array.from(document.querySelectorAll(MASTER_LIST_OPTION_SELECTORS)).filter((el) => {
    if (!isVisible(el)) return false;
    if (el.closest('select, p-dropdown, .ui-dropdown-panel, .p-dropdown-panel, #journeyQuota')) return false;
    if (el.querySelectorAll('li').length > 0) return false;

    const r = el.getBoundingClientRect();
    if (r.width < 30 || r.height < 14 || r.height > 88) return false;

    // Validate panel proximity so scrolled-down items (#10-#20 in Master List) are never discarded!
    const panel = el.closest(
      '.ui-autocomplete-panel, .p-autocomplete-panel, ul.ui-autocomplete-items, ul.p-autocomplete-items, ul.p-autocomplete-list, [role="listbox"]'
    );
    const otherAuto = el.closest('p-autocomplete');
    if (otherAuto && hostAuto && otherAuto !== hostAuto) return false;

    const anchorRect = panel ? panel.getBoundingClientRect() : r;
    if (anchorRect.left < inputRect.left - 280 || anchorRect.left > inputRect.right + 280) return false;
    if (anchorRect.top < inputRect.top - 380 || anchorRect.top > inputRect.bottom + 360) return false;
    return getCleanText(el).length > 0;
  });

  // Strict leaf filter: never allow a parent container wrapping multiple options
  const leafItems = rawCandidates.filter(
    (el) => !rawCandidates.some((other) => other !== el && el.contains(other))
  );
  leafItems.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  return leafItems;
}

function getMasterOptionsPanelSignature(nameInput) {
  const items = getVisibleLeafMasterOptions(nameInput);
  if (items.length === 0) return '';
  return items
    .slice(0, 8)
    .map((el) => getCleanText(el))
    .join('|');
}

function findMasterListOption(nameInput, rawName) {
  const expectedClean = normalize(rawName)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = expectedClean.split(' ').filter(Boolean);
  if (!expectedClean || tokens.length === 0) return null;

  const allItems = getVisibleLeafMasterOptions(nameInput);
  if (allItems.length === 0) return null;

  const matching = allItems.filter((el) => {
    const optName = extractMasterOptionNameOnly(el.innerText || el.textContent || '');
    return optName && doesPassengerNameMatch(optName, expectedClean, 60);
  });

  if (matching.length === 0) return null;

  matching.sort((a, b) => {
    const ta = extractMasterOptionNameOnly(a.innerText || a.textContent || '');
    const tb = extractMasterOptionNameOnly(b.innerText || b.textContent || '');
    const rank = (t) => {
      const words = t.split(' ').filter(Boolean);
      if (t === expectedClean) return 0;
      if (words[0] === tokens[0] && tokens.every((tok) => words.includes(tok))) return 1;
      if (t.startsWith(expectedClean + ' ')) return 2;
      return 3;
    };
    const ra = rank(ta);
    const rb = rank(tb);
    return ra !== rb ? ra - rb : ta.length - tb.length;
  });

  const best = matching[0];
  return { item: best, index: Math.max(0, allItems.indexOf(best)), allItems };
}

function scrollOptionInsidePanelOnly(optionEl) {
  if (!optionEl) return;
  let panel = optionEl.parentElement;
  while (panel && panel !== document.body && panel !== document.documentElement) {
    const st = window.getComputedStyle(panel);
    const canScroll = /(auto|scroll)/i.test(`${st.overflowY || ''} ${st.overflow || ''}`);
    if (
      (canScroll && panel.scrollHeight > panel.clientHeight + 2) ||
      (panel.matches &&
        panel.matches('.ui-autocomplete-panel, .p-autocomplete-panel') &&
        panel.scrollHeight > panel.clientHeight)
    ) {
      const panelRect = panel.getBoundingClientRect();
      const optRect = optionEl.getBoundingClientRect();
      if (optRect.top < panelRect.top) {
        panel.scrollTop -= panelRect.top - optRect.top + 6;
      } else if (optRect.bottom > panelRect.bottom) {
        panel.scrollTop += optRect.bottom - panelRect.bottom + 6;
      }
      return;
    }
    panel = panel.parentElement;
  }
}

function hasAnyVisibleMasterOption(nameInput) {
  return getVisibleLeafMasterOptions(nameInput).length > 0;
}

async function closeOpenMasterListPanels(nameInput) {
  if (!nameInput) return;
  if (hasAnyVisibleMasterOption(nameInput)) {
    await sendTrustedKey(nameInput, 'Escape', 'Escape', 27, true);
    if (hasAnyVisibleMasterOption(nameInput)) {
      await sleep(8);
    }
  }
}

function clearMismatchedPassengerRow(nameInput, rowContainer) {
  if (nameInput) {
    setNativeValueOnly(nameInput, '');
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    nameInput.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const { ageInput, genderSelect } = getPassengerRowFields(rowContainer);
  if (ageInput && (ageInput.value || '').trim()) {
    setNativeValueOnly(ageInput, '');
    ageInput.dispatchEvent(new Event('input', { bubbles: true }));
    ageInput.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (genderSelect && isSelectPopulated(genderSelect)) {
    const blankOpt = Array.from(genderSelect.options).find((o) => {
      const t = normalize(o.text);
      const v = stripAngularNgValuePrefix(o.value);
      return !v || v === 'null' || t.includes('gender') || t.includes('select');
    });
    if (blankOpt) {
      genderSelect.value = blankOpt.value;
      genderSelect.dispatchEvent(new Event('input', { bubbles: true }));
      genderSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
}

function nudgeAutocompleteEvents(nameInput, queryText) {
  if (!nameInput) return;
  try { nameInput.focus({ preventScroll: true }); } catch (_) { nameInput.focus(); }
  if (normalize(nameInput.value) !== normalize(queryText)) {
    setNativeValueOnly(nameInput, queryText);
  }
  const lastCh = queryText.slice(-1) || 'A';
  const vk = lastCh.toUpperCase().charCodeAt(0) || 65;
  nameInput.dispatchEvent(
    typeof InputEvent !== 'undefined'
      ? new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: lastCh })
      : new Event('input', { bubbles: true })
  );
  nameInput.dispatchEvent(
    new KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: lastCh, keyCode: vk, which: vk })
  );
}

async function clickMasterOptionAtomically(found, nameInput, rowContainer, rawName) {
  if (!found || !found.item) return false;

  // Double-check the DOM node's own text matches rawName right before clicking
  const verifiedItemText = extractMasterOptionNameOnly(found.item.innerText || found.item.textContent || '');
  if (!verifiedItemText || !doesPassengerNameMatch(verifiedItemText, rawName, 60)) {
    return false;
  }

  // 1. Zero-hold hardware CDP click (isTrusted: true, ~6ms) so input blur never closes PrimeNG panel mid-press!
  scrollOptionInsidePanelOnly(found.item);
  await dispatchZeroScrollClick(found.item);
  if (
    isMasterPassengerPopulated(nameInput, rowContainer, rawName) ||
    (await fastWaitForMatch(
      () => (isMasterPassengerPopulated(nameInput, rowContainer, rawName) ? true : null),
      32,
      2,
      rowContainer
    ))
  ) {
    return true;
  }

  // 2. Trusted keyboard selection (isTrusted: true) if item is at index 0 and panel remained open
  const liveMatch = findMasterListOption(nameInput, rawName);
  if (liveMatch && liveMatch.index === 0) {
    const isHighlighted =
      /\b(p-highlight|ui-state-highlight|active)\b/i.test(liveMatch.item.className || '') ||
      liveMatch.item.getAttribute('aria-selected') === 'true';
    if (!isHighlighted) {
      await sendTrustedKey(nameInput, 'ArrowDown', 'ArrowDown', 40, true);
    }
    await sendTrustedKey(nameInput, 'Enter', 'Enter', 13, true);
    if (
      isMasterPassengerPopulated(nameInput, rowContainer, rawName) ||
      (await fastWaitForMatch(
        () => (isMasterPassengerPopulated(nameInput, rowContainer, rawName) ? true : null),
        30,
        2,
        rowContainer
      ))
    ) {
      return true;
    }
  }

  // 3. Last-resort verified DOM fallback only if CDP click & key did not populate
  const retryMatch = findMasterListOption(nameInput, rawName);
  const targetItem = (retryMatch && retryMatch.item) || (isVisible(found.item) ? found.item : null);
  if (targetItem) {
    const recheckText = extractMasterOptionNameOnly(targetItem.innerText || targetItem.textContent || '');
    if (recheckText && doesPassengerNameMatch(recheckText, rawName, 60)) {
      scrollOptionInsidePanelOnly(targetItem);
      const innerChild = Array.from(targetItem.querySelectorAll('span, div, strong, a')).find(
        (c) => isVisible(c) && getCleanText(c).length > 0
      );
      if (innerChild) dispatchDirectDomOptionClick(innerChild);
      dispatchDirectDomOptionClick(targetItem);
    }
  }

  const populated = Boolean(
    isMasterPassengerPopulated(nameInput, rowContainer, rawName) ||
      (await fastWaitForMatch(
        () => (isMasterPassengerPopulated(nameInput, rowContainer, rawName) ? true : null),
        45,
        2,
        rowContainer
      ))
  );

  // Safety rollback: if anything populated a DIFFERENT passenger name, wipe it immediately!
  const maxLen = nameInput.maxLength > 0 ? nameInput.maxLength : 16;
  if ((nameInput.value || '').trim() && !doesPassengerNameMatch(nameInput.value, rawName, maxLen)) {
    clearMismatchedPassengerRow(nameInput, rowContainer);
    return false;
  }

  return populated;
}

async function waitMasterOptionAfterQuery(nameInput, rawName, waitMs, preTypePanelSig = '') {
  // Single uninterrupted MutationObserver wait — wakes in <0.2ms the instant PrimeNG renders the Master List <li>!
  const outcome = await fastWaitForMatch(() => {
    const match = findMasterListOption(nameInput, rawName);
    if (match) return { found: match };
    const curSig = getMasterOptionsPanelSignature(nameInput);
    if (curSig && curSig !== preTypePanelSig) {
      return { panelOpenNoMatch: true };
    }
    return null;
  }, waitMs, 2);

  if (outcome && outcome.found) return outcome.found;
  if (outcome && outcome.panelOpenNoMatch) {
    await sleep(4);
    return findMasterListOption(nameInput, rawName);
  }
  return null;
}

async function trySelectFromMasterListFast(
  nameInput,
  rowContainer,
  rawName,
  upperName,
  mustUseMasterList,
  onDebounceIdleWork = null
) {
  // 0ms focus + immediate trusted burst typing (eliminates 80-150ms pre-typing mouse/dropdown wait!)
  focusElementForBackgroundDom(nameInput);

  const alreadyOpenMatch = findMasterListOption(nameInput, rawName);
  if (alreadyOpenMatch) {
    if (typeof onDebounceIdleWork === 'function') onDebounceIdleWork();
    return clickMasterOptionAtomically(alreadyOpenMatch, nameInput, rowContainer, rawName);
  }

  const words = upperName.split(' ').filter(Boolean);
  const firstWord = words[0] || upperName;
  const primaryQuery = firstWord.length >= 2 ? firstWord : upperName.slice(0, Math.min(upperName.length, 6));

  const preTypeSig = getMasterOptionsPanelSignature(nameInput);
  const usedTrustedType = await typeTextForAutocomplete(nameInput, primaryQuery, false);
  if (!usedTrustedType) {
    nudgeAutocompleteEvents(nameInput, primaryQuery);
  }

  if (typeof onDebounceIdleWork === 'function') {
    onDebounceIdleWork();
  }

  let found = await waitMasterOptionAfterQuery(
    nameInput,
    rawName,
    mustUseMasterList ? 420 : 320,
    preTypeSig
  );
  if (found) {
    return clickMasterOptionAtomically(found, nameInput, rowContainer, rawName);
  }

  // Optional 3-letter prefix fallback only if no suggestions panel opened at all
  const shortPrefix = firstWord.length > 3 ? firstWord.slice(0, 3) : '';
  if (mustUseMasterList && shortPrefix && shortPrefix !== primaryQuery && !hasAnyVisibleMasterOption(nameInput)) {
    const preShortSig = getMasterOptionsPanelSignature(nameInput);
    const usedTrustedShort = await typeTextForAutocomplete(nameInput, shortPrefix, false);
    if (!usedTrustedShort) {
      nudgeAutocompleteEvents(nameInput, shortPrefix);
    }
    found = await waitMasterOptionAfterQuery(nameInput, rawName, 340, preShortSig);
    if (found) {
      return clickMasterOptionAtomically(found, nameInput, rowContainer, rawName);
    }
  }

  await closeOpenMasterListPanels(nameInput);
  return false;
}

function inputDispatchChangeAndBlur(inp) {
  if (!inp) return;
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  inp.blur();
}

function findFirstIncompletePassengerRow(psgnsToFill) {
  const inputs = getPassengerNameInputs();
  const countToCheck = Math.max(1, psgnsToFill.length);

  for (let i = 0; i < countToCheck; i++) {
    const rawEntry = psgnsToFill[i];
    const p = typeof rawEntry === 'string' ? { name: rawEntry } : rawEntry || {};
    const expectedName = (p.name || '').trim();
    const label = (expectedName || `Passenger ${i + 1}`).toUpperCase();
    const nameInput = inputs[i];
    if (!nameInput) return { rowIndex: i, label, focusEl: null, nameMismatch: false };

    const rowContainer = findPassengerRowContainer(nameInput);
    const { ageInput, genderSelect } = getPassengerRowFields(rowContainer);

    const currentVal = (nameInput.value || '').trim();
    const maxLen = nameInput.maxLength > 0 ? nameInput.maxLength : 16;
    const namePresent = currentVal.length >= 2;
    const nameMatchesPlan = expectedName
      ? doesPassengerNameMatch(currentVal, expectedName, maxLen)
      : namePresent;
    const nameMismatch = Boolean(expectedName && currentVal.length > 0 && !nameMatchesPlan);

    const ageVal = ageInput ? (ageInput.value || '').trim() : '';
    const ageOk = !ageInput || (/^\d+$/.test(ageVal) && parseInt(ageVal, 10) > 0);
    const genderOk = !genderSelect || isSelectPopulated(genderSelect);

    if (!namePresent || !nameMatchesPlan || !ageOk || !genderOk) {
      return {
        rowIndex: i,
        label,
        expectedName,
        nameInput,
        rowContainer,
        nameMismatch,
        focusEl: !namePresent || !nameMatchesPlan ? nameInput : !ageOk ? ageInput : genderSelect
      };
    }
  }
  return null;
}

async function fillSinglePassenger(rowIndex, passengerObj, onDebounceIdleWork = null) {
  const p = typeof passengerObj === 'string' ? { name: passengerObj } : passengerObj;
  const rawName = (p.name || '').trim().replace(/\s+/g, ' ');
  if (!rawName) return false;
  const upperName = rawName.toUpperCase();

  const hasManualAgeAndGender =
    Boolean(p.age && /^\d+$/.test(String(p.age).trim())) &&
    Boolean(p.gender && String(p.gender).trim());
  const mustUseMasterList = !hasManualAgeAndGender;

  if (rowIndex > 0 && getPassengerNameInputs().length <= rowIndex) {
    const addBtn = findAddPassengerBtn();
    if (addBtn) {
      await fastFillClick(addBtn);
      const grewFast = await fastWaitForMatch(() => getPassengerNameInputs().length > rowIndex, 280, 3);
      if (!grewFast) {
        dispatchDirectDomOptionClick(addBtn);
        await fastWaitForMatch(() => getPassengerNameInputs().length > rowIndex, 180, 3);
      }
    }
  }

  const nameInput = getPassengerNameInputs()[rowIndex];
  if (!nameInput) return false;

  const rowContainer = findPassengerRowContainer(nameInput);
  scrollIntoViewIfNeeded(nameInput, 20);

  const maxLen = nameInput.maxLength > 0 ? nameInput.maxLength : 16;
  const existingVal = (nameInput.value || '').trim();
  if (existingVal && !doesPassengerNameMatch(existingVal, rawName, maxLen)) {
    clearMismatchedPassengerRow(nameInput, rowContainer);
  }

  const { ageInput, genderSelect, berthSelect } = getPassengerRowFields(rowContainer);

  // Fast Direct Path (~18ms): when manual Age & Gender are already provided, fill directly without waiting on Master List!
  if (hasManualAgeAndGender) {
    if (typeof onDebounceIdleWork === 'function') onDebounceIdleWork();
    if (genderSelect) setSelectByText(genderSelect, p.gender);
    if (berthSelect && p.berth) setSelectByText(berthSelect, p.berth);
    const targetTruncName = upperName.slice(0, maxLen);
    await fillInputInstant(nameInput, targetTruncName);
    if (ageInput) await fillInputInstant(ageInput, String(p.age).trim());
    await closeOpenMasterListPanels(nameInput);
    return true;
  }

  if (isMasterPassengerPopulated(nameInput, rowContainer, rawName)) {
    if (typeof onDebounceIdleWork === 'function') onDebounceIdleWork();
    if (berthSelect && p.berth) setSelectByText(berthSelect, p.berth);
    await closeOpenMasterListPanels(nameInput);
    return true;
  }

  const masterSelected = await trySelectFromMasterListFast(
    nameInput,
    rowContainer,
    rawName,
    upperName,
    mustUseMasterList,
    onDebounceIdleWork
  );

  if (masterSelected || isMasterPassengerPopulated(nameInput, rowContainer, rawName)) {
    if (ageInput && p.age && !(ageInput.value || '').trim()) {
      await fillInputInstant(ageInput, String(p.age).trim());
    }
    if (genderSelect && p.gender && !isSelectPopulated(genderSelect)) {
      setSelectByText(genderSelect, p.gender);
    }
    if (berthSelect && p.berth) {
      setSelectByText(berthSelect, p.berth);
    }
    await closeOpenMasterListPanels(nameInput);
    return true;
  }

  // Always close any open Master List dropdown before returning so lower page clicks never hit a floating option!
  await closeOpenMasterListPanels(nameInput);
  const targetTruncName = upperName.slice(0, maxLen);

  // First Master List XHR catch-up window: put the exact target name in the input cleanly
  if (mustUseMasterList && !psgnMasterRetryUsed) {
    await fillInputInstant(nameInput, targetTruncName);
    return false;
  }

  // Not in Master List: insert exact Name + any provided Age/Gender/Berth in one pass
  await fillInputInstant(nameInput, targetTruncName);

  if (ageInput && p.age && !(ageInput.value || '').trim()) {
    await fillInputInstant(ageInput, String(p.age).trim());
  }
  if (genderSelect && p.gender) setSelectByText(genderSelect, p.gender);
  if (berthSelect && p.berth) setSelectByText(berthSelect, p.berth);

  return true;
}

// --- Stage 6 Helpers: High-Speed Payment Options Page (QR-Scan / Credit Card / Netbanking / E-Wallet) ---
function parseRgb(colorStr) {
  const m = (colorStr || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  return { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10), a: m[4] !== undefined ? parseFloat(m[4]) : 1 };
}

function getEffectiveBgSum(el) {
  let curr = el;
  for (let depth = 0; depth < 4 && curr && curr !== document.body; depth++) {
    const rgb = parseRgb(window.getComputedStyle(curr).backgroundColor);
    if (rgb && rgb.a >= 0.4) return rgb.r + rgb.g + rgb.b;
    curr = curr.parentElement;
  }
  return 765;
}

function hasSelectPaymentTypeToast() {
  const toasts = Array.from(
    document.querySelectorAll('p-toastitem, .ui-toast-message, .p-toast-message, [role="alert"], .error-msg')
  ).filter(isVisible);
  return toasts.some((el) => {
    const t = getCleanText(el);
    return (
      t.includes('select payment') ||
      t.includes('payment type') ||
      t.includes('payment option') ||
      t.includes('select bank') ||
      t.includes('choose payment')
    );
  });
}

async function inspectStage6PaymentErrorToast() {
  // Strictly inspect real floating PrimeNG toasts / modal error popups — NEVER static .error-msg disclaimer lines!
  const banners = Array.from(
    document.querySelectorAll(
      'p-toastitem, .ui-toast-message, .p-toast-message, .jq-toast-single, p-messages .ui-messages-error, p-messages .p-message-error, p-toast [role="alert"], .ui-toast [role="alert"], .p-toast [role="alert"]'
    )
  ).filter(isVisible);

  for (const el of banners) {
    const txt = getCleanText(el);
    if (!txt || isUnderProcessMessageText(txt)) continue;
    // Ignore static advisory / refund-policy copy if ever rendered inside a message box
    if (
      /\b(do\s+not\s+(?:close|refresh|press\s+back)|in\s+case\s+of\s+(?:payment|transaction)|will\s+be\s+refunded|pg\s*charges)\b/i.test(
        txt
      )
    ) {
      continue;
    }

    const dismissAllVisibleToasts = async () => {
      const closeBtns = Array.from(
        document.querySelectorAll(
          'p-toastitem .ui-toast-close-icon, p-toastitem .p-toast-icon-close, .ui-toast-close-icon, .p-toast-icon-close'
        )
      ).filter(isVisible);
      for (const btn of closeBtns) {
        await dispatchZeroScrollClick(btn);
      }
    };

    if (
      txt.includes('select payment') ||
      txt.includes('payment type') ||
      txt.includes('payment option') ||
      txt.includes('select bank') ||
      txt.includes('choose payment')
    ) {
      await dismissAllVisibleToasts();
      return 'select_payment';
    }

    const cls = `${typeof el.className === 'string' ? el.className : ''} ${
      el.parentElement && typeof el.parentElement.className === 'string' ? el.parentElement.className : ''
    }`;
    const rgb = parseRgb(window.getComputedStyle(el).backgroundColor);
    const isPinkErrorBg = Boolean(rgb && rgb.a >= 0.4 && rgb.r > 220 && rgb.r - rgb.g > 25);
    const isErrorBanner =
      isPinkErrorBg ||
      /\b(ui-toast-message-error|p-toast-message-error|ui-messages-error|p-message-error)\b/i.test(cls) ||
      Boolean(el.querySelector('.pi-times, .fa-times-circle')) ||
      /\b(undefined|unable to process|service unavailable|error\s+occurred|transaction\s+failed|gateway\s+error|try\s+after)\b/i.test(
        txt
      );

    if (isErrorBanner) {
      await dismissAllVisibleToasts();
      return 'gateway_error';
    }
  }
  return 'none';
}

let stage6BoundsCache = null;
function invalidateStage6Cache() {
  stage6BoundsCache = null;
}

function getPaymentMethodsTopY() {
  if (stage6BoundsCache && typeof stage6BoundsCache.minTopY === 'number') {
    return stage6BoundsCache.minTopY;
  }
  const nodes = document.querySelectorAll('h1, h2, h3, h4, strong, span, div');
  let topY = null;
  for (const el of nodes) {
    const raw = el.textContent;
    if (!raw || raw.length > 48 || !/payment\s+(?:method|option)/i.test(raw)) continue;
    if (!isVisible(el) || el.closest('header, app-header, nav, .h_container, #pay-type, .pay-type, .bank-type')) continue;
    const t = getCleanText(el);
    if (/^(?:payment\s+methods?|select\s+payment\s+method|payment\s+options?)\s*:?$/i.test(t)) {
      // Exclude the static "PAYMENT METHODS" / "PAYMENT OPTIONS" heading bar itself!
      topY = el.getBoundingClientRect().bottom - 2;
      break;
    }
  }
  if (topY === null) {
    const hdr = document.querySelector('app-header, header, .h_container');
    topY = hdr && isVisible(hdr) ? Math.min(115, Math.max(0, hdr.getBoundingClientRect().bottom - 4)) : 40;
  }
  stage6BoundsCache = { ...(stage6BoundsCache || {}), minTopY: topY };
  return topY;
}

function getCachedLeftPaymentColumnEl() {
  if (stage6BoundsCache && stage6BoundsCache.leftColChecked) {
    return stage6BoundsCache.leftColEl || null;
  }
  let colEl = document.querySelector('#pay-type, .pay-type');
  if (!colEl || !isVisible(colEl)) {
    colEl = null;
    const vw = window.innerWidth || 1280;
    const sampleBankType = Array.from(document.querySelectorAll('.bank-type')).find(
      (el) => isVisible(el) && el.getBoundingClientRect().left <= vw * 0.42
    );
    if (sampleBankType) {
      let curr = sampleBankType.parentElement;
      for (let d = 0; d < 5 && curr && curr !== document.body; d++) {
        const r = curr.getBoundingClientRect();
        if (r.width > vw * 0.46) break;
        if (curr.querySelectorAll('.bank-type').length >= 2) {
          colEl = curr;
          break;
        }
        curr = curr.parentElement;
      }
    }
  }
  stage6BoundsCache = { ...(stage6BoundsCache || {}), leftColChecked: true, leftColEl: colEl };
  return colEl;
}

function findLeftPaymentTab(matcherFn) {
  const minTopY = getPaymentMethodsTopY();
  const maxLeftX = (window.innerWidth || 1280) * 0.42;
  const leftCol = getCachedLeftPaymentColumnEl();
  const searchRoot = leftCol || document;
  const matches = [];

  for (const el of searchRoot.querySelectorAll('div, span, li, a, label, strong, button')) {
    const raw = el.textContent;
    if (!raw || raw.length > 130) continue;
    if (!isVisible(el)) continue;
    if (el.closest('header, app-header, nav, .h_container, h1, h2, h3, h4')) continue;
    const r = el.getBoundingClientRect();
    if (r.top < Math.max(0, minTopY - 4) || r.left > maxLeftX || r.width < 30 || r.height < 14 || r.height > 125) {
      continue;
    }
    const t = getSpacedText(el) || getCleanText(el);
    if (!t || t.length > 105) continue;
    if (/^(?:\d+\.?\s*)?payment\s+(?:options?|methods?)\s*:?$/i.test(t)) continue;
    if (matcherFn(t)) {
      const inBankType = Boolean(el.closest('.bank-type, #pay-type, .pay-type, [role="tab"]')) ? 0 : 1;
      matches.push({ el, inBankType, len: t.length });
    }
  }

  if (matches.length === 0) return null;
  matches.sort((a, b) => (a.inBankType !== b.inBankType ? a.inBankType - b.inBankType : a.len - b.len));
  return matches[0].el;
}

function isSingleLeftPaymentTabContainer(el, matcherFn) {
  if (!el || !isVisible(el)) return false;
  const r = el.getBoundingClientRect();
  if (r.height > 125 || r.width > (window.innerWidth || 1280) * 0.44) return false;
  if (el.querySelectorAll('.bank-type').length >= 2) return false;
  if (el.classList && el.classList.contains('bank-type')) return true;
  const txt = getSpacedText(el) || getCleanText(el);
  if (!txt || txt.length > 115 || !matcherFn(txt)) return false;
  const distinctTabs = [
    txt.includes('irctc ipay'),
    txt.includes('multiple payment'),
    txt.includes('debit card with pin'),
    /^netbanking\b/i.test(txt),
    txt.includes('wallets / cash card'),
    /\be-?\s*wallet\b/i.test(txt) && !txt.includes('wallets / cash card'),
    /^(?:bhim|upi\s*\/\s*ussd)\b/i.test(txt)
  ].filter(Boolean).length;
  return distinctTabs <= 1;
}

function isInsideLeftPaymentTabColumn(el) {
  if (!el) return false;
  const leftCol = getCachedLeftPaymentColumnEl();
  if (leftCol) return leftCol.contains(el);
  return Boolean(el.closest('#pay-type, .pay-type'));
}

function getRightGatewayPaneSignature() {
  const minTopY = getPaymentMethodsTopY();
  const minLeftX = getRightGatewayMinLeftX();
  const maxCardWidth = Math.max(1150, Math.round((window.innerWidth || 1280) * 0.72));
  const labels = [];
  for (const el of document.querySelectorAll('img, div, li, label, span, strong')) {
    if (!isVisible(el) || el.closest('header, app-header, nav, .h_container')) continue;
    if (isInsideLeftPaymentTabColumn(el)) continue;
    const r = el.getBoundingClientRect();
    if (
      r.bottom < Math.max(0, minTopY) ||
      r.left < minLeftX ||
      r.width < 36 ||
      r.width > maxCardWidth ||
      r.height < 16 ||
      r.height > 260
    ) {
      continue;
    }
    const t = getGatewayElementTextWithLogoAlt(el);
    if (!t || t.length > 260 || t.includes('pay & book') || t === 'back' || t.includes('journey summary')) continue;
    if (!labels.includes(t)) labels.push(t);
    if (labels.length >= 8) break;
  }
  return labels.join('|');
}

function findSingleLeftTabRow(innerTab, matcherFn) {
  if (!innerTab) return null;
  let curr = innerTab.parentElement;
  let best = null;
  for (let d = 0; d < 5 && curr && curr !== document.body; d++) {
    if (isSingleLeftPaymentTabContainer(curr, matcherFn)) {
      best = curr;
    }
    curr = curr.parentElement;
  }
  return best;
}

async function clickLeftPaymentTab(matcherFn, readyCheckFn = null, maxWaitMs = 150) {
  if (readyCheckFn && readyCheckFn()) return true;
  const innerTab = findLeftPaymentTab(matcherFn);
  if (!innerTab) return false;

  const bankTypeEl = innerTab.closest('.bank-type, li, [role="tab"]');
  const validBankType =
    bankTypeEl && isSingleLeftPaymentTabContainer(bankTypeEl, matcherFn) ? bankTypeEl : null;
  const rowTab = validBankType || findSingleLeftTabRow(innerTab, matcherFn);

  // 1. Click innerTab FIRST (exact visible text inside .bank-type) so trusted CDP_CLICK bubbles through .bank-type cleanly!
  await fastFillClick(innerTab);
  invalidateStage6Cache();
  if (!readyCheckFn || readyCheckFn()) return true;

  let ok = await fastWaitForMatch(
    () => {
      invalidateStage6Cache();
      return readyCheckFn() ? true : null;
    },
    Math.min(55, maxWaitMs),
    2
  );

  if (!ok && rowTab && rowTab !== innerTab && isVisible(rowTab)) {
    await fastFillClick(rowTab);
    invalidateStage6Cache();
    ok = await fastWaitForMatch(
      () => {
        invalidateStage6Cache();
        return readyCheckFn() ? true : null;
      },
      55,
      2
    );
  }

  // 2. Last-resort DOM fallback only if hardware clicks didn't switch the pane
  if (!ok) {
    dispatchDirectDomOptionClick(innerTab);
    if (rowTab && rowTab !== innerTab && isVisible(rowTab)) {
      dispatchDirectDomOptionClick(rowTab);
    }
    invalidateStage6Cache();
    ok = await fastWaitForMatch(
      () => {
        invalidateStage6Cache();
        return readyCheckFn() ? true : null;
      },
      35,
      2
    );
  }
  return Boolean(ok || readyCheckFn());
}

function getRightGatewayMinLeftX() {
  if (stage6BoundsCache && typeof stage6BoundsCache.minLeftX === 'number') {
    return stage6BoundsCache.minLeftX;
  }
  const vw = window.innerWidth || 1280;
  const leftCol = getCachedLeftPaymentColumnEl();
  if (leftCol) {
    const lr = leftCol.getBoundingClientRect();
    if (lr.width >= 60 && lr.right > vw * 0.1 && lr.right < vw * 0.48) {
      const minX = lr.right - 4;
      stage6BoundsCache = { ...(stage6BoundsCache || {}), minLeftX: minX };
      return minX;
    }
  }
  const matcher = (t) =>
    t.includes('multiple payment') ||
    t.includes('netbanking') ||
    t.includes('irctc ipay') ||
    /\bbhim\b/i.test(t);
  const sampleLeftTab = findLeftPaymentTab(matcher);
  let minX = vw * 0.18;
  if (sampleLeftTab) {
    const bankTypeEl = sampleLeftTab.closest('.bank-type, li, [role="tab"]');
    const rowTab =
      (bankTypeEl && isSingleLeftPaymentTabContainer(bankTypeEl, matcher) && bankTypeEl) ||
      findSingleLeftTabRow(sampleLeftTab, matcher);
    const tabBox = rowTab || sampleLeftTab;
    const r = tabBox.getBoundingClientRect();
    if (r.width >= 60 && r.right > vw * 0.1 && r.right < vw * 0.48) {
      minX = r.right - 4;
    }
  }
  stage6BoundsCache = { ...(stage6BoundsCache || {}), minLeftX: minX };
  return minX;
}

function isSafeFromForeignLabel(el, cardEl) {
  if (!el || !cardEl) return false;
  const lbl = el.closest('label');
  if (!lbl) return true;
  const forId = lbl.getAttribute('for');
  if (!forId) return true;
  const linkedInput = document.getElementById(forId);
  return !linkedInput || cardEl.contains(linkedInput);
}

const GATEWAY_SRC_BRAND_TOKENS = [
  ['paytm', 'paytm'],
  ['phonepe', 'phonepe'],
  ['phone_pe', 'phonepe'],
  ['phone-pe', 'phonepe'],
  ['payubiz', 'payubiz'],
  ['payu', 'payu'],
  ['razorpay', 'razorpay'],
  ['amazon', 'amazon pay'],
  ['pinelabs', 'pine labs'],
  ['pine_labs', 'pine labs'],
  ['cashfree', 'cashfree'],
  ['easebuzz', 'easebuzz'],
  ['safexpay', 'safexpay'],
  ['ccavenue', 'ccavenue'],
  ['billdesk', 'billdesk'],
  ['mobikwik', 'mobikwik'],
  ['freecharge', 'freecharge'],
  ['airtel', 'airtel payments'],
  ['ipay', 'irctc ipay'],
  ['hdfc', 'hdfc'],
  ['axis', 'axis'],
  ['icici', 'icici'],
  ['kotak', 'kotak'],
  ['indusind', 'indusind'],
  ['amex', 'amex'],
  ['federal', 'federal bank'],
  ['sbi', 'sbi']
];

function getGatewayElementTextWithLogoAlt(el) {
  const base = getSpacedText(el) || getCleanText(el);
  if (!el) return base;
  const imgs = el.tagName === 'IMG' ? [el] : Array.from(el.querySelectorAll('img'));
  if (imgs.length === 0) return base;
  const imgLabels = [];
  for (const img of imgs) {
    const altOrTitle = normalize(img.getAttribute('alt') || img.getAttribute('title') || '');
    if (altOrTitle && altOrTitle.length <= 40 && !base.includes(altOrTitle)) {
      imgLabels.push(altOrTitle);
    }
    const srcLow = (img.getAttribute('src') || '').toLowerCase();
    if (srcLow) {
      for (const [needle, brand] of GATEWAY_SRC_BRAND_TOKENS) {
        if (srcLow.includes(needle) && !base.includes(brand) && !imgLabels.includes(brand)) {
          imgLabels.push(brand);
        }
      }
    }
  }
  if (imgLabels.length === 0) return base;
  return normalize(`${imgLabels.join(' ')} ${base}`);
}

function hasCardLikeVisualFrame(el) {
  if (!el) return false;
  const cs = window.getComputedStyle(el);
  if (
    parseFloat(cs.borderTopWidth) >= 0.5 ||
    parseFloat(cs.borderBottomWidth) >= 0.5 ||
    parseFloat(cs.borderLeftWidth) >= 0.5
  ) {
    return true;
  }
  if (cs.boxShadow && cs.boxShadow !== 'none') return true;
  const cls = typeof el.className === 'string' ? el.className : '';
  return /\b(bank-box|bank-type|bank-text|payment-box|col-pad|border-all|card)\b/i.test(cls);
}

function findRightGatewayCard(matchTextFn, rejectTextFn = null, keywordHint = '') {
  const minTopY = getPaymentMethodsTopY();
  const minLeftX = getRightGatewayMinLeftX();
  const maxCardWidth = Math.max(1150, Math.round((window.innerWidth || 1280) * 0.72));
  const hintLow = keywordHint ? String(keywordHint).toLowerCase() : '';
  const scored = [];

  for (const el of document.querySelectorAll('img, span, div, label, p, strong, li, button')) {
    if (hintLow) {
      if (el.tagName === 'IMG') {
        const meta = `${el.getAttribute('alt') || ''} ${el.getAttribute('title') || ''} ${el.getAttribute('src') || ''}`.toLowerCase();
        if (!meta.includes(hintLow)) continue;
      } else {
        const raw = (el.textContent || '').toLowerCase();
        const hasHintInText = raw.includes(hintLow);
        const hasHintInImg =
          !hasHintInText &&
          Array.from(el.querySelectorAll('img')).some((img) => {
            const meta = `${img.getAttribute('alt') || ''} ${img.getAttribute('title') || ''} ${img.getAttribute('src') || ''}`.toLowerCase();
            return meta.includes(hintLow);
          });
        if (!hasHintInText && !hasHintInImg) continue;
      }
    }

    if (!isVisible(el)) continue;
    if (el.closest('header, app-header, nav, .h_container')) continue;
    if (isInsideLeftPaymentTabColumn(el)) continue;

    const r = el.getBoundingClientRect();
    if (r.bottom < Math.max(0, minTopY) || r.left < minLeftX) continue;

    // ALWAYS merge img alt/title/src brand tokens so substrings like "pay" in "payment" never hide logo brands!
    const txt = getGatewayElementTextWithLogoAlt(el);
    if (!txt || txt.length > 460 || txt.includes('pay & book') || txt === 'back') continue;
    if (txt.includes('journey summary') || txt.includes('fare summary')) continue;
    if (rejectTextFn && rejectTextFn(txt)) continue;
    if (matchTextFn(txt)) {
      scored.push({ el, len: txt.length });
    }
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => a.len - b.len);

  const innerEl = scored[0].el;
  let clickableBindingEl = null;
  let bestFramedCard = null;
  let cardEl = innerEl.tagName === 'IMG' && innerEl.parentElement ? innerEl.parentElement : innerEl;
  let curr = innerEl.parentElement;

  // Walk up to the OUTERMOST single-gateway card container while ALWAYS inspecting logo src/alt for rival siblings!
  while (curr && curr !== document.body) {
    if (!isVisible(curr) || isInsideLeftPaymentTabColumn(curr)) break;
    const txt = getGatewayElementTextWithLogoAlt(curr);
    if (
      !matchTextFn(txt) ||
      txt.length > 520 ||
      (rejectTextFn && rejectTextFn(txt)) ||
      txt.includes('pay & book') ||
      txt.includes('journey summary') ||
      txt.includes('fare summary')
    ) {
      break;
    }

    const r = curr.getBoundingClientRect();
    if (r.left < minLeftX - 16 || r.width > maxCardWidth || r.height > 260) break;
    if (curr.querySelectorAll('input[type="radio"], p-radiobutton, [role="radio"]').length >= 2) break;
    if (curr.querySelectorAll('.bank-box, .bank-type').length >= 2) break;

    const childFramedCards = Array.from(curr.children).filter((ch) => {
      if (!isVisible(ch)) return false;
      const cr = ch.getBoundingClientRect();
      if (cr.width < 100 || cr.height < 30) return false;
      return (
        hasCardLikeVisualFrame(ch) ||
        Array.from(ch.children).some((g) => isVisible(g) && hasCardLikeVisualFrame(g))
      );
    });
    if (childFramedCards.length >= 2) break;

    if (
      !clickableBindingEl &&
      curr.matches('.bank-type, .bank-box, label, li, [role="radio"], [role="button"]')
    ) {
      clickableBindingEl = curr;
    }

    cardEl = curr;
    if (hasCardLikeVisualFrame(curr) && r.width >= 100 && r.height >= 30) {
      bestFramedCard = curr;
    }
    curr = curr.parentElement;
  }

  const resolvedCard = bestFramedCard || cardEl;
  return {
    innerEl,
    directParent: clickableBindingEl || innerEl.parentElement || innerEl,
    cardEl: resolvedCard
  };
}

function isNoticeBannerNotGatewayCard(txt) {
  if (!txt) return true;
  return /(?:\bplease\s+note\b|\bnote\s*:|\bin\s+case\s+of\s+(?:payment|transaction)\b|\bdo\s+not\s+(?:close|refresh|press\s+back)\b|\bwill\s+be\s+refunded\b|\bfor\s+any\s+payment\s+related\b|\bdisclaimer\b)/i.test(
    txt
  );
}

function findSiblingGatewayCards(targetCardEl, isSameCardTextFn) {
  if (!targetCardEl) return [];
  const siblings = [];

  let listParent = targetCardEl.parentElement;
  for (let level = 0; level < 3 && listParent && listParent !== document.body; level++) {
    const parentTxt = getSpacedText(listParent) || getCleanText(listParent);
    if (parentTxt.includes('multiple payment') || parentTxt.includes('journey summary')) break;

    for (const child of Array.from(listParent.children)) {
      if (!isVisible(child) || child === targetCardEl || child.contains(targetCardEl)) continue;
      const txt = getGatewayElementTextWithLogoAlt(child);
      if (!txt || txt.includes('pay & book') || txt.includes('back') || isSameCardTextFn(txt)) continue;
      if (isNoticeBannerNotGatewayCard(txt)) continue;

      const r = child.getBoundingClientRect();
      if (r.width < 100 || r.height < 30 || r.height > 260) continue;

      let box = child;
      if (!hasCardLikeVisualFrame(box)) {
        const innerFramed = Array.from(child.querySelectorAll('div, li, label')).find((d) => {
          if (!isVisible(d)) return false;
          const dr = d.getBoundingClientRect();
          return hasCardLikeVisualFrame(d) && dr.width >= 100 && dr.height >= 30;
        });
        if (innerFramed) box = innerFramed;
      }

      if (!siblings.includes(box)) siblings.push(box);
    }

    if (siblings.length > 0) break;
    listParent = listParent.parentElement;
  }

  return siblings;
}

const EXPLICIT_ACTIVE_BANK_CLASS_RE =
  /\b(bank-active|active-bank|select-bank|selected-bank|bank-select|bank-selected|ui-state-active|p-highlight|p-radiobutton-checked)\b/i;

function isOtherSiblingCardSelected(cardInfo, isSameCardTextFn) {
  if (!cardInfo) return false;
  const { cardEl } = cardInfo;
  for (const other of findSiblingGatewayCards(cardEl, isSameCardTextFn)) {
    if (other.querySelector('input[type="radio"]:checked, [aria-checked="true"]')) return true;
    const otherCheck = other.querySelector('.fa-check-circle, .pi-check-circle, [class*="check-circle"]');
    if (otherCheck && isVisible(otherCheck)) return true;
    const cls = typeof other.className === 'string' ? other.className : '';
    if (EXPLICIT_ACTIVE_BANK_CLASS_RE.test(cls)) return true;
  }
  return false;
}

function snapshotGatewayCardVisualState(cardInfo) {
  if (!cardInfo || !cardInfo.cardEl) return null;
  const { cardEl } = cardInfo;
  const nodesToSnap = [cardEl];
  if (cardEl.parentElement && cardEl.parentElement !== document.body) {
    nodesToSnap.push(cardEl.parentElement);
  }
  for (const sub of cardEl.querySelectorAll('div, label, span, li, i, svg, img, input')) {
    if (nodesToSnap.length >= 16) break;
    if (sub.tagName === 'INPUT' || isVisible(sub)) nodesToSnap.push(sub);
  }

  const nodeSigs = nodesToSnap.map((n) => {
    const cs = window.getComputedStyle(n);
    const cls = typeof n.className === 'string' ? n.className : '';
    const checked = n.tagName === 'INPUT' ? Boolean(n.checked) : n.getAttribute('aria-checked') || '';
    return `${cls}|${checked}|${cs.backgroundColor}|${cs.borderTopColor}|${cs.borderTopWidth}|${cs.borderLeftColor}|${cs.borderLeftWidth}|${cs.outlineColor}|${cs.boxShadow}`;
  });

  const visibleIcons = Array.from(
    cardEl.querySelectorAll('img, svg, i, .fa-check-circle, .fa-check, .pi-check-circle, .pi-check, [class*="check"], [class*="tick"]')
  ).filter(isVisible).length;

  return {
    sig: nodeSigs.join('||'),
    bg: getEffectiveBgSum(cardEl),
    pBg: cardEl.parentElement ? getEffectiveBgSum(cardEl.parentElement) : 765,
    textLen: (getSpacedText(cardEl) || '').length,
    visibleIcons,
    radioChecked: Boolean(cardEl.querySelector('input[type="radio"]:checked, [aria-checked="true"]'))
  };
}

function didGatewayCardVisualStateChange(before, after) {
  if (!before || !after) return false;
  return (
    after.radioChecked !== before.radioChecked ||
    after.visibleIcons > before.visibleIcons ||
    after.sig !== before.sig ||
    Math.abs(after.bg - before.bg) >= 6 ||
    Math.abs(after.pBg - before.pBg) >= 6 ||
    after.textLen >= before.textLen + 6
  );
}

function hasSaturatedAccentBorder(el) {
  if (!el) return false;
  const cs = window.getComputedStyle(el);
  for (const [w, col] of [
    [cs.borderTopWidth, cs.borderTopColor],
    [cs.borderLeftWidth, cs.borderLeftColor]
  ]) {
    if (parseFloat(w) < 1) continue;
    const rgb = parseRgb(col);
    if (rgb && rgb.a >= 0.45 && Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b) >= 38) {
      return true;
    }
  }
  return false;
}

// Strict dynamic selection check: NEVER treats static fee text ("UPI: NIL", "PG Charges", "% + GST") as selected!
function isGatewayCardSelected(cardInfo, isSameCardTextFn, rejectTextFn = null) {
  if (!cardInfo) return false;
  const { innerEl, cardEl } = cardInfo;
  const txt = getGatewayElementTextWithLogoAlt(cardEl);

  if (!isSameCardTextFn(txt) || (rejectTextFn && rejectTextFn(txt)) || isOtherSiblingCardSelected(cardInfo, isSameCardTextFn)) {
    return false;
  }
  if (cardEl.querySelector('input[type="radio"]:checked, [aria-checked="true"]')) {
    return true;
  }

  const siblings = findSiblingGatewayCards(cardEl, isSameCardTextFn);

  const checkIcon = cardEl.querySelector('.fa-check-circle, .pi-check-circle, [class*="check-circle"]');
  if (
    checkIcon &&
    isVisible(checkIcon) &&
    (siblings.length === 0 ||
      !siblings.every((s) => {
        const sc = s.querySelector('.fa-check-circle, .pi-check-circle, [class*="check-circle"]');
        return Boolean(sc && isVisible(sc));
      }))
  ) {
    return true;
  }

  let node = innerEl;
  let passedCard = 0;
  while (node && node !== document.body && passedCard <= 1) {
    const cls = typeof node.className === 'string' ? node.className : '';
    if (EXPLICIT_ACTIVE_BANK_CLASS_RE.test(cls)) {
      return true;
    }
    if (
      /\b(selected|active)\b/i.test(cls) &&
      siblings.length > 0 &&
      !siblings.some((s) => /\b(selected|active)\b/i.test(typeof s.className === 'string' ? s.className : ''))
    ) {
      return true;
    }
    if (node === cardEl) passedCard = 1;
    else if (passedCard === 1) passedCard = 2;
    node = node.parentElement;
  }

  const cardBgSum = getEffectiveBgSum(cardEl);
  const cardCs = window.getComputedStyle(cardEl);
  const cardBorderSig = `${cardCs.borderTopColor}|${cardCs.borderTopWidth}|${cardCs.borderLeftColor}|${cardCs.borderLeftWidth}`;
  const cardShadow = cardCs.boxShadow || '';

  if (siblings.length > 0) {
    if (Math.max(...siblings.map(getEffectiveBgSum)) - cardBgSum >= 12) return true;
    const siblingBorderSigs = siblings.map((s) => {
      const scs = window.getComputedStyle(s);
      return `${scs.borderTopColor}|${scs.borderTopWidth}|${scs.borderLeftColor}|${scs.borderLeftWidth}`;
    });
    if (cardBorderSig && siblingBorderSigs.every((b) => b !== cardBorderSig)) return true;
    if (cardShadow && cardShadow !== 'none' && siblings.every((s) => (window.getComputedStyle(s).boxShadow || '') !== cardShadow)) {
      return true;
    }
  } else {
    if (hasSaturatedAccentBorder(cardEl) || (cardBgSum >= 520 && cardBgSum <= 718)) {
      return true;
    }
  }

  return false;
}

async function clickGatewayCardDomHierarchy(cardInfo, findFn, isSameTextFn, rejectTextFn, beforeSnap) {
  const { innerEl, directParent, cardEl } = cardInfo;
  const cardTxt = getGatewayElementTextWithLogoAlt(cardEl);
  if (!isSameTextFn(cardTxt) || (rejectTextFn && rejectTextFn(cardTxt))) {
    return false;
  }
  scrollIntoViewIfNeeded(cardEl, 16);

  const checkConfirmed = () => {
    invalidateStage6Cache();
    const cur = findFn();
    if (!cur || isOtherSiblingCardSelected(cur, isSameTextFn)) return false;
    if (isGatewayCardSelected(cur, isSameTextFn, rejectTextFn)) return true;
    return Boolean(beforeSnap && didGatewayCardVisualStateChange(beforeSnap, snapshotGatewayCardVisualState(cur)));
  };

  const primeRadioBox = cardEl.querySelector('.ui-radiobutton-box, .p-radiobutton-box, [role="radio"]');
  const primaryTarget = [primeRadioBox, innerEl, directParent, cardEl].find(
    (cand) => cand && isVisible(cand) && !cand.closest('button, a') && isSafeFromForeignLabel(cand, cardEl)
  );
  if (!primaryTarget) return false;

  dispatchDirectDomOptionClick(primaryTarget);
  await Promise.resolve();
  if (checkConfirmed()) return true;

  const matchedAfterFirstPaint = await fastWaitForMatch(
    () => (checkConfirmed() ? true : null),
    26,
    3
  );
  if (matchedAfterFirstPaint) return true;

  if (directParent && directParent !== primaryTarget && isVisible(directParent) && isSafeFromForeignLabel(directParent, cardEl)) {
    dispatchDirectDomOptionClick(directParent);
    const matchedOnBinding = await fastWaitForMatch(
      () => (checkConfirmed() ? true : null),
      22,
      3
    );
    if (matchedOnBinding) return true;
  }

  return false;
}

async function clickGatewayCardCleanly(cardInfo, attempt) {
  const { innerEl, directParent, cardEl } = cardInfo;
  scrollIntoViewIfNeeded(cardEl, 20);
  const primeRadioBox = cardEl.querySelector('.ui-radiobutton-box, .p-radiobutton-box, [role="radio"]');

  if (attempt === 0) {
    const firstTarget = [primeRadioBox, innerEl, directParent, cardEl].find(
      (cand) => cand && isVisible(cand) && !cand.closest('button, a') && isSafeFromForeignLabel(cand, cardEl)
    );
    const clickedOk = await fastFillClick(firstTarget || cardEl);
    invalidateStage6Cache();
    return clickedOk;
  }

  const rect = cardEl.getBoundingClientRect();
  const cx = Math.round(rect.left + Math.min(72, rect.width * 0.34));
  const cy = Math.round(rect.top + rect.height * 0.5);
  const hitEl = document.elementFromPoint(cx, cy);
  const target = hitEl && cardEl.contains(hitEl) && isSafeFromForeignLabel(hitEl, cardEl) ? hitEl : cardEl;
  const clickedOk = await humanClick(target, {
    scrollMode: 'none',
    holdMin: 0,
    holdMax: 0,
    customPoint: { x: cx, y: cy },
    skipApproachMove: true,
    skipPostClickSleep: true,
    fastClick: true
  });
  invalidateStage6Cache();
  return clickedOk;
}

async function selectGatewayCardWithVerify(
  findFn,
  isSameTextFn,
  rejectTextFn,
  forceClick = false,
  allowPostHardwareClickSubmit = false,
  initialWaitMs = 60
) {
  invalidateStage6Cache();
  let card =
    findFn() ||
    (initialWaitMs > 0
      ? await fastWaitForMatch(() => {
          invalidateStage6Cache();
          return findFn();
        }, initialWaitMs, 3)
      : null);
  if (!card) return false;

  const beforeSnap = snapshotGatewayCardVisualState(card);

  if (
    !forceClick &&
    card.cardEl.querySelector('input[type="radio"]:checked') &&
    !isOtherSiblingCardSelected(card, isSameTextFn)
  ) {
    return true;
  }

  const isSelectedOrMutated = (updated) => {
    if (!updated || isOtherSiblingCardSelected(updated, isSameTextFn)) return false;
    if (isGatewayCardSelected(updated, isSameTextFn, rejectTextFn)) return true;
    const afterSnap = snapshotGatewayCardVisualState(updated);
    return didGatewayCardVisualStateChange(beforeSnap, afterSnap);
  };

  // 1. Single zero-lag trusted CDP_CLICK (~8ms) + fast 28ms reaction check (eliminates 3 x 170ms = 510ms stall!)
  let landedHardwareClicks = 0;
  const okFirst = await clickGatewayCardCleanly(card, 0);
  if (okFirst) landedHardwareClicks++;

  invalidateStage6Cache();
  let liveCard = findFn();
  if (
    isSelectedOrMutated(liveCard) ||
    (await fastWaitForMatch(() => {
      invalidateStage6Cache();
      return isSelectedOrMutated(findFn()) ? true : null;
    }, 28, 3))
  ) {
    if (!findPayAndBookBtn()) await fastWaitForMatch(findPayAndBookBtn, 32, 2);
    return true;
  }

  // Second crisp trusted click at center-left of cardEl (~8ms)
  invalidateStage6Cache();
  card = findFn();
  if (!card) return false;
  const okSecond = await clickGatewayCardCleanly(card, 1);
  if (okSecond) landedHardwareClicks++;

  invalidateStage6Cache();
  liveCard = findFn();
  if (isSelectedOrMutated(liveCard)) {
    if (!findPayAndBookBtn()) await fastWaitForMatch(findPayAndBookBtn, 32, 2);
    return true;
  }

  // Fast exit when card sets Angular model without CSS border mutation and Pay & Book is already live!
  if (
    !forceClick &&
    allowPostHardwareClickSubmit &&
    landedHardwareClicks >= 1 &&
    Boolean(findPayAndBookBtn()) &&
    liveCard &&
    !isOtherSiblingCardSelected(liveCard, isSameTextFn)
  ) {
    return true;
  }

  const confirmedSecond = await fastWaitForMatch(() => {
    invalidateStage6Cache();
    return isSelectedOrMutated(findFn()) ? true : null;
  }, 30, 3);
  if (confirmedSecond) {
    if (!findPayAndBookBtn()) await fastWaitForMatch(findPayAndBookBtn, 32, 2);
    return true;
  }

  // 2. Last-resort DOM fallback only if hardware CDP clicks didn't register
  if (!forceClick) {
    const domOk = await clickGatewayCardDomHierarchy(card, findFn, isSameTextFn, rejectTextFn, beforeSnap);
    invalidateStage6Cache();
    const liveAfterDom = findFn();
    if (domOk || isSelectedOrMutated(liveAfterDom)) {
      if (!findPayAndBookBtn()) await fastWaitForMatch(findPayAndBookBtn, 32, 2);
      return true;
    }
  }

  invalidateStage6Cache();
  const finalCheck = findFn();
  if (!finalCheck) return false;
  if (isSelectedOrMutated(finalCheck)) return true;

  if (
    allowPostHardwareClickSubmit &&
    landedHardwareClicks >= 1 &&
    Boolean(findPayAndBookBtn()) &&
    !isOtherSiblingCardSelected(finalCheck, isSameTextFn)
  ) {
    return true;
  }

  return false;
}

function hasAnyRightGatewayCardVisible() {
  if (findPaytmCard() || findPhonePeCard() || findPayuCard() || findPaytmUpiBhimCard() || findIpayNewCard()) {
    return true;
  }
  const minTopY = getPaymentMethodsTopY();
  const minLeftX = getRightGatewayMinLeftX();
  const maxCardWidth = Math.max(1150, Math.round((window.innerWidth || 1280) * 0.72));
  for (const el of document.querySelectorAll('div, li, label')) {
    if (!isVisible(el) || el.closest('header, app-header, nav, .h_container')) continue;
    if (isInsideLeftPaymentTabColumn(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom < Math.max(0, minTopY) || r.left < minLeftX) continue;
    if (r.width < 100 || r.width > maxCardWidth || r.height < 30 || r.height > 260) continue;
    if (!hasCardLikeVisualFrame(el)) continue;
    const txt = getGatewayElementTextWithLogoAlt(el);
    if (!txt || txt.length > 460 || txt.includes('pay & book') || txt === 'back') continue;
    if (txt.includes('journey summary') || txt.includes('fare summary') || isNoticeBannerNotGatewayCard(txt)) continue;
    return true;
  }
  return false;
}

function hasAnyLeftPaymentTabVisible() {
  return Boolean(
    findLeftPaymentTab(
      (t) =>
        t.includes('multiple payment') ||
        t.includes('irctc ipay') ||
        /\bbhim\b/i.test(t) ||
        t.includes('netbanking') ||
        t.includes('debit card') ||
        t.includes('wallets')
    )
  );
}

function findAllLeftPaymentTabRows() {
  const matchers = [
    (t) => t.includes('irctc ipay') && !t.includes('irctc ipay new'),
    (t) => t.includes('multiple payment') && !t.includes('irctc ipay'),
    (t) => (/\bbhim\b/i.test(t) || /\bupi\s*\/\s*ussd\b/i.test(t)) && !t.includes('irctc ipay') && !t.includes('multiple payment'),
    (t) => t === 'netbanking' || (t.startsWith('netbanking') && t.length <= 24),
    (t) => t.includes('debit card with pin'),
    (t) => t.includes('wallets / cash card'),
    isEwalletTabLabel
  ];
  const rows = [];
  for (const m of matchers) {
    const inner = findLeftPaymentTab(m);
    if (!inner) continue;
    const bt = inner.closest('.bank-type, li, [role="tab"]');
    const row = (bt && isSingleLeftPaymentTabContainer(bt, m) && bt) || findSingleLeftTabRow(inner, m) || inner;
    if (row && !rows.includes(row)) rows.push(row);
  }
  return rows;
}

function isLeftCategoryTabActive(matcherFn) {
  const innerTab = findLeftPaymentTab(matcherFn);
  if (!innerTab) return false;
  const bt = innerTab.closest('.bank-type, li, [role="tab"]');
  const rowTab =
    (bt && isSingleLeftPaymentTabContainer(bt, matcherFn) && bt) ||
    findSingleLeftTabRow(innerTab, matcherFn) ||
    innerTab;

  const siblingRows = findAllLeftPaymentTabRows().filter((r) => r !== rowTab);

  let node = innerTab;
  for (let d = 0; d < 5 && node && node !== document.body; d++) {
    const cls = typeof node.className === 'string' ? node.className : '';
    if (EXPLICIT_ACTIVE_BANK_CLASS_RE.test(cls)) {
      return true;
    }
    if (
      /\bactive\b/i.test(cls) &&
      siblingRows.length > 0 &&
      !siblingRows.some((s) => /\bactive\b/i.test(typeof s.className === 'string' ? s.className : ''))
    ) {
      return true;
    }
    if (node === rowTab) break;
    node = node.parentElement;
  }

  const tabBg = getEffectiveBgSum(rowTab);
  if (siblingRows.length > 0) {
    const maxSibBg = Math.max(...siblingRows.map(getEffectiveBgSum));
    if (maxSibBg - tabBg >= 14) return true;

    const cs = window.getComputedStyle(rowTab);
    if (parseFloat(cs.borderLeftWidth) >= 2) {
      const rgb = parseRgb(cs.borderLeftColor);
      const isVisibleColoredLeftBorder =
        Boolean(rgb && rgb.a >= 0.5 && Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b) >= 35);
      if (
        isVisibleColoredLeftBorder &&
        siblingRows.every((s) => window.getComputedStyle(s).borderLeftColor !== cs.borderLeftColor)
      ) {
        return true;
      }
    }
    return false;
  }

  return tabBg <= 650;
}

function isPaytmPrimaryMpsText(txt) {
  return Boolean(txt) && /^paytm\b/i.test(txt);
}
function isPaytmMpsText(txt) {
  return Boolean(txt) && (isPaytmPrimaryMpsText(txt) || /\bpaytm\b/i.test(txt));
}
function findPaytmCard() {
  return (
    findRightGatewayCard(isPaytmPrimaryMpsText, isNonPaytmGatewayText, 'paytm') ||
    findRightGatewayCard(isPaytmMpsText, isNonPaytmGatewayText, 'paytm')
  );
}

function isPhonePePrimaryMpsText(txt) {
  return Boolean(txt) && /^phone\s*pe\b/i.test(txt);
}
function isPhonePeMpsText(txt) {
  return Boolean(txt) && (isPhonePePrimaryMpsText(txt) || /\bphone\s*pe\b/i.test(txt));
}
function findPhonePeCard() {
  return (
    findRightGatewayCard(isPhonePePrimaryMpsText, isNonPhonePeGatewayText, 'phone') ||
    findRightGatewayCard(isPhonePeMpsText, isNonPhonePeGatewayText, 'phone')
  );
}

function isPayuPrimaryMpsText(txt) {
  return Boolean(txt) && /^(?:pay\s*u|payubiz)\b/i.test(txt);
}
function isPayuMpsText(txt) {
  return Boolean(txt) && (isPayuPrimaryMpsText(txt) || /\b(?:pay\s*u|payubiz)\b/i.test(txt));
}
function findPayuCard() {
  return (
    findRightGatewayCard(isPayuPrimaryMpsText, isNonPayuGatewayText, 'payu') ||
    findRightGatewayCard(isPayuMpsText, isNonPayuGatewayText, 'pay')
  );
}

function isPaytmUpiBhimText(txt) {
  return Boolean(txt) && /\bpaytm\b/i.test(txt);
}
function findPaytmUpiBhimCard() {
  return (
    findRightGatewayCard((t) => /^(?:paytm\s+upi|pay\s+using\s+bhim)\b/i.test(t), isNonPaytmGatewayText, 'paytm') ||
    findRightGatewayCard(isPaytmUpiBhimText, isNonPaytmGatewayText, 'paytm')
  );
}

function isIpayNewText(txt) {
  return Boolean(txt) && (txt.includes('irctc ipay new') || /\bpowered\s+by\s+irctc\s*ipay\b/i.test(txt));
}
function isAnyIpayRightCardText(txt) {
  return Boolean(txt) && /\birctc\s*ipay\b/i.test(txt);
}
function findIpayNewCard() {
  return (
    findRightGatewayCard(
      isIpayNewText,
      (t) => !isIpayNewText(t) && (t.includes('multiple payment') || t.includes('bhim')),
      'ipay'
    ) ||
    findRightGatewayCard(isAnyIpayRightCardText, (t) => t.includes('multiple payment') || t.includes('bhim'), 'ipay')
  );
}
function hasAnyIpayRightCardVisible() {
  if (findPaytmCard() || findPhonePeCard() || findPayuCard() || findPaytmUpiBhimCard()) {
    return false;
  }
  return Boolean(findIpayNewCard());
}

// --- PayU Gateway (api.payu.in / *.payu.in) Automated "Pay through UPI QR Code" Opener ---
function findPayuShowOrGenerateQrBtn() {
  const candidates = Array.from(
    document.querySelectorAll('button, a, [role="button"], div, span, label, p')
  ).filter((el) => {
    if (!isVisible(el) || isActionControlDisabledOrBusy(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 28 || r.width > 340 || r.height < 18 || r.height > 120) return false;
    const t = getCleanText(el);
    if (!t || t.length > 52) return false;
    return /^(?:show\s+qr(?:\s+code)?|click\s+here\s+to\s+show\s+qr|generate\s+qr(?:\s+code)?|view\s+qr)$/i.test(t);
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => getCleanText(a).length - getCleanText(b).length);
  return candidates[0];
}

function hasVisiblePayuQrCode() {
  // 1. Check for square rendered QR graphic (<canvas>, <img>, or <svg> >= 115x115 px; brand logos on PayU are <= 55px tall)
  for (const el of document.querySelectorAll('canvas, img, svg')) {
    if (!isVisible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 115 || r.height < 115 || r.width > 420 || r.height > 420) continue;
    const ratio = r.width / r.height;
    if (ratio >= 0.78 && ratio <= 1.28) {
      return true;
    }
  }

  // 2. Check for explicit post-expand QR scan instructions
  return Array.from(document.querySelectorAll('div, p, span, h1, h2, h3, h4')).some((el) => {
    if (!isVisible(el)) return false;
    const t = getCleanText(el);
    if (!t || t.length > 180) return false;
    return /\b(scan\s+(?:the\s+|this\s+)?qr|scan\s+with\s+any\s+upi|scan\s*&\s*pay|open\s+any\s+upi\s+app|qr\s+code\s+(?:expires|is\s+valid))\b/i.test(
      t
    );
  });
}

function findPayuUpiQrTrigger() {
  const matches = Array.from(
    document.querySelectorAll('button, [role="button"], a, label, div, span, p, li')
  )
    .filter((el) => {
      if (!isVisible(el) || isActionControlDisabledOrBusy(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 45 || r.height < 14 || r.height > 115) return false;
      const t = getCleanText(el);
      if (!t || t.length > 75) return false;
      if (/\b(back|cancel|privacy\s+policy|consent)\b/i.test(t)) return false;
      return (
        t === 'pay through upi qr code' ||
        t.includes('pay through upi qr') ||
        t.includes('pay using upi qr') ||
        t.includes('pay via upi qr') ||
        t === 'upi qr code' ||
        t === 'upi qr'
      );
    })
    .sort((a, b) => getCleanText(a).length - getCleanText(b).length);

  if (matches.length === 0) return null;

  const innerEl = matches[0];
  const explicitBtn = innerEl.closest('button, [role="button"], a');
  const safeBtn =
    explicitBtn &&
    isVisible(explicitBtn) &&
    explicitBtn.getBoundingClientRect().height <= 115 &&
    !/\b(back|cancel)\b/i.test(getCleanText(explicitBtn))
      ? explicitBtn
      : null;

  let rowEl = safeBtn || innerEl;
  let curr = innerEl.parentElement;
  for (let d = 0; d < 4 && curr && curr !== document.body; d++) {
    if (!isVisible(curr)) break;
    const cr = curr.getBoundingClientRect();
    const ct = getCleanText(curr);
    if (cr.height > 115 || cr.width > 640 || ct.length > 90 || /\b(back|cancel)\b/i.test(ct)) break;
    if (cr.height >= 36 && cr.width >= 180) {
      rowEl = curr;
    }
    curr = curr.parentElement;
  }

  const alreadyExpanded =
    (safeBtn && safeBtn.getAttribute('aria-expanded') === 'true') ||
    (rowEl && rowEl.getAttribute('aria-expanded') === 'true') ||
    Boolean(innerEl.closest('[aria-expanded="true"]'));

  return {
    innerEl,
    clickTarget: safeBtn || innerEl,
    rowEl,
    alreadyExpanded
  };
}

async function handlePayuGatewayPage() {
  detachTrustedInput();
  if (!state.paymentStarted) {
    state.paymentStarted = true;
    chrome.storage.local.set({ paymentStarted: true });
  }

  const rawMethod = getNormalizedPaymentMethod(state.plan);
  const effectiveMethod =
    rawMethod === 'E_WALLET' && ewalletFallbackToCreditCard ? 'CREDIT_CARD' : rawMethod;

  if (effectiveMethod !== 'QR_SCAN') {
    if (!completedSteps.has('gateway-handoff-alerted')) {
      completedSteps.add('gateway-handoff-alerted');
      beep(2, 960);
      updateBadge('Complete Payment on PayU', '#1a73e8');
    }
    return;
  }

  if (!payuPageEnteredAt) payuPageEnteredAt = Date.now();
  const now = Date.now();

  const showBtn = findPayuShowOrGenerateQrBtn();
  if (showBtn && now - lastPayuQrClickAt >= 500) {
    lastPayuQrClickAt = now;
    payuQrClickAttempts++;
    updateBadge('Showing PayU UPI QR Code...', '#137333');
    dispatchDirectDomOptionClick(showBtn);
    await fastWaitForMatch(() => (hasVisiblePayuQrCode() && !findPayuShowOrGenerateQrBtn() ? true : null), 320, 6);
  }

  if (hasVisiblePayuQrCode() && !findPayuShowOrGenerateQrBtn()) {
    if (!completedSteps.has('gateway-handoff-alerted')) {
      completedSteps.add('gateway-handoff-alerted');
      beep(2, 960);
      updateBadge('Scan QR to Complete Payment', '#137333');
    }
    return;
  }

  const trigger = findPayuUpiQrTrigger();
  if (trigger && !trigger.alreadyExpanded) {
    if (now - lastPayuQrClickAt >= 1600 && payuQrClickAttempts < 3) {
      const attemptNum = payuQrClickAttempts;
      lastPayuQrClickAt = now;
      payuQrClickAttempts++;
      updateBadge('Opening PayU UPI QR Code...', '#137333');

      const targetToClick = attemptNum === 0 ? trigger.clickTarget : trigger.rowEl || trigger.clickTarget;
      scrollIntoViewIfNeeded(targetToClick, 16);
      dispatchDirectDomOptionClick(targetToClick);

      const opened = await fastWaitForMatch(
        () => (hasVisiblePayuQrCode() || Boolean(findPayuShowOrGenerateQrBtn()) ? true : null),
        360,
        6
      );
      if (opened) {
        const innerShowBtn = findPayuShowOrGenerateQrBtn();
        if (innerShowBtn) {
          dispatchDirectDomOptionClick(innerShowBtn);
          await fastWaitForMatch(() => (hasVisiblePayuQrCode() ? true : null), 260, 6);
        }
        if (hasVisiblePayuQrCode() && !findPayuShowOrGenerateQrBtn() && !completedSteps.has('gateway-handoff-alerted')) {
          completedSteps.add('gateway-handoff-alerted');
          beep(2, 960);
          updateBadge('Scan QR to Complete Payment', '#137333');
        }
      }
    }
    return;
  }

  if (now - payuPageEnteredAt > 2800 && payuQrClickAttempts === 0) {
    await trySystem2VisionSelfHeal({
      stage: 'payu-qr',
      stuckReason: 'PayU Pay through UPI QR Code option not matched by standard selectors',
      goal: 'Click Pay through UPI QR Code so the dynamic UPI QR opens for scanning.'
    });
  }
}

// --- IRCTC iPay Gateway (pg.irctcpayments.com) Automated QR Reveal Helpers ---
function hasVisibleIpayQrModal() {
  return Array.from(document.querySelectorAll('div, p, span, h1, h2, h3, h4')).some((el) => {
    if (!isVisible(el)) return false;
    const t = getCleanText(el);
    if (!t || t.length > 220) return false;
    return (
      t.includes('scan the qr code below') ||
      t.includes('on completion of your payment this page will get redirected')
    );
  });
}

function findIpayShowQrButton() {
  const candidates = Array.from(
    document.querySelectorAll('button, a, [role="button"], div, span, label, p')
  ).filter((el) => {
    if (!isVisible(el) || isActionControlDisabledOrBusy(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 28 || r.width > 320 || r.height < 18 || r.height > 220) return false;
    const t = getCleanText(el);
    if (!t || t.length > 55) return false;
    return (
      t === 'click here to show qr' ||
      (t.includes('click here') && t.includes('show') && t.includes('qr'))
    );
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aInteractive =
      a.matches('button, a, [role="button"]') || window.getComputedStyle(a).cursor === 'pointer' ? 0 : 1;
    const bInteractive =
      b.matches('button, a, [role="button"]') || window.getComputedStyle(b).cursor === 'pointer' ? 0 : 1;
    if (aInteractive !== bInteractive) return aInteractive - bInteractive;
    return getCleanText(a).length - getCleanText(b).length;
  });

  return candidates[0];
}

function findIpayPayUsingQrControl() {
  // 1. Check radio inputs linked to "Click Here To Pay Using QR"
  for (const radio of Array.from(document.querySelectorAll('input[type="radio"]'))) {
    const linkedLbl = radio.id ? document.querySelector(`label[for="${CSS.escape(radio.id)}"]`) : null;
    let row = linkedLbl || radio.closest('label, li, div') || radio.parentElement;
    if (row && row.parentElement && getCleanText(row).length < 6) {
      row = row.parentElement;
    }
    const txt = normalize(`${linkedLbl ? linkedLbl.textContent : ''} ${row ? row.textContent : ''}`);
    if (
      txt.includes('click here to pay using qr') ||
      (txt.includes('pay using qr') && txt.length <= 120)
    ) {
      if (isVisible(radio) || (row && isVisible(row))) {
        return { radio, labelEl: linkedLbl, targetEl: (linkedLbl && isVisible(linkedLbl) && linkedLbl) || row || radio };
      }
    }
  }

  // 2. Fallback text locator for custom div/span/label radio rows
  const matches = Array.from(
    document.querySelectorAll('label, span, div, a, button, p, li')
  )
    .filter((el) => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 12 || r.height > 90) return false;
      const t = getCleanText(el);
      if (!t || t.length > 75) return false;
      return (
        t === 'click here to pay using qr' ||
        (t.includes('pay using qr') && !t.includes('select payment method'))
      );
    })
    .sort((a, b) => getCleanText(a).length - getCleanText(b).length);

  if (matches.length === 0) return null;
  const inner = matches[0];
  let row = inner;
  if (
    inner.parentElement &&
    isVisible(inner.parentElement) &&
    getCleanText(inner.parentElement).length <= 85 &&
    inner.parentElement.getBoundingClientRect().height <= 80
  ) {
    row = inner.parentElement;
  }
  const radio = row.querySelector('input[type="radio"]');
  return { radio, labelEl: inner, targetEl: inner, rowEl: row };
}

function findIpayUpiAccordionHeader() {
  const headers = Array.from(document.querySelectorAll('div, button, a, span, h3, h4, li'))
    .filter((el) => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 30 || r.height < 16 || r.height > 90) return false;
      return getCleanText(el) === 'upi';
    })
    .sort((a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width);
  return headers[0] || null;
}

async function clickIpayShowQrOverlayFast(showQrBtn) {
  if (!showQrBtn) return false;
  lastIpayShowQrClickAt = Date.now();
  ipayShowQrAttempts++;
  updateBadge('Showing QR Code...', '#137333');
  dispatchDirectDomOptionClick(showQrBtn);

  // Check if overlay disappeared immediately or within 18ms; if still present, click its wrapper box too
  const clearedFast = await fastWaitForMatch(() => (!findIpayShowQrButton() ? true : null), 18, 3);
  if (clearedFast) return true;

  const stillCovered = findIpayShowQrButton();
  if (stillCovered) {
    const parentBox = stillCovered.parentElement;
    if (
      parentBox &&
      isVisible(parentBox) &&
      getCleanText(parentBox).length <= 60 &&
      parentBox.getBoundingClientRect().width <= 280
    ) {
      dispatchDirectDomOptionClick(parentBox);
    } else {
      dispatchDirectDomOptionClick(stillCovered);
    }
  }
  return true;
}

async function handleIrctcIpayGatewayPage() {
  detachTrustedInput();
  if (!state.paymentStarted) {
    state.paymentStarted = true;
    chrome.storage.local.set({ paymentStarted: true });
  }

  const rawMethod = getNormalizedPaymentMethod(state.plan);
  const effectiveMethod =
    rawMethod === 'E_WALLET' && ewalletFallbackToCreditCard ? 'CREDIT_CARD' : rawMethod;

  // Non-QR methods (e.g. Credit Card on IRCTC iPay): hand off immediately without touching UPI QR
  if (effectiveMethod !== 'QR_SCAN') {
    if (!completedSteps.has('gateway-handoff-alerted')) {
      completedSteps.add('gateway-handoff-alerted');
      beep(2, 960);
      updateBadge('Complete Payment on IRCTC iPay', '#1a73e8');
    }
    return;
  }

  if (!ipayPageEnteredAt) ipayPageEnteredAt = Date.now();
  let now = Date.now();
  let modalVisible = hasVisibleIpayQrModal();
  if (modalVisible && !ipayQrModalFirstSeenAt) {
    ipayQrModalFirstSeenAt = now;
  } else if (!modalVisible) {
    ipayQrModalFirstSeenAt = 0;
  }

  // Step 2 (4th image): If "Click here to show QR" is already on screen, click it in 0ms!
  const immediateShowBtn = findIpayShowQrButton();
  if (immediateShowBtn) {
    if (now - lastIpayShowQrClickAt >= 450 && ipayShowQrAttempts < 6) {
      await clickIpayShowQrOverlayFast(immediateShowBtn);
      if (!findIpayShowQrButton() && hasVisibleIpayQrModal() && !completedSteps.has('gateway-handoff-alerted')) {
        completedSteps.add('gateway-handoff-alerted');
        beep(2, 960);
        updateBadge('Scan QR to Complete Payment', '#137333');
      }
    }
    return;
  }

  // Final QR Handoff: Modal is open and "Click here to show QR" overlay is gone -> QR is unblurred & ready!
  if (
    modalVisible &&
    (lastIpayShowQrClickAt > 0 || (ipayQrModalFirstSeenAt > 0 && now - ipayQrModalFirstSeenAt >= 120))
  ) {
    if (!completedSteps.has('gateway-handoff-alerted')) {
      completedSteps.add('gateway-handoff-alerted');
      beep(2, 960);
      updateBadge('Scan QR to Complete Payment', '#137333');
    }
    return;
  }

  // Step 1 (3rd image) -> Chained directly into Step 2 (4th image) in a single uninterrupted turn!
  if (!modalVisible) {
    let payQrCtrl = findIpayPayUsingQrControl();

    // If UPI accordion is collapsed, expand it synchronously and micro-poll 3ms for the QR option
    if (!payQrCtrl) {
      const upiHeader = findIpayUpiAccordionHeader();
      if (upiHeader && now - lastIpayUpiExpandAt >= 700) {
        lastIpayUpiExpandAt = now;
        updateBadge('Opening UPI QR Option...', '#137333');
        const row = upiHeader.closest('button, [role="button"], div') || upiHeader;
        dispatchDirectDomOptionClick(
          row && isVisible(row) && row.getBoundingClientRect().height <= 90 ? row : upiHeader
        );
        payQrCtrl = await fastWaitForMatch(findIpayPayUsingQrControl, 140, 3);
      }
    }

    if (payQrCtrl) {
      now = Date.now();
      if (now - lastIpayPayQrClickAt >= 850 && ipayPayQrAttempts < 5) {
        lastIpayPayQrClickAt = now;
        ipayPayQrAttempts++;
        updateBadge('Selecting Pay Using QR...', '#137333');

        if (payQrCtrl.radio && isVisible(payQrCtrl.radio)) {
          dispatchDirectDomOptionClick(payQrCtrl.radio);
        }
        if (payQrCtrl.targetEl && payQrCtrl.targetEl !== payQrCtrl.radio) {
          dispatchDirectDomOptionClick(payQrCtrl.targetEl);
        }

        // Micro-poll every 3ms so the exact millisecond the QR modal / "Click here to show QR" mounts, we click it!
        let appearedBtn = await fastWaitForMatch(findIpayShowQrButton, 55, 3);
        if (!appearedBtn && !hasVisibleIpayQrModal()) {
          if (payQrCtrl.rowEl && payQrCtrl.rowEl !== payQrCtrl.targetEl && isVisible(payQrCtrl.rowEl)) {
            dispatchDirectDomOptionClick(payQrCtrl.rowEl);
          }
          const payNowBtn = Array.from(
            document.querySelectorAll('button, input[type="submit"], a[role="button"]')
          ).find((el) => isVisible(el) && !isActionControlDisabledOrBusy(el) && getCleanText(el) === 'pay now');
          if (payNowBtn && !completedSteps.has('ipay-paynow-clicked')) {
            completedSteps.add('ipay-paynow-clicked');
            dispatchDirectDomOptionClick(payNowBtn);
          }
          appearedBtn = await fastWaitForMatch(findIpayShowQrButton, 520, 3);
        } else if (!appearedBtn && hasVisibleIpayQrModal()) {
          appearedBtn = await fastWaitForMatch(findIpayShowQrButton, 220, 3);
        }

        if (appearedBtn) {
          await clickIpayShowQrOverlayFast(appearedBtn);
        }

        if (hasVisibleIpayQrModal() && !findIpayShowQrButton() && !completedSteps.has('gateway-handoff-alerted')) {
          completedSteps.add('gateway-handoff-alerted');
          beep(2, 960);
          updateBadge('Scan QR to Complete Payment', '#137333');
        }
      }
    } else if (now - ipayPageEnteredAt > 1650) {
      await trySystem2VisionSelfHeal({
        stage: 'irctcpayments-qr',
        stuckReason: 'IRCTC iPay QR control not matched by standard selectors',
        goal: 'Expand UPI / QR option and click Pay Using QR or Show QR so the user can scan the UPI QR code.'
      });
    }
  }
}

function makeBankCardMatcher(bankName) {
  const targetCompact = compactAlphaNum(bankName);
  return (txt) => {
    if (!targetCompact || !txt) return false;
    const c = compactAlphaNum(txt);
    return c === targetCompact || (c.startsWith(targetCompact) && txt.length <= 260);
  };
}

function findNetbankingBankCard(bankName) {
  const isMatch = makeBankCardMatcher(bankName);
  const firstWord = normalize(bankName).split(' ')[0] || '';
  return findRightGatewayCard(isMatch, (t) => t.includes('multiple payment') || t.includes('irctc ipay'), firstWord);
}

function parseRupeeAmount(str) {
  const m = (str || '').match(/(?:₹|rs\.?)\s*([\d,]+(?:\.\d+)?)/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ''));
  return Number.isNaN(n) ? null : n;
}

function isEwalletTabLabel(t) {
  return Boolean(t) && /\be-?\s*wallet\b/i.test(t) && !t.includes('wallets / cash card') && !t.includes('cash card');
}

function getEwalletBalanceVsFare() {
  const innerTab = findLeftPaymentTab(isEwalletTabLabel);
  const rowTab = innerTab ? findSingleLeftTabRow(innerTab, isEwalletTabLabel) || innerTab : null;
  const balance = rowTab ? parseRupeeAmount(getCleanText(rowTab)) : null;

  const fareRow = Array.from(document.querySelectorAll('div, tr, p, li')).find((el) => {
    if (!isVisible(el)) return false;
    const t = getCleanText(el);
    return t.includes('total fare') && t.length < 60;
  });
  const totalFare = fareRow ? parseRupeeAmount(getCleanText(fareRow)) : null;

  return { balance, totalFare };
}

function findEwalletAddAndPayBtn() {
  const minTopY = getPaymentMethodsTopY();
  const minLeftX = getRightGatewayMinLeftX();
  const candidates = [];

  for (const el of document.querySelectorAll(
    'button, input[type="submit"], input[type="button"], a, div[role="button"], span[role="button"], .btn, div, span'
  )) {
    const raw = el.value || el.textContent || '';
    if (!raw || !/add\s+and\s+pay/i.test(raw)) continue;
    if (!isVisible(el) || isActionControlDisabledOrBusy(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.top < minTopY - 10 || r.left < minLeftX - 16 || r.width < 80 || r.height < 24 || r.height > 120) {
      continue;
    }
    const txt = normalize(el.value || getCleanText(el));
    if (/^add\s+and\s+pay\b/i.test(txt) && txt.length <= 44) {
      candidates.push(el);
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const aInteractive = a.matches('button, input, a, [role="button"], .btn') ? 0 : 1;
    const bInteractive = b.matches('button, input, a, [role="button"], .btn') ? 0 : 1;
    return aInteractive !== bInteractive ? aInteractive - bInteractive : getCleanText(a).length - getCleanText(b).length;
  });
  return candidates[0];
}

function hasEwalletRightPaneLowBalanceNotice() {
  if (findEwalletAddAndPayBtn()) return true;
  const minTopY = getPaymentMethodsTopY();
  const minLeftX = getRightGatewayMinLeftX();

  for (const el of document.querySelectorAll('div, span, p, strong')) {
    const raw = el.textContent || '';
    if (!raw || !/insufficient/i.test(raw)) continue;
    if (!isVisible(el) || el.closest('header, app-header, nav')) continue;
    const r = el.getBoundingClientRect();
    if (r.top < minTopY - 10 || r.left < minLeftX - 16) continue;
    const txt = getCleanText(el);
    if (
      txt.includes('insufficient ewallet balance') ||
      txt.includes('insufficient e-wallet balance') ||
      txt.includes('insufficient balance')
    ) {
      return true;
    }
  }
  return false;
}

function isEwalletRightCardText(txt) {
  return (
    Boolean(txt) &&
    /\b(irctc\s*e-?\s*wallet|rail\s*e-?\s*wallet|pay\s+using\s+(?:irctc\s+)?e-?\s*wallet|^e-?\s*wallet\b)/i.test(txt)
  );
}

function findEwalletRightCard() {
  return findRightGatewayCard(
    isEwalletRightCardText,
    (t) =>
      t.includes('insufficient') ||
      t.includes('add and pay') ||
      t.includes('multiple payment') ||
      t.includes('irctc ipay') ||
      t.includes('wallets / cash card'),
    'wallet'
  );
}

function isEwalletLeftTabActive() {
  if (hasEwalletRightPaneLowBalanceNotice() || hasVisibleEwalletManualPrompt() || findEwalletRightCard()) {
    return true;
  }

  // If another category's exclusive right-hand gateway card is still visible, E-Wallet is not active yet
  if (findIpayNewCard() || findPaytmCard() || findPhonePeCard() || findPayuCard() || findPaytmUpiBhimCard()) {
    return false;
  }

  const innerTab = findLeftPaymentTab(isEwalletTabLabel);
  if (!innerTab) return false;
  const rowTab = findSingleLeftTabRow(innerTab, isEwalletTabLabel) || innerTab;

  let node = innerTab;
  for (let d = 0; d < 5 && node && node !== document.body; d++) {
    const cls = typeof node.className === 'string' ? node.className : '';
    if (/\b(bank-active|active-bank|select-bank|selected-bank|bank-select|ui-state-active|p-highlight|active)\b/i.test(cls)) {
      return true;
    }
    if (node === rowTab) break;
    node = node.parentElement;
  }

  // IRCTC unselected left tabs are #f5f5f5 (bgSum 735); selected left tab is #cec9c9 (bgSum ~608) with an orange left border
  const ewBg = getEffectiveBgSum(rowTab);
  const cs = window.getComputedStyle(rowTab);
  if (ewBg <= 695 || parseFloat(cs.borderLeftWidth) >= 2.5) {
    return true;
  }

  const otherInner = findLeftPaymentTab(
    (t) => t.includes('multiple payment service') || t === 'netbanking' || t.startsWith('netbanking')
  );
  if (otherInner) {
    const otherRow =
      findSingleLeftTabRow(
        otherInner,
        (t) => t.includes('multiple payment service') || t === 'netbanking' || t.startsWith('netbanking')
      ) || otherInner;
    if (getEffectiveBgSum(otherRow) - ewBg >= 20) {
      return true;
    }
  }

  return false;
}

function isEwalletInsufficientBalance() {
  if (hasEwalletRightPaneLowBalanceNotice()) return true;
  const { balance, totalFare } = getEwalletBalanceVsFare();
  return balance !== null && totalFare !== null && balance < totalFare;
}

function isEwalletSufficientBalanceReady() {
  if (!isEwalletLeftTabActive() || hasEwalletRightPaneLowBalanceNotice()) return false;
  return Boolean(findPayAndBookBtn());
}

function getVisibleEwalletManualInputs() {
  return Array.from(
    document.querySelectorAll(
      'input[type="password"], input[placeholder*="password" i], input[placeholder*="otp" i], input[id*="otp" i]'
    )
  ).filter(isVisible);
}

function hasVisibleEwalletManualPrompt() {
  return getVisibleEwalletManualInputs().length > 0;
}

function findPayAndBookBtn() {
  const candidates = [];
  for (const el of document.querySelectorAll(
    'button, input[type="submit"], input[type="button"], a, div[role="button"], span[role="button"], .btn'
  )) {
    const raw = el.value || el.textContent || '';
    if (!raw || !/pay\s*&\s*book/i.test(raw)) continue;
    if (!isVisible(el) || isActionControlDisabledOrBusy(el)) continue;
    const txt = normalize(el.value || getCleanText(el));
    if (
      (txt === 'pay & book' || (txt.includes('pay & book') && txt.length < 30)) &&
      !txt.includes('back') &&
      !/\bcancel\b/i.test(txt)
    ) {
      candidates.push(el);
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const aBtn = a.tagName === 'BUTTON' ? 0 : 1;
    const bBtn = b.tagName === 'BUTTON' ? 0 : 1;
    return aBtn !== bBtn ? aBtn - bBtn : getCleanText(a).length - getCleanText(b).length;
  });
  return candidates[0];
}

async function clickPayAndBookWithBadge(badgeText, verifySelectedFn = null) {
  await Promise.resolve();
  invalidateStage6Cache();
  if (typeof verifySelectedFn === 'function' && !verifySelectedFn()) {
    return false;
  }

  const payBtn = findPayAndBookBtn() || (await fastWaitForMatch(findPayAndBookBtn, 320, 2));
  if (payBtn) {
    if (typeof verifySelectedFn === 'function') {
      invalidateStage6Cache();
      if (!verifySelectedFn()) return false;
    }

    completedSteps.add('payment-triggered');
    stageSubmitSawActivity = false;
    lastPayBookClickTime = Date.now();
    sawRetryableSubmitError = false;
    inFlightHoldUntil = lastPayBookClickTime + 12000;
    payBookRetries++;
    state.paymentStarted = true;
    chrome.storage.local.set({ paymentStarted: true });
    updateBadge(badgeText, '#1a73e8');

    await instantTrustedSubmitClick(payBtn);
    beep(1, 920);
    const payStarted = await fastWaitForMatch(
      () =>
        !window.location.href.includes('/bkgPaymentOptions') ||
        isLoadingOverlayVisible() ||
        isActionControlDisabledOrBusy(payBtn)
          ? true
          : null,
      50,
      4
    );
    if (!payStarted && window.location.href.includes('/bkgPaymentOptions')) {
      const retryPayBtn = findPayAndBookBtn();
      if (retryPayBtn) {
        await instantTrustedSubmitClick(retryPayBtn);
      }
    }
    return true;
  }
  updateBadge('Waiting for Pay & Book button...', '#e37400');
  return false;
}

function resetStageCounters() {
  completedSteps.clear();
  searchSubmittedAt = 0;
  searchSubmitRetries = 0;
  lastAutoReSearchCheckAt = 0;
  lastClassClickTime = 0;
  lastDateBoxClickTime = 0;
  trainBookedAt = 0;
  needsClassRefresh = false;
  triedBackupClass = false;
  ewalletFallbackToCreditCard = false;
  lastContinueClickTime = 0;
  continueRetries = 0;
  lastReviewClickTime = 0;
  reviewRetries = 0;
  lastPayBookClickTime = 0;
  payBookRetries = 0;
  postPaymentSeenAt = 0;
  inFlightHoldUntil = 0;
  stageSubmitSawActivity = false;
  sawRetryableSubmitError = false;
  lastPausedDialogKey = '';

  psgnPageEnteredAt = 0;
  psgnMinDwellMs = 0;
  psgnMissingAlertKey = '';
  psgnMasterRetryUsed = false;
  reviewPageEnteredAt = 0;
  paymentPageEnteredAt = 0;
  lastIpayUpiExpandAt = 0;
  lastIpayPayQrClickAt = 0;
  ipayPayQrAttempts = 0;
  lastIpayShowQrClickAt = 0;
  ipayShowQrAttempts = 0;
  ipayQrModalFirstSeenAt = 0;
  ipayPageEnteredAt = 0;
  payuPageEnteredAt = 0;
  lastPayuQrClickAt = 0;
  payuQrClickAttempts = 0;
  system2StageAttempts = 0;
  system2ClickedSignatures.clear();
  activeLoaderEl = null;
  loaderWasVisible = false;
  invalidateStage6Cache();

  lastModifySearchTime = 0;
  nextKeepAliveDelayMs = randInt(9400, 10800);
  nextRushClassDelayMs = randInt(300, 460);
  rushOpenOffsetSec = 0.02 + Math.random() * 0.035;
  rushSawPreOpen = false;
  rushFinalHitDone = false;
  rushCheckedClassAfterHit = false;
  rushClassAttempts = 0;
  rushConsecutiveUnavailable = 0;
  normalTrainListUnavailRetries = 0;
  sawHighLoadRecently = false;
}

async function completeWarmupSession(badgeMsg) {
  state.warmupActive = false;
  state.needsReSearch = false;
  resetLoginAttemptTracking();
  stopWatching();
  detachTrustedInput();
  await chrome.storage.local.set({ warmupActive: false, needsReSearch: false });
  beep(1, 1040);
  updateBadge(badgeMsg, '#137333');
}

async function runEngine() {
  if ((!state.armed && !state.warmupActive) || isBusy) return;
  if (state.armed && !state.plan) return;

  const url = window.location.href;
  const host = window.location.hostname;

  if (
    host.includes('paytmpayments.com') ||
    host.includes('paytm.in') ||
    host.includes('paytm.com') ||
    host.includes('phonepe.com') ||
    host.includes('phonepe.in')
  ) {
    const currentStageKey = getStageKeyFromUrl(url);
    if (currentStageKey !== lastStageKey) {
      lastStageKey = currentStageKey;
      resetStageCounters();
    }
    if (!completedSteps.has('gateway-handoff-alerted')) {
      completedSteps.add('gateway-handoff-alerted');
      detachTrustedInput();
      if (!state.paymentStarted) {
        state.paymentStarted = true;
        chrome.storage.local.set({ paymentStarted: true });
      }
      const isPhonePeHost = host.includes('phonepe.');
      beep(2, 960);
      updateBadge(
        isPhonePeHost ? 'Scan QR to Complete Payment (PhonePe)' : 'Scan QR to Complete Payment (Paytm)',
        '#137333'
      );
    }
    return;
  }

  if (host.includes('payu.in') || host.includes('payubiz.in')) {
    isBusy = true;
    try {
      const currentStageKey = getStageKeyFromUrl(url);
      if (currentStageKey !== lastStageKey) {
        lastStageKey = currentStageKey;
        resetStageCounters();
      }
      await handlePayuGatewayPage();
    } finally {
      isBusy = false;
    }
    return;
  }

  if (host.includes('irctcpayments.com')) {
    isBusy = true;
    try {
      const currentStageKey = getStageKeyFromUrl(url);
      if (currentStageKey !== lastStageKey) {
        lastStageKey = currentStageKey;
        resetStageCounters();
      }
      await handleIrctcIpayGatewayPage();
    } finally {
      isBusy = false;
    }
    return;
  }

  if (host.includes('irctc.co.in') && !state.paymentStarted) {
    prewarmTrustedInput();
  }

  if (isLoadingOverlayVisible()) {
    // On /bkgPaymentOptions before Pay & Book is clicked, do NOT stall if left payment tabs are already mounted & uncovered!
    let canBypassNonCoveringLoader = false;
    if (url.includes('/bkgPaymentOptions') && !completedSteps.has('payment-triggered')) {
      invalidateStage6Cache();
      const probeTab = findLeftPaymentTab(
        (t) => t.includes('multiple payment') || /\bbhim\b/i.test(t) || t.includes('irctc ipay') || t.includes('netbanking')
      );
      if (probeTab) {
        const pr = probeTab.getBoundingClientRect();
        const px = Math.round(pr.left + pr.width * 0.5);
        const py = Math.round(pr.top + pr.height * 0.5);
        if (pr.width >= 24 && pr.height >= 12 && isPointOnElement(probeTab, px, py)) {
          canBypassNonCoveringLoader = true;
        }
      }
    }
    if (!canBypassNonCoveringLoader) {
      loaderWasVisible = true;
      extendAllSubmitTimersForInFlight(6000);
      if (url.includes('/psgninput') && lastContinueClickTime > 0) {
        prewarmPaymentGateways('psgn-wait');
      } else if (url.includes('/reviewBooking')) {
        prewarmPaymentGateways('review-wait');
      }
      scheduleNextTick(8);
      return;
    }
  }
  loaderWasVisible = false;
  isBusy = true;

  try {
    const currentStageKey = getStageKeyFromUrl(url);
    if (currentStageKey !== lastStageKey) {
      lastStageKey = currentStageKey;
      resetStageCounters();
    }

    const toastState = await inspectAndHandleIrctcToasts();
    if (toastState === 'under_process') {
      updateBadge('IRCTC Processing Request — Holding (No extra clicks)...', '#1a73e8');
      return;
    }

    const dialogOutcome = await handleDialogs();
    if (dialogOutcome === 'stopped' || dialogOutcome === 'paused') return;

    if (state.paymentStarted && host.includes('irctc.co.in') && !url.includes('/bkgPaymentOptions')) {
      const isPrePaymentFlow =
        url.includes('/train-search') ||
        url.includes('/train-list') ||
        url.includes('/psgninput') ||
        url.includes('/reviewBooking');

      if (!isPrePaymentFlow) {
        // First check if IRCTC is asking "Your request for berth cannot be met due to unavailability of berths" -> Click No!
        if (await handleInlinePostPaymentBerthUnmet()) {
          return;
        }

        const bodyText = normalize(document.body.innerText);
        const isResultUrl = /failed|status|summary|ers/i.test(url) || (/confirm/i.test(url) && !isSeatUnavailablePromptText(bodyText));
        const hasStrictResultMarkers =
          /\bpnr\s*(?:no\.?|number)?[\s:\-]{0,12}\d{10}\b|booking confirmed|electronic reservation slip|transaction failed|payment failed|booking failed|thank you for booking/.test(
            bodyText
          );

        if (isResultUrl || hasStrictResultMarkers) {
          if (!postPaymentSeenAt) {
            postPaymentSeenAt = Date.now();
            updateBadge('Checking Result...', '#e37400');
            return;
          }
          if (Date.now() - postPaymentSeenAt >= 800) {
            if (await handleInlinePostPaymentBerthUnmet()) return;
            beep(2, 740);
            await disarmAgent('Stopped - Flow Completed', '#137333');
          }
          return;
        }
      }
    }

    const plan = state.plan;

    // PRE-RUSH WARM UP & AUTO-LOGIN MODE (Logs in + optionally pre-loads /train-list, without clicking Book Now)
    if (state.warmupActive && !state.armed) {
      if (!isLoggedIn()) {
        await handleAutoLoginIfNeeded({ openModalEvenWithoutCreds: true });
        return;
      }

      const hasWarmupRoute = Boolean(
        plan && plan.fromStation && plan.toStation && plan.travelDate && parseTargetDate(plan.travelDate)
      );
      if (!hasWarmupRoute) {
        await completeWarmupSession('Logged In to IRCTC — Ready to Arm!');
        return;
      }

      if (url.includes('/train-list')) {
        const targetDateWarm = parseTargetDate(plan.travelDate);
        if (state.needsReSearch || hasTrainListSearchMismatch(plan, targetDateWarm)) {
          const updatedWarm = await applyUpdatedSearchOnTrainList(plan, targetDateWarm);
          if (updatedWarm) return;
        }
        await completeWarmupSession('Warmed Up on Train List — Ready to Arm!');
        return;
      }
      // On /train-search while logged in with a valid route -> fall through to Stage 1 search to reach /train-list!
    }

    // STAGE 1: Post-Login Search Page (/nget/train-search)
    if (url.includes('/train-search')) {
      if (!isLoggedIn()) {
        await handleAutoLoginIfNeeded({ openModalEvenWithoutCreds: state.warmupActive });
        return;
      }

      if (state.needsReSearch) {
        state.needsReSearch = false;
        chrome.storage.local.set({ needsReSearch: false });
      }

      if (completedSteps.has('search-submitted')) {
        const now = Date.now();
        const searchDisabled = hasDisabledVisibleButtonByText('Search');
        if (searchDisabled) {
          stageSubmitSawActivity = true;
          searchSubmittedAt = now;
          updateBadge('Searching Trains...', '#1a73e8');
          return;
        }
        const retryWaitMs = sawRetryableSubmitError ? randInt(1250, 1750) : 4500;
        if (!sawRetryableSubmitError && now < inFlightHoldUntil && searchSubmittedAt && now - searchSubmittedAt < retryWaitMs) {
          updateBadge('Searching Trains...', '#137333');
          return;
        }
        if (searchSubmitRetries < 4 && (sawRetryableSubmitError || (searchSubmittedAt && now - searchSubmittedAt >= retryWaitMs))) {
          completedSteps.delete('search-submitted');
          sawRetryableSubmitError = false;
          updateBadge(`Retrying Search (#${searchSubmitRetries + 1})...`, '#e37400');
        } else {
          return;
        }
      }

      completedSteps.add('search-submitted');
      updateBadge('Filling Search Form...', '#137333');

      const fromOk = await fillStationAutocomplete('#origin', 0, plan.fromStation);
      const toOk = await fillStationAutocomplete('#destination', 1, plan.toStation);
      const quotaOk = await selectQuota(plan.quota || 'GENERAL');
      const dateOk = await fillTravelDate(plan.travelDate);

      const originInputVerify = getStationInput('#origin', 0);
      const destInputVerify = getStationInput('#destination', 1);
      const dateInputVerify = findDateInput();
      const targetDateVerify = parseTargetDate(plan.travelDate);
      const stationsVerified =
        isStationAlreadySelected(originInputVerify, plan.fromStation) &&
        isStationAlreadySelected(destInputVerify, plan.toStation);
      const dateVerified = Boolean(dateInputVerify && targetDateVerify && isSameInputDate(dateInputVerify.value, targetDateVerify));

      if (!fromOk || !toOk || !dateOk || !quotaOk || !stationsVerified || !dateVerified) {
        completedSteps.delete('search-submitted');
        await sleep(90);
        return;
      }

      const searchBtn =
        Array.from(document.querySelectorAll('button.train_Search, button[type="submit"], button')).find(
          (el) =>
            isVisible(el) &&
            !isActionControlDisabledOrBusy(el) &&
            (getCleanText(el) === 'search trains' || getCleanText(el) === 'search')
        ) || null;
      let searched = false;
      if (searchBtn) {
        await instantTrustedSubmitClick(searchBtn);
        searched = true;
      } else {
        searched = await clickByText(document, 'button', 'Search Trains');
        if (!searched) searched = await clickByText(document, 'button[type="submit"]', 'Search');
      }

      if (searched) {
        stageSubmitSawActivity = false;
        searchSubmittedAt = Date.now();
        inFlightHoldUntil = searchSubmittedAt + 4500;
        searchSubmitRetries++;
        updateBadge('Searching Trains...', '#137333');
      } else {
        completedSteps.delete('search-submitted');
      }
      return;
    }

    // STAGE 2 & 3: Train List Page (/nget/booking/train-list)
    if (url.includes('/train-list')) {
      if (!isLoggedIn()) {
        await handleAutoLoginIfNeeded({ openModalEvenWithoutCreds: false });
        return;
      }

      if (completedSteps.has('train-booked')) {
        const now = Date.now();
        const bookDisabled = hasDisabledVisibleButtonByText('Book Now');
        if (bookDisabled) {
          stageSubmitSawActivity = true;
          trainBookedAt = now;
        }
        const noBookSubmitStarted = !stageSubmitSawActivity && trainBookedAt > 0 && now - trainBookedAt > 1500;
        if (!noBookSubmitStarted && (now < inFlightHoldUntil || bookDisabled)) {
          updateBadge('Waiting for IRCTC Passenger Page...', '#1a73e8');
          return;
        }
        const bookHoldBudgetMs = sawRetryableSubmitError
          ? randInt(1450, 1950)
          : !stageSubmitSawActivity
          ? 1500
          : 22000;
        if (trainBookedAt && now - trainBookedAt > bookHoldBudgetMs) {
          completedSteps.delete('train-booked');
          trainBookedAt = 0;
          sawRetryableSubmitError = false;
        } else {
          return;
        }
      }

      const targetDate = parseTargetDate(plan.travelDate);
      if (!targetDate) return;

      if (state.needsReSearch) {
        const triggeredReSearch = await applyUpdatedSearchOnTrainList(plan, targetDate);
        if (triggeredReSearch) return;
      } else if (Date.now() - lastAutoReSearchCheckAt > 4500 && hasTrainListSearchMismatch(plan, targetDate)) {
        lastAutoReSearchCheckAt = Date.now();
        const triggeredAutoFix = await applyUpdatedSearchOnTrainList(plan, targetDate);
        if (triggeredAutoFix) return;
      }

      if (isTatkalQuota(plan.quota) || isArpMode(plan)) {
        await handleTimedRushTrainList(plan, targetDate);
        return;
      }

      const card = findTargetTrainCard(plan.trainNumber);
      if (!card) {
        updateBadge(`Finding Train ${plan.trainNumber}...`, '#1a73e8');
        return;
      }

      const activeClass = getActiveTravelClass(plan);

      const readyBookBtn = !needsClassRefresh ? findEnabledBookNowBtn(card) : null;
      if (readyBookBtn) {
        await submitBookNowBtnInstant(readyBookBtn);
        return;
      }

      let matchedBox = !needsClassRefresh ? findMatchingDateBox(card, targetDate) : null;

      if (!needsClassRefresh) {
        const existingBoxUnavail = getUnavailableBoxReason(matchedBox);
        if (existingBoxUnavail) {
          if (isClassSpecificUnavailability(existingBoxUnavail) && canFallbackToBackupClass(plan)) {
            switchToBackupClass(plan, existingBoxUnavail);
            return;
          }
          await pauseForJourneyCheck(plan, 'unavailable', existingBoxUnavail);
          return;
        }
        if (!matchedBox) {
          const existingArpErr = getOutsideArpError(card);
          if (existingArpErr) {
            await pauseForJourneyCheck(plan, 'outside_arp', existingArpErr);
            return;
          }
          const existingInlineUnavail = getCardInlineUnavailableReason(card);
          if (existingInlineUnavail) {
            if (isClassSpecificUnavailability(existingInlineUnavail) && canFallbackToBackupClass(plan)) {
              switchToBackupClass(plan, existingInlineUnavail);
              return;
            }
            await pauseForJourneyCheck(plan, 'unavailable', existingInlineUnavail);
            return;
          }
        }
      }

      if (!matchedBox || !isDateBoxEnabled(matchedBox) || needsClassRefresh) {
        const now = Date.now();
        if (now - lastClassClickTime < randInt(520, 680)) return;

        await dismissVisibleErrorToasts();
        const hadBoxesBefore = findTrainDateBoxes(card).length > 0;

        const clicked = await clickClassTab(card, activeClass);
        if (!clicked) {
          if (canFallbackToBackupClass(plan)) {
            switchToBackupClass(plan, 'not on train');
            return;
          }
          await pauseForJourneyCheck(plan, 'unavailable', `${activeClass} CLASS NOT ON TRAIN`);
          return;
        }

        lastClassClickTime = Date.now();
        needsClassRefresh = false;
        const labelPrefix = triedBackupClass ? `backup ${activeClass}` : activeClass;
        updateBadge(`Checking ${plan.trainNumber} (${labelPrefix})...`, '#137333');

        if (hadBoxesBefore) await sleep(8);

        const outcome = await fastWaitForMatch(() => {
          if (isLoadingOverlayVisible()) return null;
          const arpErr = getOutsideArpError(card);
          if (arpErr) return { type: 'outside_arp', label: arpErr };
          const box = findMatchingDateBox(card, targetDate);
          if (box) {
            const unavail = getUnavailableBoxReason(box);
            if (unavail) return { type: 'unavailable', label: unavail };
            return { type: 'box', box };
          }
          const inlineUnavail = getCardInlineUnavailableReason(card);
          if (inlineUnavail) return { type: 'unavailable', label: inlineUnavail };
          return null;
        }, 2500, 3);

        if (outcome && outcome.type === 'outside_arp') {
          await pauseForJourneyCheck(plan, 'outside_arp', outcome.label);
          return;
        }
        if (outcome && outcome.type === 'unavailable') {
          if (outcome.label === 'NOT AVAILABLE' && isWithinPeakOpeningRushWindow() && normalTrainListUnavailRetries < 5) {
            normalTrainListUnavailRetries++;
            needsClassRefresh = true;
            updateBadge(`Opening Rush Retry (${normalTrainListUnavailRetries}/5)...`, '#1a73e8');
            return;
          }
          if (isClassSpecificUnavailability(outcome.label) && canFallbackToBackupClass(plan)) {
            switchToBackupClass(plan, outcome.label);
            return;
          }
          await pauseForJourneyCheck(plan, 'unavailable', outcome.label);
          return;
        }

        matchedBox = outcome && outcome.type === 'box' ? outcome.box : findMatchingDateBox(card, targetDate);
      }

      const postBoxUnavail = getUnavailableBoxReason(matchedBox);
      if (postBoxUnavail) {
        if (isClassSpecificUnavailability(postBoxUnavail) && canFallbackToBackupClass(plan)) {
          switchToBackupClass(plan, postBoxUnavail);
          return;
        }
        await pauseForJourneyCheck(plan, 'unavailable', postBoxUnavail);
        return;
      }

      if (!matchedBox || !isDateBoxEnabled(matchedBox)) {
        const postArpErr = getOutsideArpError(card);
        if (postArpErr) {
          await pauseForJourneyCheck(plan, 'outside_arp', postArpErr);
          return;
        }
        const postInlineUnavail = getCardInlineUnavailableReason(card);
        if (postInlineUnavail) {
          if (isClassSpecificUnavailability(postInlineUnavail) && canFallbackToBackupClass(plan)) {
            switchToBackupClass(plan, postInlineUnavail);
            return;
          }
          await pauseForJourneyCheck(plan, 'unavailable', postInlineUnavail);
        }
        return;
      }

      const booked = await trySelectBoxAndBookNow(card, matchedBox, targetDate, 800);
      if (!booked) needsClassRefresh = true;
      return;
    }

    // STAGE 4: Passenger Details Page (/nget/booking/psgninput)
    if (url.includes('/psgninput')) {
      if (!psgnPageEnteredAt) {
        psgnPageEnteredAt = Date.now();
        psgnMinDwellMs = randInt(180, 260);
        psgnMissingAlertKey = '';
        psgnMasterRetryUsed = false;
        prewarmPaymentGateways('psgn-entry');
      }

      const wantBhimUpi = getNormalizedPaymentMethod(plan) === 'QR_SCAN';
      const maxAllowed = isTatkalQuota(plan.quota) ? 4 : 6;
      const psgnsToFill = (plan.passengers || []).slice(0, maxAllowed);

      if (!completedSteps.has('psgn-filled')) {
        if (!getPassengerNameInputs()[0]) return;

        completedSteps.add('psgn-filled');
        updateBadge('Filling Passenger Details...', '#137333');

        if (psgnsToFill.length > 1) {
          await ensurePassengerRowsCount(psgnsToFill.length);
        }

        // Non-focus <select> setup runs simultaneously during the first Master List autocomplete wait
        let ranNonFocusSetup = false;
        const runSimultaneousNonFocusSetup = () => {
          if (ranNonFocusSetup) return;
          ranNonFocusSetup = true;
          const liveInputs = getPassengerNameInputs();
          for (let idx = 0; idx < psgnsToFill.length; idx++) {
            const entry = typeof psgnsToFill[idx] === 'string' ? { name: psgnsToFill[idx] } : psgnsToFill[idx] || {};
            const hasManualBoth =
              Boolean(entry.age && /^\d+$/.test(String(entry.age).trim())) &&
              Boolean(entry.gender && String(entry.gender).trim());
            const rowInp = liveInputs[idx];
            if (!rowInp) continue;
            const fields = getPassengerRowFields(findPassengerRowContainer(rowInp));
            if (hasManualBoth && fields.genderSelect && entry.gender) {
              setSelectByText(fields.genderSelect, entry.gender);
            }
            if (fields.berthSelect && entry.berth) {
              setSelectByText(fields.berthSelect, entry.berth);
            }
          }
          if (plan.reservationChoice) {
            const resCtrl = findReservationChoiceControl();
            if (resCtrl && resCtrl.kind === 'select') {
              selectReservationChoice(plan.reservationChoice, true);
            }
          }
        };

        if (psgnsToFill.length === 0) {
          runSimultaneousNonFocusSetup();
        } else {
          for (let i = 0; i < psgnsToFill.length; i++) {
            await fillSinglePassenger(i, psgnsToFill[i], i === 0 ? runSimultaneousNonFocusSetup : null);
          }
          runSimultaneousNonFocusSetup();
        }

        // Tick Other Preferences in top-to-bottom order first (keeps Auto Upgradation clear of sticky header & prevents scroll races!)
        await selectAllOtherPreferencesCheckboxes();

        const resCtrlAfter = plan.reservationChoice ? findReservationChoiceControl() : null;
        if (resCtrlAfter && resCtrlAfter.kind === 'prime') {
          await selectReservationChoice(plan.reservationChoice);
        }

        await applyFoodPreferenceOnPsgn(plan);

        let paymentModeSelected = false;
        for (let attempt = 0; attempt < 3 && !paymentModeSelected; attempt++) {
          paymentModeSelected = await selectPaymentModeRadioOnPsgn(wantBhimUpi);
          if (!paymentModeSelected) await sleep(8);
        }
        if (!paymentModeSelected) {
          updateBadge(wantBhimUpi ? 'Select BHIM/UPI manually' : 'Select Cards/Wallets manually', '#e37400');
          return;
        }
      }

      // Strict Passenger Identity + Completeness Guard: NEVER click Continue if Name doesn't match plan or Age/Gender is blank!
      const missingRow = findFirstIncompletePassengerRow(psgnsToFill);
      if (missingRow) {
        if (missingRow.nameMismatch && missingRow.nameInput && missingRow.rowContainer) {
          clearMismatchedPassengerRow(missingRow.nameInput, missingRow.rowContainer);
          if (missingRow.expectedName) {
            const maxLen = missingRow.nameInput.maxLength > 0 ? missingRow.nameInput.maxLength : 16;
            await fillInputInstant(missingRow.nameInput, missingRow.expectedName.toUpperCase().slice(0, maxLen));
          }
        }

        if (!psgnMasterRetryUsed && psgnsToFill.length > 0 && Date.now() - psgnPageEnteredAt < 4200) {
          psgnMasterRetryUsed = true;
          updateBadge(`Rechecking Master List (${missingRow.label})...`, '#1a73e8');
          await sleep(260);
          completedSteps.delete('psgn-filled');
          return;
        }

        const refreshedMissing = findFirstIncompletePassengerRow(psgnsToFill) || missingRow;
        const alertKey = `${refreshedMissing.rowIndex}|${refreshedMissing.label}`;
        if (psgnMissingAlertKey !== alertKey) {
          psgnMissingAlertKey = alertKey;
          if (refreshedMissing.focusEl) {
            scrollIntoViewIfNeeded(refreshedMissing.focusEl, 24);
            try { refreshedMissing.focusEl.focus({ preventScroll: true }); } catch (_) { refreshedMissing.focusEl.focus(); }
          }
          beep(2, 760);
          updateBadge(`${refreshedMissing.label} not in Master List — Enter Age/Gender (Auto-Continues)`, '#e37400');
        }
        return;
      }

      psgnMissingAlertKey = '';

      const elapsedOnPsgn = Date.now() - psgnPageEnteredAt;
      if (elapsedOnPsgn < psgnMinDwellMs) {
        await sleep(psgnMinDwellMs - elapsedOnPsgn);
      }

      const now = Date.now();
      if (lastContinueClickTime > 0) {
        const btnDisabled = hasDisabledVisibleButtonByText('Continue');
        if (btnDisabled) {
          stageSubmitSawActivity = true;
          lastContinueClickTime = now;
        }
        // If 1.5s elapsed with ZERO spinner, ZERO disabled state, and ZERO toast, the click never triggered a submit — allow clean retry
        const noSubmitStarted = !stageSubmitSawActivity && now - lastContinueClickTime > 1500;
        if (!noSubmitStarted && (now < inFlightHoldUntil || btnDisabled)) {
          updateBadge('Waiting for IRCTC Review Page (Single Request Active)...', '#1a73e8');
          return;
        }
      }

      const psgnRetryWaitMs = sawRetryableSubmitError
        ? randInt(1450, 1950)
        : !stageSubmitSawActivity
        ? 1500
        : randInt(28000, 32000);
      if ((lastContinueClickTime === 0 || now - lastContinueClickTime > psgnRetryWaitMs) && continueRetries < 3) {
        await ensureAutoUpgradationChecked();
        await ensureConfirmBerthsOnlyChecked();
        if (plan.reservationChoice) {
          await selectReservationChoice(plan.reservationChoice, true);
        }
        if (!isExpectedPsgnPaymentModeActive(wantBhimUpi)) {
          const fixedPayRadio = await selectPaymentModeRadioOnPsgn(wantBhimUpi);
          if (!fixedPayRadio) {
            updateBadge(wantBhimUpi ? 'Select BHIM/UPI manually' : 'Select Cards/Wallets manually', '#e37400');
            return;
          }
        }
        if (continueRetries > 0) {
          await applyFoodPreferenceOnPsgn(plan);
          await selectAllOtherPreferencesCheckboxes();
          if (plan.reservationChoice) {
            await selectReservationChoice(plan.reservationChoice);
          }
        }

        const psgnContBtn =
          Array.from(document.querySelectorAll('button, input[type="submit"]')).find((el) => {
            if (!isVisible(el) || isActionControlDisabledOrBusy(el)) return false;
            const t = normalize(el.value || getCleanText(el));
            return t === 'continue';
          }) || null;

        if (!psgnContBtn) return;

        // Lock single-flight timer BEFORE dispatching click so overlapping events can never double-submit
        stageSubmitSawActivity = false;
        lastContinueClickTime = Date.now();
        inFlightHoldUntil = lastContinueClickTime + 14000;

        await instantTrustedSubmitClick(psgnContBtn);
        prewarmPaymentGateways('psgn-submit');
        sawRetryableSubmitError = false;
        continueRetries++;
        updateBadge('Submitted — Waiting for IRCTC Review Page...', '#137333');
        const psgnStarted = await fastWaitForMatch(
          () =>
            !window.location.href.includes('/psgninput') ||
            isLoadingOverlayVisible() ||
            isActionControlDisabledOrBusy(psgnContBtn)
              ? true
              : null,
          45,
          4
        );
        if (!psgnStarted && window.location.href.includes('/psgninput') && isVisible(psgnContBtn)) {
          await instantTrustedSubmitClick(psgnContBtn);
        }
      }
      return;
    }

    // STAGE 5: Review Journey Page (/nget/booking/reviewBooking)
    if (url.includes('/reviewBooking')) {
      if (!reviewPageEnteredAt) {
        reviewPageEnteredAt = Date.now();
        prewarmPaymentGateways('review-entry');
      }

      const manualInput = document.querySelector(
        'input[formcontrolname*="captcha" i], app-captcha input:not([type="hidden"]), .captcha_div input[type="text"], input[id*="captcha" i], input[placeholder*="Captcha" i], input[name*="captcha" i], input[aria-label*="Captcha" i], input[placeholder*="OTP" i], input[id*="otp" i]'
      );
      if (manualInput && isVisible(manualInput)) {
        // Clear any pre-captcha auto-continue timer if captcha loaded late
        if (!stageSubmitSawActivity) {
          lastReviewClickTime = 0;
          inFlightHoldUntil = 0;
        }
        if (!completedSteps.has('review-manual-focused')) {
          completedSteps.add('review-manual-focused');
          scrollIntoViewIfNeeded(manualInput, 24);
          try { manualInput.focus({ preventScroll: true }); } catch (_) { manualInput.focus(); }
          beep(2, 880);
          updateBadge('Enter Captcha & Continue', '#e37400');
        }
        return;
      }

      const reviewScope =
        document.querySelector('app-review-booking') ||
        document.querySelector('app-QuickBook, .review-booking') ||
        document;

      const findReviewContinueBtn = () => {
        for (const el of reviewScope.querySelectorAll('button, input[type="submit"]')) {
          const raw = el.value || el.textContent || '';
          if (!raw || !/\bcontinue\b/i.test(raw)) continue;
          if (!isVisible(el) || isActionControlDisabledOrBusy(el)) continue;
          if (el.closest('app-psgn-input, app-passenger-input')) continue;
          if (normalize(el.value || getCleanText(el)) === 'continue') return el;
        }
        return null;
      };

      // Only wait briefly (90ms) if an actual rendered captcha image/canvas/NLP widget is mounting its input; ignore empty <app-captcha> wrappers!
      const visibleCaptchaMounting = Array.from(
        reviewScope.querySelectorAll(
          'img[src*="captcha" i], .captcha-img img, app-captcha img, app-captcha canvas, #nlpCaptchaContainer > *'
        )
      ).some((el) => {
        if (!isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 36 && r.height >= 16;
      });
      const revContinueCandidate = findReviewContinueBtn();
      const minReviewWaitMs = visibleCaptchaMounting ? 90 : revContinueCandidate ? 0 : 25;
      if (minReviewWaitMs > 0 && Date.now() - reviewPageEnteredAt < minReviewWaitMs) {
        scheduleNextTick(12);
        return;
      }

      const now = Date.now();
      if (lastReviewClickTime > 0) {
        const btnDisabled = hasDisabledVisibleButtonByText('Continue');
        if (btnDisabled) {
          stageSubmitSawActivity = true;
          lastReviewClickTime = now;
        }
        const noSubmitStarted = !stageSubmitSawActivity && now - lastReviewClickTime > 220;
        if (!noSubmitStarted && (now < inFlightHoldUntil || btnDisabled)) {
          updateBadge('Waiting for IRCTC Payment Page (Single Request Active)...', '#1a73e8');
          return;
        }
      }

      const reviewRetryWaitMs = sawRetryableSubmitError
        ? randInt(1100, 1500)
        : !stageSubmitSawActivity
        ? 220
        : randInt(28000, 32000);
      if ((lastReviewClickTime === 0 || now - lastReviewClickTime > reviewRetryWaitMs) && reviewRetries < 4) {
        const revBtn = revContinueCandidate || findReviewContinueBtn();
        if (!revBtn) return;

        stageSubmitSawActivity = false;
        lastReviewClickTime = Date.now();
        inFlightHoldUntil = lastReviewClickTime + 14000;

        await instantTrustedSubmitClick(revBtn);
        sawRetryableSubmitError = false;
        reviewRetries++;
        updateBadge('Submitted — Waiting for IRCTC Payment Page...', '#137333');

        // Immediate 40ms submit-reaction check so a frame-0 hydration race retries right away instead of waiting!
        const revStarted = await fastWaitForMatch(
          () =>
            !window.location.href.includes('/reviewBooking') ||
            isLoadingOverlayVisible() ||
            isActionControlDisabledOrBusy(revBtn)
              ? true
              : null,
          40,
          3
        );
        if (!revStarted && window.location.href.includes('/reviewBooking')) {
          const lateCaptcha = document.querySelector(
            'input[formcontrolname*="captcha" i], app-captcha input:not([type="hidden"]), input[id*="captcha" i], input[placeholder*="Captcha" i], input[placeholder*="OTP" i]'
          );
          if (!lateCaptcha || !isVisible(lateCaptcha)) {
            const freshRevBtn = findReviewContinueBtn();
            if (freshRevBtn) {
              await instantTrustedSubmitClick(freshRevBtn);
            }
          }
        }
      }
      return;
    }

    // STAGE 6: Payment Options Page (/nget/payment/bkgPaymentOptions)
    if (url.includes('/bkgPaymentOptions')) {
      if (!paymentPageEnteredAt) {
        paymentPageEnteredAt = Date.now();
        if (window.scrollY > 120) {
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      }
      invalidateStage6Cache();

      if (hasVisibleEwalletManualPrompt()) {
        detachTrustedInput();
        if (!completedSteps.has('ewallet-manual-focused')) {
          completedSteps.add('ewallet-manual-focused');
          const firstInput = getVisibleEwalletManualInputs()[0];
          if (firstInput) {
            scrollIntoViewIfNeeded(firstInput, 20);
            try { firstInput.focus({ preventScroll: true }); } catch (_) { firstInput.focus(); }
          }
          beep(2, 880);
        }
        updateBadge('Complete e-Wallet Password / OTP', '#1a73e8');
        return;
      }

      const rawMethod = getNormalizedPaymentMethod(plan);
      const effectiveMethod = rawMethod;

      if (completedSteps.has('payment-manual-handoff')) {
        if (effectiveMethod === 'QR_SCAN') {
          const paytmReject = isNonPaytmGatewayText;
          const phonePeReject = isNonPhonePeGatewayText;
          const payuReject = isNonPayuGatewayText;
          const mpsPaytmCheck = findPaytmCard();
          const mpsPhonePeCheck = findPhonePeCard();
          const mpsPayuCheck = findPayuCard();
          const bhimCheck = findPaytmUpiBhimCard();
          const ipayCheck = findIpayNewCard();
          const anyQrSelected =
            (mpsPaytmCheck && isGatewayCardSelected(mpsPaytmCheck, isPaytmMpsText, paytmReject)) ||
            (mpsPhonePeCheck && isGatewayCardSelected(mpsPhonePeCheck, isPhonePeMpsText, phonePeReject)) ||
            (mpsPayuCheck && isGatewayCardSelected(mpsPayuCheck, isPayuMpsText, payuReject)) ||
            (bhimCheck && isGatewayCardSelected(bhimCheck, isPaytmUpiBhimText, paytmReject)) ||
            (ipayCheck &&
              isGatewayCardSelected(
                ipayCheck,
                isIpayNewText,
                (t) => !t.includes('irctc ipay new') && t.includes('credit card/debit card/upi')
              ));
          if (!anyQrSelected) return;
        } else if (effectiveMethod === 'CREDIT_CARD') {
          const check = findIpayNewCard();
          if (
            !check ||
            !isGatewayCardSelected(
              check,
              isIpayNewText,
              (t) => !t.includes('irctc ipay new') && t.includes('credit card/debit card/upi')
            )
          ) {
            return;
          }
        } else if (effectiveMethod === 'NETBANKING') {
          const isBank = makeBankCardMatcher(plan.netbankingBank);
          const check = findNetbankingBankCard(plan.netbankingBank);
          if (!check || !isGatewayCardSelected(check, isBank)) return;
        } else if (effectiveMethod === 'E_WALLET') {
          if (!isEwalletLeftTabActive()) return;
        } else {
          return;
        }
        completedSteps.delete('payment-manual-handoff');
      }

      const now = Date.now();
      let forceCardClick = false;

      if (completedSteps.has('payment-triggered')) {
        if (effectiveMethod === 'E_WALLET') {
          const ewToast = now - lastPayBookClickTime > 260 ? await inspectStage6PaymentErrorToast() : 'none';
          if ((ewToast === 'select_payment' || ewToast === 'gateway_error') && payBookRetries < 2) {
            completedSteps.delete('payment-triggered');
            forceCardClick = true;
          } else {
            detachTrustedInput();
            return;
          }
        }
      }

      if (completedSteps.has('payment-triggered')) {
        const payBtnDisabled = hasDisabledVisibleButtonByText('Pay & Book');
        if (payBtnDisabled) {
          stageSubmitSawActivity = true;
          lastPayBookClickTime = now;
        }

        // Never switch away from an in-flight Paytm submission while Pay & Book is disabled/submitting
        const toastKind =
          !payBtnDisabled && now - lastPayBookClickTime > 420 ? await inspectStage6PaymentErrorToast() : 'none';
        const hasGatewayFailure = !payBtnDisabled && (toastKind === 'gateway_error' || sawRetryableSubmitError);

        if (hasGatewayFailure && effectiveMethod === 'QR_SCAN') {
          sawRetryableSubmitError = false;
          if (completedSteps.has('qr-trying-mps-paytm')) {
            completedSteps.delete('qr-trying-mps-paytm');
            completedSteps.add('qr-mps-paytm-absent');
            completedSteps.delete('payment-triggered');
            payBookRetries = 0;
            updateBadge('Paytm unavailable -> Switching to PhonePe...', '#e37400');
          } else if (completedSteps.has('qr-trying-mps-phonepe')) {
            completedSteps.delete('qr-trying-mps-phonepe');
            completedSteps.add('qr-mps-phonepe-absent');
            completedSteps.delete('payment-triggered');
            payBookRetries = 0;
            updateBadge('PhonePe unavailable -> Switching to PayU...', '#e37400');
          } else if (completedSteps.has('qr-trying-mps-payu')) {
            completedSteps.delete('qr-trying-mps-payu');
            completedSteps.add('qr-mps-payu-absent');
            completedSteps.delete('payment-triggered');
            payBookRetries = 0;
            updateBadge('PayU unavailable -> Switching to BHIM / Paytm UPI...', '#e37400');
          } else if (completedSteps.has('qr-trying-bhim-paytm')) {
            completedSteps.delete('qr-trying-bhim-paytm');
            completedSteps.add('qr-bhim-paytm-absent');
            completedSteps.delete('payment-triggered');
            payBookRetries = 0;
            updateBadge('Paytm UPI unavailable -> Switching to IRCTC iPay QR...', '#e37400');
          } else if (payBookRetries < 2) {
            completedSteps.delete('payment-triggered');
            forceCardClick = true;
          } else {
            return;
          }
        } else {
          const sawSelectToast = toastKind === 'select_payment';
          const noPaySubmitStarted = !stageSubmitSawActivity && !payBtnDisabled && now - lastPayBookClickTime > 850;
          if (!sawSelectToast && !hasGatewayFailure && !noPaySubmitStarted && (now < inFlightHoldUntil || payBtnDisabled)) {
            return;
          }
          const payRetryWaitMs = hasGatewayFailure
            ? randInt(1100, 1500)
            : !stageSubmitSawActivity
            ? 850
            : 12000;
          const timedOut = now - lastPayBookClickTime > payRetryWaitMs;
          if ((sawSelectToast || hasGatewayFailure || timedOut) && payBookRetries < 2) {
            completedSteps.delete('payment-triggered');
            sawRetryableSubmitError = false;
            forceCardClick = true;
          } else {
            return;
          }
        }
      }

      // FLOW A: E-WALLET
      if (effectiveMethod === 'E_WALLET') {
        if (!isEwalletLeftTabActive()) {
          updateBadge('Opening IRCTC e-Wallet...', '#137333');
          const clickedTab = await clickLeftPaymentTab(
            isEwalletTabLabel,
            () => isEwalletLeftTabActive(),
            260
          );
          if (!clickedTab && !isEwalletLeftTabActive()) {
            const healedEw = await trySystem2VisionSelfHeal({
              stage: 'payment-ewallet',
              stuckReason: 'IRCTC e-Wallet tab selector did not activate the e-Wallet pane',
              goal: 'Click the E-Wallet (Instant Payment) tab on the left under Payment Methods.'
            });
            if (healedEw) return;
            completedSteps.add('payment-manual-handoff');
            beep(2, 780);
            updateBadge('Select E-Wallet manually', '#e37400');
            return;
          }
          completedSteps.add('ewallet-tab-clicked');
        }

        if (hasVisibleEwalletManualPrompt()) {
          detachTrustedInput();
          updateBadge('Complete e-Wallet Password / OTP', '#1a73e8');
          return;
        }

        // If wallet balance is below the ticket fare, click IRCTC's integrated "ADD AND PAY" button inside E-Wallet
        const addAndPayBtn =
          findEwalletAddAndPayBtn() ||
          (isEwalletInsufficientBalance() ? await fastWaitForMatch(findEwalletAddAndPayBtn, 240, 4) : null);

        if (addAndPayBtn) {
          completedSteps.add('payment-triggered');
          stageSubmitSawActivity = false;
          lastPayBookClickTime = Date.now();
          sawRetryableSubmitError = false;
          inFlightHoldUntil = lastPayBookClickTime + 12000;
          payBookRetries++;
          state.paymentStarted = true;
          chrome.storage.local.set({ paymentStarted: true });
          updateBadge('Opening e-Wallet Add & Pay...', '#1a73e8');
          await instantTrustedSubmitClick(addAndPayBtn);
          beep(1, 920);
          return;
        }

        // If IRCTC renders a selectable right-hand e-Wallet card before enabling Pay & Book, select it cleanly
        const ewCard = findEwalletRightCard();
        if (ewCard && (!findPayAndBookBtn() || forceCardClick)) {
          const ewReject = (t) =>
            t.includes('insufficient') ||
            t.includes('add and pay') ||
            t.includes('multiple payment') ||
            t.includes('irctc ipay') ||
            t.includes('wallets / cash card');
          await selectGatewayCardWithVerify(
            findEwalletRightCard,
            isEwalletRightCardText,
            ewReject,
            forceCardClick,
            true,
            40
          );
        }

        await clickPayAndBookWithBadge('Complete e-Wallet Payment', isEwalletLeftTabActive);
        return;
      }

      // FLOW B: CREDIT CARD
      if (effectiveMethod === 'CREDIT_CARD') {
        const ipayReject = (t) => !t.includes('irctc ipay new') && t.includes('credit card/debit card/upi');
        if (!completedSteps.has('ipay-tab-selected') || !findIpayNewCard()) {
          const pickedTab = await clickLeftPaymentTab(
            (t) => t.includes('irctc ipay') && !t.includes('irctc ipay new'),
            findIpayNewCard,
            110
          );
          if (!pickedTab && !findIpayNewCard()) return;
          completedSteps.add('ipay-tab-selected');
        }

        updateBadge('Selecting IRCTC iPay New...', '#137333');
        const selected = await selectGatewayCardWithVerify(
          findIpayNewCard,
          isIpayNewText,
          ipayReject,
          forceCardClick,
          true,
          30
        );

        const verifyCcStillSelected = () => {
          const c = findIpayNewCard();
          return Boolean(c && isGatewayCardSelected(c, isIpayNewText, ipayReject));
        };

        if (!selected || !verifyCcStillSelected()) {
          const healedCc = await trySystem2VisionSelfHeal({
            stage: 'payment-ipay-card',
            stuckReason: 'IRCTC iPay New gateway card was not selected by standard selectors',
            goal: 'Select the IRCTC iPay / Credit-Debit-UPI gateway option card on the right.'
          });
          if (healedCc) return;
          completedSteps.add('payment-manual-handoff');
          beep(2, 780);
          updateBadge('Click IRCTC iPay New manually', '#e37400');
          return;
        }

        await clickPayAndBookWithBadge('Opening IRCTC iPay...', verifyCcStillSelected);
        return;
      }

      // FLOW C: NETBANKING
      if (effectiveMethod === 'NETBANKING') {
        const bankName = (plan.netbankingBank || '').trim();
        if (!bankName) {
          completedSteps.add('payment-manual-handoff');
          beep(2, 780);
          updateBadge('Select bank manually', '#e37400');
          return;
        }

        const isBankText = makeBankCardMatcher(bankName);
        const nbReject = (t) => t.includes('multiple payment') || t.includes('irctc ipay');
        const findBankFn = () => findNetbankingBankCard(bankName);

        if (!completedSteps.has('netbanking-tab-selected') || !findBankFn()) {
          const pickedTab = await clickLeftPaymentTab(
            (t) => t === 'netbanking' || (t.startsWith('netbanking') && t.length <= 24),
            findBankFn,
            110
          );
          if (!pickedTab && !findBankFn()) return;
          completedSteps.add('netbanking-tab-selected');
        }

        updateBadge(`Selecting ${bankName}...`, '#137333');
        const selected = await selectGatewayCardWithVerify(
          findBankFn,
          isBankText,
          nbReject,
          forceCardClick,
          false,
          30
        );

        const verifyNbStillSelected = () => {
          const c = findBankFn();
          return Boolean(
            c && isGatewayCardSelected(c, isBankText, nbReject) && !isOtherSiblingCardSelected(c, isBankText)
          );
        };

        if (!selected || !verifyNbStillSelected()) {
          const healedNb = await trySystem2VisionSelfHeal({
            stage: 'payment-netbanking',
            stuckReason: `Netbanking card for ${bankName} was not matched`,
            goal: `Select ${bankName} under Netbanking so Pay & Book can be clicked.`
          });
          if (healedNb) return;
          completedSteps.add('payment-manual-handoff');
          beep(2, 780);
          updateBadge(`Click ${bankName} manually`, '#e37400');
          return;
        }

        await clickPayAndBookWithBadge(`Opening ${bankName}...`, verifyNbStillSelected);
        return;
      }

      // FLOW D: QR-SCAN (Strict 5-Tier Cascade — NO Amazon Pay / Razorpay!)
      // Priority 1: Multiple Payment Service -> Paytm
      // Priority 2: Multiple Payment Service -> PhonePe
      // Priority 3: Multiple Payment Service -> PayU (auto-clicks "Pay through UPI QR Code")
      // Priority 4: BHIM/ UPI/ USSD -> Paytm UPI ("Paytm UPI" / "Pay using BHIM (Powered by PAYTM)")
      // Priority 5 (STRICTLY LAST RESORT): IRCTC iPay -> IRCTC iPay New (ONLY if Tiers 1-4 are absent or error out!)
      if (!hasAnyRightGatewayCardVisible() && !hasAnyLeftPaymentTabVisible()) {
        return;
      }

      const paytmReject = isNonPaytmGatewayText;
      const phonePeReject = isNonPhonePeGatewayText;
      const payuReject = isNonPayuGatewayText;
      const ipayReject = (t) => !isIpayNewText(t) && (t.includes('multiple payment') || t.includes('bhim'));
      const isMpsLeftTab = (t) =>
        t.includes('multiple payment') &&
        !t.includes('irctc ipay') &&
        !/^(?:bhim|upi\s*\/\s*ussd|netbanking|debit\s+card)\b/i.test(t);
      const isBhimLeftTab = (t) =>
        (/\bbhim\b/i.test(t) || /\bupi\s*\/\s*ussd\b/i.test(t)) &&
        !t.includes('irctc ipay') &&
        !t.includes('multiple payment');
      const isIpayLeftTab = (t) => t.includes('irctc ipay') && !t.includes('irctc ipay new');

      const trySelectAndSubmitQrTier = async (findFn, matchFn, rejectFn, stepFlag, selectMsg, openMsg) => {
        const card = findFn();
        if (!card) return 'missing';
        updateBadge(selectMsg, '#137333');
        const selected = await selectGatewayCardWithVerify(
          findFn,
          matchFn,
          rejectFn,
          forceCardClick,
          true,
          0
        );
        const verifyReady = () => {
          const live = findFn();
          return Boolean(live && !hasAnyIpayRightCardVisible() && !isOtherSiblingCardSelected(live, matchFn));
        };
        if (selected && verifyReady()) {
          completedSteps.add(stepFlag);
          if (await clickPayAndBookWithBadge(openMsg, verifyReady)) {
            return 'submitted';
          }
          completedSteps.delete(stepFlag);
        }
        return 'unconfirmed';
      };

      // --- TIERS 1, 2 & 3: Multiple Payment Service -> Paytm -> PhonePe -> PayU ---
      const needMpsTier =
        !completedSteps.has('qr-mps-paytm-absent') ||
        !completedSteps.has('qr-mps-phonepe-absent') ||
        !completedSteps.has('qr-mps-payu-absent');

      if (needMpsTier) {
        const hasMpsLeftTabNode = Boolean(findLeftPaymentTab(isMpsLeftTab));
        const hasBhimOrOtherLeftTabsMounted = Boolean(
          findLeftPaymentTab(isBhimLeftTab) || findLeftPaymentTab(isIpayLeftTab) || hasAnyLeftPaymentTabVisible()
        );
        const ipayTabCurrentlyDefaultOpen = !hasMpsLeftTabNode
          ? false
          : !completedSteps.has('mps-category-selected') && isLeftCategoryTabActive(isIpayLeftTab);
        const hasAnyMpsTargetCardNow = () => Boolean(findPaytmCard() || findPhonePeCard() || findPayuCard());

        if (!hasMpsLeftTabNode && (ipayTabCurrentlyDefaultOpen || !hasAnyMpsTargetCardNow())) {
          // ZERO-WAIT FAST PATH: Once #pay-type has mounted its left tabs (e.g. IRCTC iPay + BHIM/UPI/USSD in BHIM/UPI mode)
          // and Multiple Payment Service is not in that tab list, skip MPS in 0ms instead of stalling 1.4s on IRCTC iPay!
          if (!hasBhimOrOtherLeftTabsMounted && Date.now() - paymentPageEnteredAt < 280) {
            scheduleNextTick(8);
            return;
          }
          completedSteps.add('qr-mps-paytm-absent');
          completedSteps.add('qr-mps-phonepe-absent');
          completedSteps.add('qr-mps-payu-absent');
        } else {
          // Click Multiple Payment Service immediately (skip scanning right pane first when IRCTC iPay is default-open!)
          let mpsPaneReady =
            (!ipayTabCurrentlyDefaultOpen && hasAnyMpsTargetCardNow()) ||
            (completedSteps.has('mps-category-selected') &&
              !hasAnyIpayRightCardVisible() &&
              isLeftCategoryTabActive(isMpsLeftTab));

          if (!mpsPaneReady) {
            const sigBeforeMps = getRightGatewayPaneSignature();
            mpsPaneReady = await clickLeftPaymentTab(
              isMpsLeftTab,
              () =>
                hasAnyMpsTargetCardNow() ||
                (!hasAnyIpayRightCardVisible() &&
                  (getRightGatewayPaneSignature() !== sigBeforeMps || isLeftCategoryTabActive(isMpsLeftTab)) &&
                  hasAnyRightGatewayCardVisible()),
              150
            );
            if (!mpsPaneReady) {
              if (hasAnyIpayRightCardVisible() && Date.now() - paymentPageEnteredAt < 900) {
                scheduleNextTick(8);
                return;
              }
            } else {
              completedSteps.add('mps-category-selected');
            }
          }

          if (mpsPaneReady) {
            if (!hasAnyMpsTargetCardNow()) {
              await fastWaitForMatch(
                () => findPaytmCard() || findPhonePeCard() || findPayuCard(),
                220,
                4
              );
            }

            // Tier 1: Multiple Payment Service -> Paytm
            if (!completedSteps.has('qr-mps-paytm-absent')) {
              const foundPaytm = findPaytmCard() || (await fastWaitForMatch(findPaytmCard, 80, 3));
              if (foundPaytm) {
                const res = await trySelectAndSubmitQrTier(
                  findPaytmCard,
                  isPaytmMpsText,
                  paytmReject,
                  'qr-trying-mps-paytm',
                  'Selecting Paytm...',
                  'Opening Paytm QR...'
                );
                if (res === 'submitted') return;
                // NEVER mark a visible Paytm card absent just to fall through to IRCTC iPay!
                if (Date.now() - paymentPageEnteredAt < 3400) return;
              } else {
                completedSteps.add('qr-mps-paytm-absent');
              }
            }

            // Tier 2: Multiple Payment Service -> PhonePe
            if (!completedSteps.has('qr-mps-phonepe-absent')) {
              const foundPhonePe = findPhonePeCard() || (await fastWaitForMatch(findPhonePeCard, 50, 3));
              if (foundPhonePe) {
                const res = await trySelectAndSubmitQrTier(
                  findPhonePeCard,
                  isPhonePeMpsText,
                  phonePeReject,
                  'qr-trying-mps-phonepe',
                  'Selecting PhonePe...',
                  'Opening PhonePe QR...'
                );
                if (res === 'submitted') return;
                if (Date.now() - paymentPageEnteredAt < 3400) return;
              } else {
                completedSteps.add('qr-mps-phonepe-absent');
              }
            }

            // Tier 3: Multiple Payment Service -> PayU
            if (!completedSteps.has('qr-mps-payu-absent')) {
              const foundPayu = findPayuCard() || (await fastWaitForMatch(findPayuCard, 50, 3));
              if (foundPayu) {
                const res = await trySelectAndSubmitQrTier(
                  findPayuCard,
                  isPayuMpsText,
                  payuReject,
                  'qr-trying-mps-payu',
                  'Selecting PayU...',
                  'Opening PayU QR...'
                );
                if (res === 'submitted') return;
                if (Date.now() - paymentPageEnteredAt < 3400) return;
              } else {
                completedSteps.add('qr-mps-payu-absent');
              }
            }
          }
        }
      }

      // --- TIER 4: BHIM/ UPI/ USSD -> Paytm UPI (Strictly Paytm UPI ONLY — NEVER Amazon Pay!) ---
      if (!completedSteps.has('qr-bhim-paytm-absent')) {
        const hasBhimLeftTabNode = Boolean(findLeftPaymentTab(isBhimLeftTab));
        const hasBhimPaytmNow = () =>
          Boolean(!hasAnyIpayRightCardVisible() && !findPhonePeCard() && !findPayuCard() && findPaytmUpiBhimCard());

        if (!hasBhimLeftTabNode && !hasBhimPaytmNow()) {
          if (!hasAnyLeftPaymentTabVisible() && Date.now() - paymentPageEnteredAt < 280) {
            scheduleNextTick(8);
            return;
          }
          completedSteps.add('qr-bhim-paytm-absent');
        } else {
          // Click BHIM/ UPI/ USSD left tab immediately in 0ms!
          let bhimReady =
            (completedSteps.has('qr-bhim-tab-selected') &&
              !hasAnyIpayRightCardVisible() &&
              isLeftCategoryTabActive(isBhimLeftTab)) ||
            (completedSteps.has('qr-bhim-tab-selected') && hasBhimPaytmNow());

          if (!bhimReady) {
            const sigBeforeBhim = getRightGatewayPaneSignature();
            bhimReady = await clickLeftPaymentTab(
              isBhimLeftTab,
              () =>
                !hasAnyIpayRightCardVisible() &&
                (hasBhimPaytmNow() ||
                  (getRightGatewayPaneSignature() !== sigBeforeBhim && hasAnyRightGatewayCardVisible()) ||
                  isLeftCategoryTabActive(isBhimLeftTab)),
              150
            );
            if (!bhimReady) {
              if (hasAnyIpayRightCardVisible() && Date.now() - paymentPageEnteredAt < 1100) {
                scheduleNextTick(8);
                return;
              }
            } else {
              completedSteps.add('qr-bhim-tab-selected');
            }
          }

          if (bhimReady) {
            const bhimPaytmCard = findPaytmUpiBhimCard() || (await fastWaitForMatch(findPaytmUpiBhimCard, 90, 2));
            if (bhimPaytmCard) {
              const res = await trySelectAndSubmitQrTier(
                findPaytmUpiBhimCard,
                isPaytmUpiBhimText,
                paytmReject,
                'qr-trying-bhim-paytm',
                'Selecting Paytm UPI...',
                'Opening Paytm UPI...'
              );
              if (res === 'submitted') return;
              if (Date.now() - paymentPageEnteredAt < 3600) return;
            } else {
              // Only Paytm UPI is allowed in Tier 4 (Amazon Pay is intentionally skipped!) -> proceed to Tier 5 IRCTC iPay
              completedSteps.add('qr-bhim-paytm-absent');
            }
          }
        }
      }

      // --- TIER 5 (STRICTLY LAST RESORT): IRCTC iPay -> IRCTC iPay New ---
      const anyHigherQrCardCurrentlyVisible = Boolean(
        (!completedSteps.has('qr-mps-paytm-absent') && findPaytmCard()) ||
          (!completedSteps.has('qr-mps-phonepe-absent') && findPhonePeCard()) ||
          (!completedSteps.has('qr-mps-payu-absent') && findPayuCard()) ||
          (!completedSteps.has('qr-bhim-paytm-absent') && findPaytmUpiBhimCard())
      );
      const allHigherQrTiersExhausted =
        !anyHigherQrCardCurrentlyVisible &&
        completedSteps.has('qr-mps-paytm-absent') &&
        completedSteps.has('qr-mps-phonepe-absent') &&
        completedSteps.has('qr-mps-payu-absent') &&
        completedSteps.has('qr-bhim-paytm-absent');

      if (allHigherQrTiersExhausted && !completedSteps.has('qr-ipay-absent')) {
        let ipayReady = Boolean(findIpayNewCard() && isLeftCategoryTabActive(isIpayLeftTab));
        const hasIpayTab = Boolean(findIpayNewCard()) || Boolean(findLeftPaymentTab(isIpayLeftTab));
        if (!hasIpayTab) {
          completedSteps.add('qr-ipay-absent');
        } else {
          if (!ipayReady && findLeftPaymentTab(isIpayLeftTab)) {
            ipayReady = await clickLeftPaymentTab(isIpayLeftTab, findIpayNewCard, 220);
            completedSteps.add('qr-ipay-tab-selected');
          }

          const ipayCard = findIpayNewCard() || (await fastWaitForMatch(findIpayNewCard, 60, 3));
          if (ipayCard) {
            updateBadge('Selecting IRCTC iPay New (QR)...', '#137333');
            const ipaySelected = await selectGatewayCardWithVerify(
              findIpayNewCard,
              (t) => isIpayNewText(t) || isAnyIpayRightCardText(t),
              ipayReject,
              forceCardClick,
              true,
              30
            );
            const verifyIpayReady = () => {
              const c = findIpayNewCard();
              return Boolean(c && !isOtherSiblingCardSelected(c, (t) => isIpayNewText(t) || isAnyIpayRightCardText(t)));
            };
            if (ipaySelected && verifyIpayReady()) {
              completedSteps.add('qr-trying-ipay');
              if (await clickPayAndBookWithBadge('Opening IRCTC iPay QR...', verifyIpayReady)) {
                return;
              }
              completedSteps.delete('qr-trying-ipay');
              if (Date.now() - paymentPageEnteredAt < 2400) return;
            }
          }
          completedSteps.add('qr-ipay-absent');
        }
      }

      // Hydration recovery: if /bkgPaymentOptions is still under 1.8s old, clear transient absent flags and re-sweep cleanly
      if (Date.now() - paymentPageEnteredAt < 1800) {
        [
          'mps-category-selected',
          'qr-mps-paytm-absent',
          'qr-mps-phonepe-absent',
          'qr-mps-payu-absent',
          'qr-bhim-tab-selected',
          'qr-bhim-paytm-absent',
          'qr-ipay-tab-selected',
          'qr-ipay-absent'
        ].forEach((k) => completedSteps.delete(k));
        return;
      }

      const healedQr = await trySystem2VisionSelfHeal({
        stage: 'payment-qr-options',
        stuckReason: 'All 5 standard QR gateway selectors (Paytm, PhonePe, PayU, BHIM Paytm UPI, IRCTC iPay) fell through',
        goal: 'Select Paytm, PhonePe, PayU, or Paytm UPI (NEVER select Amazon Pay or Razorpay; use IRCTC iPay only if Paytm/PhonePe/PayU/Paytm UPI are absent) and click Pay & Book.'
      });
      if (healedQr) return;

      completedSteps.add('payment-manual-handoff');
      beep(2, 780);
      updateBadge('Select QR Payment Option manually', '#e37400');
      return;
    }

    const healedUnknownStage = await trySystem2VisionSelfHeal({
      stage: 'unknown-irctc-stage',
      stuckReason: `Unrecognized IRCTC checkout route: ${url}`,
      goal: 'Advance safely toward ticket booking / payment if an obvious Continue or Proceed button is visible.'
    });
    if (!healedUnknownStage) {
      updateBadge('Waiting - Handle manually if needed', '#e37400');
    }
  } finally {
    isBusy = false;
    if (watchActive && isEngineActive() && (pendingImmediateKick || getStageKeyFromUrl(window.location.href) !== lastStageKey)) {
      pendingImmediateKick = false;
      triggerInstantMicroKick();
    }
  }
}

function isUltraInstantCheckoutUrl(u) {
  return (
    u.includes('/reviewBooking') ||
    u.includes('/bkgPaymentOptions') ||
    u.includes('irctcpayments.com') ||
    u.includes('payu.in') ||
    u.includes('payubiz.in')
  );
}

function isFastCheckoutStageUrl(u) {
  return (
    u.includes('/train-list') ||
    u.includes('/psgninput') ||
    isUltraInstantCheckoutUrl(u) ||
    u.includes('phonepe.com')
  );
}

function isEngineActive() {
  return Boolean(state.armed || state.warmupActive);
}

function triggerInstantMicroKick() {
  if (!watchActive || !isEngineActive()) return;
  if (isBusy) {
    pendingImmediateKick = true;
    return;
  }
  const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!microKickQueued && nowPerf - lastMicroKickAt >= 2) {
    microKickQueued = true;
    lastMicroKickAt = nowPerf;
    queueMicrotask(async () => {
      microKickQueued = false;
      if (!watchActive || !isEngineActive() || isBusy) return;
      await runEngine();
      if (watchActive && isEngineActive()) scheduleNextTick();
    });
    return;
  }
  if (!domKickTimer) {
    domKickTimer = setTimeout(() => {
      domKickTimer = null;
      if (watchActive && isEngineActive() && !isBusy) {
        triggerInstantMicroKick();
      }
    }, 2);
  }
}

function scheduleNextTick(immediateMs = null) {
  if (!watchActive || !isEngineActive()) return;
  if (pollTimer) clearTimeout(pollTimer);
  const u = window.location.href;
  const delay =
    typeof immediateMs === 'number'
      ? immediateMs
      : isUltraInstantCheckoutUrl(u)
      ? randInt(4, 7)
      : isFastCheckoutStageUrl(u)
      ? randInt(8, 14)
      : randInt(28, 48);

  pollTimer = setTimeout(async () => {
    pollTimer = null;
    await runEngine();
    if (watchActive && isEngineActive()) scheduleNextTick();
  }, delay);
}

let navHooksInstalled = false;
function ensureSpaNavigationHooks() {
  if (navHooksInstalled) return;
  navHooksInstalled = true;
  const onRouteShift = () => {
    if (!watchActive || !isEngineActive()) return;
    if (isUltraInstantCheckoutUrl(window.location.href) || getStageKeyFromUrl(window.location.href) !== lastStageKey) {
      triggerInstantMicroKick();
    }
  };
  window.addEventListener('popstate', onRouteShift);
  window.addEventListener('hashchange', onRouteShift);
  try {
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigatesuccess', onRouteShift);
    }
  } catch (_) {}
}

function ensureDomKickObserver() {
  ensureSpaNavigationHooks();
  if (domObserver || typeof MutationObserver === 'undefined' || !document.documentElement) return;
  domObserver = new MutationObserver(() => {
    if (!watchActive || !isEngineActive()) return;
    const u = window.location.href;
    const routeShifted = getStageKeyFromUrl(u) !== lastStageKey;

    // O(1) Spinner Check: skip full-DOM scans while activeLoaderEl is still visible,
    // and fire <0.2ms microtask wakeup the instant IRCTC hides it (even via style="display: none")!
    if (loaderWasVisible && !routeShifted) {
      if (isActiveLoaderStillSpinningFast()) return;
      loaderWasVisible = false;
      triggerInstantMicroKick();
      return;
    }

    const onActiveTrainList = u.includes('/train-list') && (!rushSawPreOpen || rushFinalHitDone);
    if (routeShifted || isUltraInstantCheckoutUrl(u) || onActiveTrainList) {
      loaderWasVisible = false;
      triggerInstantMicroKick();
      return;
    }
    if (isBusy || domKickTimer) return;
    const fastStage = isFastCheckoutStageUrl(u);
    domKickTimer = setTimeout(() => {
      domKickTimer = null;
      if (watchActive && isEngineActive() && !isBusy) {
        scheduleNextTick(fastStage ? 0 : 4);
      }
    }, fastStage ? 2 : 8);
  });
  domObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'disabled', 'hidden', 'aria-busy']
  });
}

function startWatching() {
  watchActive = true;
  ensureDomKickObserver();
  prewarmTrustedInput();
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  scheduleNextTick(0);
}

function stopWatching() {
  watchActive = false;
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  if (domKickTimer) {
    clearTimeout(domKickTimer);
    domKickTimer = null;
  }
  if (domObserver) {
    domObserver.disconnect();
    domObserver = null;
  }
}

chrome.storage.local.get(
  ['armed', 'warmupActive', 'bookingPlan', 'paymentStarted', 'needsReSearch', 'agentAlert', 'irctcCredentials'],
  (data) => {
    state.armed = !!data.armed;
    state.warmupActive = !!data.warmupActive;
    state.plan = data.bookingPlan || null;
    state.paymentStarted = !!data.paymentStarted;
    state.needsReSearch = !!data.needsReSearch;
    state.irctcCredentials = data.irctcCredentials || null;
    if (state.armed) {
      updateBadge(state.paymentStarted ? 'Waiting for Payment / Result' : 'ARMED', '#137333');
      startWatching();
    } else if (state.warmupActive) {
      updateBadge('Warming Up & Auto-Login...', '#1a73e8');
      startWatching();
    } else if (data.agentAlert && data.agentAlert.message) {
      updateBadge(data.agentAlert.badgeText || 'Check details in popup & confirm', '#e37400');
    }
  }
);

chrome.storage.onChanged.addListener((changes) => {
  if (changes.bookingPlan) state.plan = changes.bookingPlan.newValue;
  if (changes.paymentStarted) state.paymentStarted = !!changes.paymentStarted.newValue;
  if (changes.needsReSearch) state.needsReSearch = !!changes.needsReSearch.newValue;
  if (changes.irctcCredentials) {
    state.irctcCredentials = changes.irctcCredentials.newValue || null;
    resetLoginAttemptTracking();
  }

  if (changes.warmupActive) {
    state.warmupActive = !!changes.warmupActive.newValue;
    if (state.warmupActive && !state.armed) {
      resetStageCounters();
      resetLoginAttemptTracking();
      updateBadge('Warming Up & Auto-Login...', '#1a73e8');
      startWatching();
    } else if (!state.warmupActive && !state.armed && !changes.armed) {
      stopWatching();
      detachTrustedInput();
    }
  }

  if (changes.armed) {
    state.armed = !!changes.armed.newValue;
    resetStageCounters();
    resetLoginAttemptTracking();
    if (state.armed) {
      state.warmupActive = false;
      lastDisarmBadge = null;
      state.paymentStarted = false;
      postPaymentSeenAt = 0;
      if (!changes.paymentStarted || changes.paymentStarted.newValue !== false) {
        chrome.storage.local.set({ paymentStarted: false });
      }
      updateBadge('ARMED - Ready', '#137333');
      startWatching();
    } else if (!state.warmupActive) {
      stopWatching();
      detachTrustedInput();
      const recentReason =
        lastDisarmBadge && Date.now() - lastDisarmBadge.at < 8000 ? lastDisarmBadge : null;
      chrome.storage.local.get(['agentAlert'], (d) => {
        if (d.agentAlert && d.agentAlert.message) {
          updateBadge(d.agentAlert.badgeText || 'Check details in popup & confirm', '#e37400');
        } else if (recentReason && recentReason.text) {
          updateBadge(recentReason.text, recentReason.color || '#5f6368');
        } else {
          updateBadge('STOPPED', '#5f6368');
        }
      });
    }
  }
});

// === STAGE 3: DISARMED LIVE TRAIN FINDER (#3) & SEAT/QUOTA ADVISOR (#6) ===
const KNOWN_CLASS_CODES = ['1A', '2A', '3A', '3E', 'EC', 'CC', 'SL', '2S', 'EA', 'EV', 'FC'];

function extractClassesFromTrainCard(card) {
  const found = [];
  const raw = card.innerText || '';
  const parenMatches = raw.matchAll(/\(([123]A|3E|SL|CC|EC|2S|FC|EA|EV)\)/gi);
  for (const m of parenMatches) {
    const code = m[1].toUpperCase();
    if (!found.includes(code)) found.push(code);
  }
  if (found.length > 0) return found;

  for (const code of KNOWN_CLASS_CODES) {
    const hasTab = Array.from(card.querySelectorAll('strong, span, div, li')).some((el) => {
      if (!isVisible(el)) return false;
      const t = getCleanText(el).toUpperCase();
      return t === code || t.includes(`(${code})`);
    });
    if (hasTab) found.push(code);
  }
  return found;
}

function cleanBoxAvailabilityText(rawBoxText) {
  if (!rawBoxText) return '';
  return rawBoxText
    .replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*[\s,.\-]*/i, '')
    .replace(/^\d{1,2}[\s\-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,.\-]*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function extractVisibleFareFromCard(card) {
  const txt = (card && (card.innerText || card.textContent)) || '';
  const m = txt.match(/₹\s*([\d,]+)/);
  return m ? `₹${m[1]}` : '';
}

function scrapeVisibleTrainCards(targetDateStr) {
  const targetDate = parseTargetDate(targetDateStr);
  const cards = Array.from(document.querySelectorAll('app-train-avl-enq')).filter(isVisible);
  const trains = [];

  for (const card of cards) {
    const rawText = card.innerText || card.textContent || '';
    const headingEl = card.querySelector('.train-heading, strong') || card;
    const headingTxt = (headingEl.innerText || headingEl.textContent || rawText).replace(/\s+/g, ' ').trim();

    const numMatch =
      headingTxt.match(/([A-Za-z0-9\s\-./'&]{2,42}?)\s*\((\d{4,5})\)/) ||
      rawText.match(/([A-Za-z0-9\s\-./'&]{2,42}?)\s*\((\d{4,5})\)/);
    if (!numMatch) continue;

    const trainName = numMatch[1].trim().toUpperCase();
    const trainNumber = numMatch[2].trim();

    let depTime = '';
    let arrTime = '';
    let fromName = '';
    let toName = '';

    const pipeMatches = Array.from(rawText.matchAll(/\b([01]\d|2[0-3]):([0-5]\d)\s*\|\s*([^\n|]+)/g));
    if (pipeMatches.length >= 2) {
      depTime = `${pipeMatches[0][1]}:${pipeMatches[0][2]}`;
      fromName = pipeMatches[0][3].trim().toUpperCase();
      const last = pipeMatches[pipeMatches.length - 1];
      arrTime = `${last[1]}:${last[2]}`;
      toName = last[3].trim().toUpperCase();
    } else {
      const timeOnly = Array.from(rawText.matchAll(/\b([01]\d|2[0-3]):([0-5]\d)\b/g));
      if (timeOnly.length >= 2) {
        depTime = `${timeOnly[0][1]}:${timeOnly[0][2]}`;
        const lastT = timeOnly[timeOnly.length - 1];
        arrTime = `${lastT[1]}:${lastT[2]}`;
      }
    }

    const durMatch = rawText.match(/[-–—]+\s*(\d{1,2}:\d{2})\s*[-–—]+/) || rawText.match(/\b(\d{2}:\d{2})\b/);
    const duration = durMatch && durMatch[1] !== depTime && durMatch[1] !== arrTime ? durMatch[1] : '';

    const classes = extractClassesFromTrainCard(card);
    let currentStatus = '';
    if (targetDate) {
      const box = findMatchingDateBox(card, targetDate);
      if (box) currentStatus = cleanBoxAvailabilityText(getSpacedText(box) || getCleanText(box));
    }

    trains.push({
      trainNumber,
      trainName,
      depTime,
      arrTime,
      duration,
      fromName,
      toName,
      classes,
      currentStatus
    });
  }

  return trains;
}

function dismissHarmlessProbeDialogsSync() {
  const dialogs = Array.from(
    document.querySelectorAll('p-confirmdialog, p-dialog, .ui-dialog, .p-dialog, [role="dialog"], .modal.show')
  ).filter((el) => isVisible(el) && !el.closest('p-toast, .ui-toast, .p-toast'));

  for (const dialog of dialogs) {
    const txt = getCleanText(dialog);
    if (!txt) continue;
    if (txt.includes('sign in') || txt.includes('user name') || txt.includes('otp login')) continue;
    const okBtn = Array.from(dialog.querySelectorAll('button, a[role="button"], span.ui-button-text')).find((b) => {
      const btn = b.closest('button, a[role="button"]') || b;
      if (!isVisible(btn) || isActionControlDisabledOrBusy(btn)) return false;
      return /^(ok|close|got it|i agree|proceed|later)$/i.test(getCleanText(btn));
    });
    if (okBtn) {
      dispatchDirectDomOptionClick(okBtn.closest('button, a[role="button"]') || okBtn);
      continue;
    }
    const closeIcon = dialog.querySelector('.ui-dialog-titlebar-close, .p-dialog-header-close, button.close');
    if (closeIcon && isVisible(closeIcon)) dispatchDirectDomOptionClick(closeIcon);
  }
}

async function ensureIrctcTrainListReady(payload) {
  const { fromStation, toStation, travelDate, quota } = payload || {};
  dismissHarmlessProbeDialogsSync();

  if (window.location.hostname.includes('irctc.co.in')) {
    await fastWaitForMatch(
      () => {
        dismissHarmlessProbeDialogsSync();
        if (isLoadingOverlayVisible()) return null;
        if (getStationInput('#origin', 0)) return 'search';
        if (document.querySelectorAll('app-train-avl-enq').length > 0) return 'list';
        return null;
      },
      14000,
      40
    );
  }

  const url = window.location.href;
  dismissHarmlessProbeDialogsSync();

  if (url.includes('/train-search') || (!url.includes('/train-list') && Boolean(getStationInput('#origin', 0)))) {
    if (!fromStation || !toStation || !travelDate) {
      return { ok: false, skippedReason: 'MISSING_FIELDS', error: 'Fill From, To, and Date first so Vande Sisters can search IRCTC.' };
    }
    updateBadge('Scouting Trains on IRCTC...', '#1a73e8');
    const fromOk = await fillStationAutocomplete('#origin', 0, fromStation);
    const toOk = await fillStationAutocomplete('#destination', 1, toStation);
    const quotaOk = await selectQuota(quota || 'GENERAL');
    const dateOk = await fillTravelDate(travelDate);

    if (!fromOk || !toOk || !dateOk || !quotaOk) {
      const failed = [
        !fromOk ? `From (${fromStation})` : '',
        !toOk ? `To (${toStation})` : '',
        !dateOk ? `Date (${travelDate})` : '',
        !quotaOk ? `Quota (${quota || 'GENERAL'})` : ''
      ].filter(Boolean);
      return {
        ok: false,
        skippedReason: 'SEARCH_FILL_FAILED',
        error: `Could not fill ${failed.join(', ')} on IRCTC.`
      };
    }

    const searchBtn =
      Array.from(document.querySelectorAll('button.train_Search, button[type="submit"], button')).find(
        (el) =>
          isVisible(el) &&
          !isActionControlDisabledOrBusy(el) &&
          (getCleanText(el) === 'search trains' || getCleanText(el) === 'search' || getCleanText(el) === 'find trains')
      ) || null;
    if (searchBtn) {
      dispatchDirectDomOptionClick(searchBtn);
    } else {
      const searched =
        (await clickByText(document, 'button', 'Search Trains')) ||
        (await clickByText(document, 'button[type="submit"]', 'Search'));
      if (!searched) return { ok: false, skippedReason: 'SEARCH_BTN_MISSING', error: 'Could not click Search Trains on IRCTC.' };
    }

    const loaded = await fastWaitForMatch(
      () => {
        dismissHarmlessProbeDialogsSync();
        if (isLoadingOverlayVisible()) return null;
        if (document.querySelectorAll('app-train-avl-enq').length > 0) return 'cards';
        const bodyLow = normalize((document.body && (document.body.innerText || document.body.textContent)) || '');
        if (bodyLow.includes('no direct trains available')) return 'no_trains';
        return null;
      },
      15000,
      35
    );
    updateBadge('STOPPED', '#5f6368');
    if (loaded === 'no_trains') {
      return { ok: false, skippedReason: 'NO_TRAINS', error: `No direct trains on IRCTC for ${fromStation} -> ${toStation} on ${travelDate}.` };
    }
    if (!loaded) {
      return { ok: false, skippedReason: 'TIMEOUT', error: 'IRCTC train list did not finish loading in time.' };
    }
    return { ok: true };
  }

  if (url.includes('/train-list')) {
    if (fromStation && toStation && travelDate) {
      const targetDate = parseTargetDate(travelDate);
      const fromInp = getStationInput('#origin', 0);
      const toInp = getStationInput('#destination', 1);
      const dateInp = findDateInput();
      const quotaWrap = findQuotaDropdown();
      const modifyBtn = findModifySearchBtn();

      const fromChanged = Boolean(fromInp && !isStationAlreadySelected(fromInp, fromStation));
      const toChanged = Boolean(toInp && !isStationAlreadySelected(toInp, toStation));
      const dateChanged = Boolean(dateInp && targetDate && !isSameInputDate(dateInp.value, targetDate));
      const currQuota = quotaWrap
        ? normalize((quotaWrap.querySelector('.ui-dropdown-label, .p-dropdown-label') || quotaWrap).textContent)
        : '';
      const quotaChanged = Boolean(quotaWrap && quota && currQuota !== normalize(quota));

      if ((fromChanged || toChanged || dateChanged || quotaChanged) && modifyBtn) {
        updateBadge('Updating IRCTC Train List...', '#1a73e8');
        await dismissVisibleErrorToasts();
        if (fromChanged) await fillStationAutocomplete('#origin', 0, fromStation);
        if (toChanged) await fillStationAutocomplete('#destination', 1, toStation);
        if (quotaChanged) await selectQuota(quota);
        const dateInpAfter = findDateInput();
        if (dateChanged || (dateInpAfter && targetDate && !isSameInputDate(dateInpAfter.value, targetDate))) {
          await fillTravelDate(travelDate);
        }

        const freshBtn = findModifySearchBtn();
        if (freshBtn) {
          const prevCountSig = Array.from(document.querySelectorAll('app-train-avl-enq'))
            .map((c) => (c.textContent || '').slice(0, 40))
            .join('|');
          dispatchDirectDomOptionClick(freshBtn);
          await fastWaitForMatch(
            () =>
              isLoadingOverlayVisible() ||
              Array.from(document.querySelectorAll('app-train-avl-enq'))
                .map((c) => (c.textContent || '').slice(0, 40))
                .join('|') !== prevCountSig
                ? true
                : null,
            1800,
            25
          );
          await fastWaitForMatch(
            () => (!isLoadingOverlayVisible() && document.querySelectorAll('app-train-avl-enq').length > 0 ? true : null),
            12000,
            30
          );
        }
        updateBadge('STOPPED', '#5f6368');
      }
    }
    return { ok: true };
  }

  return { ok: false, skippedReason: 'WRONG_PAGE', error: 'Open the IRCTC Train Search or Train List page in this tab first.' };
}

async function handleScoutTrainsRequest(payload) {
  isBusy = true;
  suppressCdpForProbe = true;
  try {
    const ready = await ensureIrctcTrainListReady(payload);
    if (!ready.ok) return ready;

    const trains = scrapeVisibleTrainCards(payload && payload.travelDate);
    if (trains.length === 0) {
      return { ok: false, skippedReason: 'NO_TRAINS', error: 'No trains found on IRCTC for that route/date.' };
    }
    return { ok: true, trains };
  } finally {
    suppressCdpForProbe = false;
    isBusy = false;
  }
}

async function handleCheckSeatsRequest(payload) {
  isBusy = true;
  suppressCdpForProbe = true;
  try {
    const { trainNumber, travelDate, classesToProbe, quota } = payload || {};
    if (!trainNumber || !travelDate) {
      return { ok: false, error: 'Enter Train No. and Journey Date first (or click Find Trains).' };
    }

    const ready = await ensureIrctcTrainListReady(payload);
    if (!ready.ok) return ready;

    const targetDate = parseTargetDate(travelDate);
    if (!targetDate) return { ok: false, error: 'Invalid Journey Date.' };

    const card =
      findTargetTrainCard(trainNumber) ||
      (await fastWaitForMatch(() => findTargetTrainCard(trainNumber), 3500, 30));
    if (!card) {
      return {
        ok: false,
        skippedReason: 'TRAIN_NOT_ON_DATE',
        error: `Train ${trainNumber} does not run or was not listed on IRCTC for ${payload.fromStation || ''} -> ${payload.toStation || ''} on ${travelDate}.`
      };
    }

    scrollIntoViewIfNeeded(card, 32);
    await dismissVisibleErrorToasts();

    const cardClasses = extractClassesFromTrainCard(card);
    const requested =
      Array.isArray(classesToProbe) && classesToProbe.length > 0
        ? classesToProbe.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)
        : ['3A', '2A', '1A', '3E', 'SL', 'CC'];
    const probeList = requested.filter((c) => cardClasses.length === 0 || cardClasses.includes(c)).slice(0, 4);
    if (probeList.length === 0 && cardClasses.length > 0) {
      probeList.push(...cardClasses.slice(0, 4));
    }

    const results = [];
    for (const cls of probeList) {
      updateBadge(`Checking ${trainNumber} (${cls})...`, '#1a73e8');
      const beforeSnap = snapshotCardDateBoxes(card);
      const clicked = await clickClassTab(card, cls, true);
      if (!clicked) continue;

      const sawChangeOrLoader = await fastWaitForMatch(
        () => (isLoadingOverlayVisible() || snapshotCardDateBoxes(card) !== beforeSnap ? true : null),
        1200,
        20
      );

      if (!sawChangeOrLoader && beforeSnap) {
        const needle = `(${cls.toLowerCase()})`;
        const innerTab = Array.from(card.querySelectorAll('strong, span, div')).find(
          (el) => isVisible(el) && getSpacedText(el).includes(needle) && getSpacedText(el).length < 36
        );
        if (innerTab) {
          dispatchDirectDomOptionClick(innerTab);
          await fastWaitForMatch(
            () => (isLoadingOverlayVisible() || snapshotCardDateBoxes(card) !== beforeSnap ? true : null),
            1200,
            20
          );
        }
      }

      const outcome = await fastWaitForMatch(() => {
        if (isLoadingOverlayVisible()) return null;
        const arpErr = getOutsideArpError(card);
        if (arpErr) return { status: 'OUTSIDE ARP (60 DAYS)' };
        const box = findMatchingDateBox(card, targetDate);
        if (box) {
          const cleaned = cleanBoxAvailabilityText(getSpacedText(box) || getCleanText(box));
          return cleaned ? { status: cleaned } : null;
        }
        const inlineReason = getCardInlineUnavailableReason(card);
        if (inlineReason) return { status: inlineReason };
        return null;
      }, 5500, 25);

      results.push({
        travelClass: cls,
        status: (outcome && outcome.status) || 'CHECK ON IRCTC',
        fare: extractVisibleFareFromCard(card)
      });
    }

    updateBadge('STOPPED', '#5f6368');
    return {
      ok: true,
      trainNumber,
      quota: quota || 'GENERAL',
      availableClassesOnTrain: cardClasses,
      results
    };
  } finally {
    suppressCdpForProbe = false;
    isBusy = false;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || (msg.type !== 'VANDE_SCOUT_TRAINS' && msg.type !== 'VANDE_CHECK_SEATS')) {
    return false;
  }

  if (state.armed || state.warmupActive || isBusy) {
    sendResponse({
      ok: false,
      error: 'Agent is ARMED, warming up, or busy. Click Stop first before scouting trains or checking seats.'
    });
    return false;
  }

  const task =
    msg.type === 'VANDE_SCOUT_TRAINS'
      ? handleScoutTrainsRequest(msg)
      : handleCheckSeatsRequest(msg);

  task
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: String((err && err.message) || err || 'Scout failed') }));

  return true;
});

// === STAGE 7: POST-PAYMENT PNR & BOOKING CONFIRMATION NOTIFIER ===
(function initVandeBookingConfirmationWatcher() {
  const ATTEMPT_TTL_MS = 30 * 60 * 1000;
  let resultWatchTimer = null;
  let localHandledKey = '';

  function snapshotActiveVandeAttempt() {
    if (!state.plan) return;
    chrome.storage.local.set({
      vandeActiveAttempt: {
        planSnapshot: JSON.parse(JSON.stringify(state.plan)),
        startedAt: Date.now()
      }
    });
  }

  function isIrctcPreConfirmationUrl(u) {
    return (
      u.includes('/train-search') ||
      u.includes('/train-list') ||
      u.includes('/psgninput') ||
      u.includes('/reviewBooking') ||
      u.includes('/bkgPaymentOptions')
    );
  }

  function extractBookingOutcomeFromDom() {
    const raw = (document.body && document.body.innerText) || '';
    if (!raw || raw.length < 40) return null;

    const pnrMatch = raw.match(/\bpnr(?:\s*(?:no\.?|number))?[\s:\-]{0,15}(\d{10}|\d{3}[\s\-]\d{7})\b/i);
    const pnr = pnrMatch ? pnrMatch[1].replace(/\D/g, '') : '';

    const hasExplicitFail =
      /\b(transaction\s+failed|payment\s+failed|booking\s+failed|ticket\s+not\s+booked)\b/i.test(raw);
    const hasExplicitSuccess =
      /\b(booking\s+confirmed|ticket\s+booked\s+successfully|congratulations!?\s+you\s+have\s+successfully\s+booked|thank\s+you\s+for\s+booking|electronic\s+reservation\s+slip)\b/i.test(
        raw
      );

    if (!pnr && hasExplicitFail) {
      return { outcome: 'failed' };
    }
    if (!pnr && !hasExplicitSuccess) {
      return null;
    }

    const txnMatch = raw.match(/\btransaction\s*id[\s:\-]{0,10}([A-Z0-9]{8,24})\b/i);
    const fareMatch = raw.match(/total\s*(?:fare|amount)[^\n₹]{0,25}(₹\s*[\d,]+(?:\.\d{1,2})?)/i);
    const berthMatches = Array.from(
      raw.matchAll(/\b((?:CNF|RAC|WL|GNWL|RLWL|PQWL|TQWL)\s*\/[A-Z0-9\s\/\-]{1,22})/gi)
    )
      .map((m) => m[1].replace(/\s+/g, '').toUpperCase())
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .slice(0, 6);

    return {
      outcome: 'confirmed',
      pnr,
      transactionId: txnMatch ? txnMatch[1] : '',
      totalFare: fareMatch ? fareMatch[1].replace(/\s+/g, '') : '',
      bookingStatus: berthMatches.length > 0 ? berthMatches.join(', ') : 'Confirmed on IRCTC'
    };
  }

  function monitorPostPaymentResultPage() {
    if (!window.location.hostname.includes('irctc.co.in')) return;
    if (isIrctcPreConfirmationUrl(window.location.href)) return;

    chrome.storage.local.get(['vandeActiveAttempt', 'bookingPlan'], (data) => {
      const attempt = data && data.vandeActiveAttempt;
      if (!attempt || !attempt.startedAt || Date.now() - attempt.startedAt > ATTEMPT_TTL_MS) return;

      if (resultWatchTimer) clearInterval(resultWatchTimer);
      let checks = 0;

      resultWatchTimer = setInterval(() => {
        checks++;
        if (isIrctcPreConfirmationUrl(window.location.href) || checks > 35) {
          clearInterval(resultWatchTimer);
          resultWatchTimer = null;
          return;
        }
        if (isLoadingOverlayVisible()) return;

        const res = extractBookingOutcomeFromDom();
        if (!res) return;

        clearInterval(resultWatchTimer);
        resultWatchTimer = null;

        if (res.outcome === 'failed') {
          chrome.storage.local.remove('vandeActiveAttempt');
          return;
        }

        const plan = attempt.planSnapshot || data.bookingPlan || state.plan || {};
        const dedupeKey =
          res.pnr ||
          `${plan.trainNumber || ''}|${plan.travelDate || ''}|${plan.fromStation || ''}|${plan.toStation || ''}|${attempt.startedAt}`;

        if (localHandledKey === dedupeKey) return;
        localHandledKey = dedupeKey;

        const ticket = {
          dedupeKey,
          pnr: res.pnr,
          transactionId: res.transactionId,
          totalFare: res.totalFare,
          bookingStatus: res.bookingStatus,
          trainNumber: plan.trainNumber || '',
          fromStation: plan.fromStation || '',
          toStation: plan.toStation || '',
          travelDate: plan.travelDate || '',
          travelClass: getActiveTravelClass(plan) || plan.travelClass || '',
          quota: plan.quota || 'GENERAL',
          mode: plan.mode || 'NORMAL',
          paymentMethod: plan.paymentMethod || '',
          passengers: plan.passengers || []
        };

        chrome.storage.local.remove('vandeActiveAttempt');
        updateBadge(
          res.pnr ? `Ticket Booked! PNR ${res.pnr} · Alert Sent` : 'Ticket Booked! Alert Sent',
          '#137333'
        );

        try {
          chrome.runtime.sendMessage({ type: 'BOOKING_CONFIRMED', ticket });
        } catch (_) {}
      }, 450);
    });
  }

  setInterval(() => {
    const u = window.location.href;
    if (
      state.armed &&
      state.plan &&
      (state.paymentStarted || u.includes('/reviewBooking') || u.includes('/bkgPaymentOptions'))
    ) {
      snapshotActiveVandeAttempt();
    }
    if (!resultWatchTimer && window.location.hostname.includes('irctc.co.in') && !isIrctcPreConfirmationUrl(u)) {
      monitorPostPaymentResultPage();
    }
  }, 900);

  document.addEventListener(
    'click',
    (e) => {
      if (!window.location.href.includes('/bkgPaymentOptions') || !state.plan) return;
      const btn = e.target && e.target.closest && e.target.closest('button, a, [role="button"], input');
      if (btn && /pay\s*&\s*book/i.test(btn.textContent || btn.value || '')) {
        snapshotActiveVandeAttempt();
      }
    },
    true
  );

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.paymentStarted && changes.paymentStarted.newValue) {
      snapshotActiveVandeAttempt();
    }
  });
})();

// Passive Single-Flight Submit Guard: records manual user Continue / Enter submits so the agent never fires a duplicate click
(function initSingleFlightSubmitObserver() {
  const lockActiveStageSubmit = (fromManualOrFormSubmit = false) => {
    if (!state.armed) return;
    const now = Date.now();
    const u = window.location.href;
    if (fromManualOrFormSubmit) {
      stageSubmitSawActivity = true;
    }
    if (u.includes('/psgninput')) {
      lastContinueClickTime = now;
      inFlightHoldUntil = Math.max(inFlightHoldUntil, now + 14000);
    } else if (u.includes('/reviewBooking')) {
      lastReviewClickTime = now;
      inFlightHoldUntil = Math.max(inFlightHoldUntil, now + 14000);
    } else if (u.includes('/bkgPaymentOptions')) {
      lastPayBookClickTime = now;
      inFlightHoldUntil = Math.max(inFlightHoldUntil, now + 14000);
    }
  };

  document.addEventListener(
    'submit',
    () => {
      lockActiveStageSubmit(true);
    },
    true
  );

  document.addEventListener(
    'click',
    (e) => {
      if (!state.armed || isBusy) return;
      const btn = e.target && e.target.closest && e.target.closest('button, input[type="submit"]');
      if (!btn) return;
      const t = normalize(btn.value || getCleanText(btn));
      if (t === 'continue' || t === 'pay & book') {
        lockActiveStageSubmit(true);
      }
    },
    true
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!state.armed) return;
      if (isTrustedHumanManualEvent(e)) {
        abortSystem2OnHumanAction();
      }
    },
    true
  );

  document.addEventListener(
    'mousedown',
    (e) => {
      if (!state.armed) return;
      if (isTrustedHumanManualEvent(e)) {
        abortSystem2OnHumanAction();
      }
    },
    true
  );

  document.addEventListener(
    'keydown',
    (e) => {
      // Login Captcha Enter-to-Sign-In helper: if native Enter inside app-login captcha didn't submit within 45ms, click SIGN IN
      if (e.key === 'Enter' && e.isTrusted && isEngineActive() && !isLoggedIn()) {
        const loginCtrls = findIrctcLoginModalControls();
        if (
          loginCtrls &&
          loginCtrls.captchaInp &&
          e.target === loginCtrls.captchaInp &&
          (loginCtrls.captchaInp.value || '').trim().length >= 3
        ) {
          setTimeout(() => {
            if (isLoggedIn() || isLoadingOverlayVisible()) return;
            const liveCtrls = findIrctcLoginModalControls();
            if (
              liveCtrls &&
              liveCtrls.signInBtn &&
              liveCtrls.captchaInp &&
              (liveCtrls.captchaInp.value || '').trim().length >= 3
            ) {
              fastFillClick(liveCtrls.signInBtn);
            }
          }, 45);
        }
      }

      if (!state.armed) return;
      if ((e.key === 'Enter' || e.key === ' ') && isTrustedHumanManualEvent(e)) {
        abortSystem2OnHumanAction();
      }
      if (!isBusy && e.key === 'Enter' && window.location.href.includes('/reviewBooking')) {
        lockActiveStageSubmit(true);
      }
    },
    true
  );
})();

})();

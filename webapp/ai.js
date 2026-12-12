const toggleKeyBtn = document.getElementById('toggleKeyBtn');
const resetChatBtn = document.getElementById('resetChatBtn');
const activeModelBadge = document.getElementById('activeModelBadge');
const railQuotaBadge = document.getElementById('railQuotaBadge');
const apiKeyPanel = document.getElementById('apiKeyPanel');
const geminiKeyInput = document.getElementById('geminiKeyInput');
const railRadarKeyInput = document.getElementById('railRadarKeyInput');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const clearKeyBtn = document.getElementById('clearKeyBtn');

const aiChatLog = document.getElementById('aiChatLog');
const aiImageAttachBar = document.getElementById('aiImageAttachBar');
const aiImageName = document.getElementById('aiImageName');
const aiRemoveImgBtn = document.getElementById('aiRemoveImgBtn');
const aiImageInput = document.getElementById('aiImageInput');
const aiPhotoBtn = document.getElementById('aiPhotoBtn');
const aiMicBtn = document.getElementById('aiMicBtn');
const aiPromptInput = document.getElementById('aiPromptInput');
const aiSendBtn = document.getElementById('aiSendBtn');

const IS_LOCAL_DEV =
  window.location.protocol === 'file:' ||
  ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

const GEMINI_KEY_STORAGE = 'vande_gemini_api_key_v31';
const RAILRADAR_KEY_STORAGE = 'vande_railradar_api_key_v31';
const RAILRADAR_QUOTA_STORAGE = 'vande_railradar_quota_v31';
const FAMILY_PASSCODE_STORAGE = 'vande_family_passcode_v31';
const CHAT_SESSION_STORAGE = 'vande_chat_session_v31';
const ROUTE_CACHE_STORAGE = 'vande_railradar_route_cache_v5';
const ROUTE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const RAILRADAR_BASE = 'https://api.railradar.in/v1';

const FREE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite'
];

const VALID_MODES = new Set(['NORMAL', 'ARP']);
const VALID_QUOTAS = new Set(['GENERAL', 'TATKAL', 'PREMIUM TATKAL', 'LADIES', 'LOWER BERTH/SR.CITIZEN']);
const VALID_CLASSES = new Set(['SL', '3E', '3A', '2A', '1A', 'CC', 'EC', '2S']);
const VALID_PAYMENTS = new Set(['QR_SCAN', 'CREDIT_CARD', 'NETBANKING', 'E_WALLET']);
const VALID_FOOD = new Set(['WANT_FOOD', 'NO_FOOD']);
const VALID_BANKS = new Set([
  'City Union Bank',
  'Punjab National Bank',
  'IDFC First Bank',
  'Canara Bank',
  'Indian Bank',
  'Kotak Mahindra Bank',
  'Karur Vysya Bank',
  'State Bank of India'
]);

const DEFAULT_PROMPT_PLACEHOLDER =
  'e.g., from dhaulpur to mumbai for 26 jan 3ac nirmit bansal (↑/↓ history)';

const WELCOME_MSG =
  'Namaste! Type or speak your trip (e.g., "from dhaulpur to mumbai for 26 jan 3ac nirmit bansal") to see direct trains, Day-2/Day-3 shift alerts, 1-stop connecting options, and Cloud Watchdog alerts.';

(function injectCardStyles() {
  if (document.getElementById('vandeCardStyles')) return;
  const style = document.createElement('style');
  style.id = 'vandeCardStyles';
  style.textContent = `
    .train-card {
      flex-direction: column !important;
      align-items: stretch !important;
      gap: 7px !important;
    }
    .train-card-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .train-card-actions {
      display: flex;
      gap: 5px;
      flex-shrink: 0;
    }
    .train-title-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .train-special-tag {
      font-size: 9.5px;
      font-weight: 800;
      padding: 2px 6px;
      border-radius: 999px;
      background: #fffbeb;
      color: #b45309;
      border: 1px solid #fde68a;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .stop-chips-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin-top: 4px;
    }
    .stop-chips-label {
      font-size: 10.5px;
      font-weight: 700;
      color: #5f6368;
    }
    .stop-chip {
      height: 20px;
      padding: 0 6px;
      font-size: 10.5px;
      font-weight: 700;
      border-radius: 4px;
      background: #fff;
      color: #174ea6;
      border: 1px solid #c6dafc;
    }
    .stop-chip.active {
      background: #174ea6;
      color: #fff;
      border-color: #174ea6;
    }
  `;
  document.head.appendChild(style);
})();

(function injectPasscodeGateStyles() {
  if (document.getElementById('vandeGateStyles')) return;
  const style = document.createElement('style');
  style.id = 'vandeGateStyles';
  style.textContent = `
    .vande-gate-overlay {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(4, 10, 24, 0.84);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
    }
    .vande-gate-overlay.hidden { display: none !important; }
    .vande-gate-card {
      position: relative;
      width: 100%;
      max-width: 410px;
      padding: 28px 26px 24px;
      border-radius: 22px;
      background: linear-gradient(165deg, rgba(11, 24, 50, 0.94) 0%, rgba(6, 14, 30, 0.98) 100%);
      border: 1px solid rgba(147, 197, 253, 0.28);
      box-shadow: 0 30px 70px -16px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.16);
      color: #f8fafc;
      text-align: center;
      overflow: hidden;
    }
    .vande-gate-card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3.5px;
      background: linear-gradient(90deg, #f97316, #fbbf24, #3b82f6, #10b981);
    }
    .vande-gate-badge {
      width: 52px;
      height: 52px;
      margin: 0 auto 14px;
      border-radius: 15px;
      background: linear-gradient(135deg, #f97316 0%, #ea580c 42%, #2563eb 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-size: 22px;
      box-shadow: 0 8px 22px rgba(249, 115, 22, 0.4);
    }
    .vande-gate-card h2 {
      margin: 0 0 6px;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #ffffff;
    }
    .vande-gate-card p {
      margin: 0 0 18px;
      font-size: 13px;
      color: #cbd5e1;
      line-height: 1.5;
    }
    .vande-gate-input {
      width: 100%;
      height: 44px;
      padding: 0 14px;
      border-radius: 11px;
      border: 1.5px solid rgba(148, 163, 184, 0.34);
      background: rgba(4, 11, 26, 0.85);
      color: #ffffff;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-align: center;
      margin-bottom: 12px;
    }
    .vande-gate-input:focus {
      outline: none;
      border-color: #fb923c;
      box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.24);
    }
    .vande-gate-btn {
      width: 100%;
      height: 44px;
      border-radius: 11px;
      border: 1px solid rgba(253, 186, 116, 0.4);
      background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
      color: #ffffff;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 6px 20px rgba(234, 88, 12, 0.4);
    }
    .vande-gate-btn:hover:not(:disabled) {
      background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%);
    }
    .vande-gate-err {
      margin-top: 11px;
      min-height: 18px;
      font-size: 12px;
      font-weight: 700;
      color: #fca5a5;
    }
  `;
  document.head.appendChild(style);
})();

let chatHistory = [];
let sessionMessages = [];
let promptHistory = [];
let promptNavIndex = -1;
let lastUserBubbleEl = null;
let pendingImage = null;
let speechRec = null;
let mediaRecorder = null;
let mediaStream = null;
let audioChunks = [];
let recordAutoStopTimer = null;
let micListening = false;
let lastFromCodes = [];
let lastToCodes = [];

let gateOverlayEl = null;
let gateInputEl = null;
let gateBtnEl = null;
let gateErrEl = null;

function getGeminiKey() {
  return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
}

function getRailRadarKey() {
  return (localStorage.getItem(RAILRADAR_KEY_STORAGE) || '').trim();
}

function getFamilyPasscode() {
  return (localStorage.getItem(FAMILY_PASSCODE_STORAGE) || '').trim();
}

function clearFamilyPasscode() {
  localStorage.removeItem(FAMILY_PASSCODE_STORAGE);
}

// --- Dark-Glass Family Passcode Gate (Active on Vercel / Hosted Deployments) ---
function ensurePasscodeGateDom() {
  if (gateOverlayEl) return;

  gateOverlayEl = document.createElement('div');
  gateOverlayEl.id = 'vandePasscodeGate';
  gateOverlayEl.className = 'vande-gate-overlay hidden';
  gateOverlayEl.innerHTML = `
    <div class="vande-gate-card" role="dialog" aria-modal="true" aria-labelledby="vandeGateTitle">
      <div class="vande-gate-badge" aria-hidden="true">🔒</div>
      <h2 id="vandeGateTitle">Vande Sister 3.1</h2>
      <p>Private Family Rail Portal. Enter your family passcode to unlock the AI concierge.</p>
      <input
        id="vandeGateInput"
        class="vande-gate-input"
        type="password"
        placeholder="ENTER PASSCODE"
        autocomplete="current-password"
      />
      <button id="vandeGateUnlockBtn" class="vande-gate-btn" type="button">Unlock Portal</button>
      <div id="vandeGateError" class="vande-gate-err"></div>
    </div>
  `;
  document.body.appendChild(gateOverlayEl);

  gateInputEl = document.getElementById('vandeGateInput');
  gateBtnEl = document.getElementById('vandeGateUnlockBtn');
  gateErrEl = document.getElementById('vandeGateError');

  const submitPasscode = async () => {
    const code = (gateInputEl.value || '').trim();
    if (!code) {
      gateErrEl.textContent = 'Please enter your family passcode.';
      gateInputEl.focus();
      return;
    }

    gateBtnEl.disabled = true;
    gateBtnEl.textContent = 'Verifying...';
    gateErrEl.textContent = '';

    try {
      const resp = await fetch('/api/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-family-passcode': code
        },
        body: JSON.stringify({ passcode: code })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        gateErrEl.textContent = data.error || 'Incorrect family passcode.';
        gateInputEl.select();
        return;
      }

      localStorage.setItem(FAMILY_PASSCODE_STORAGE, code);
      gateInputEl.value = '';
      gateOverlayEl.classList.add('hidden');
      renderRailRadarQuotaBadge();
      if (window.VandeWatchdogUI) window.VandeWatchdogUI.refreshCloudTrips(false);
      showToast('Family portal unlocked!');
    } catch (err) {
      gateErrEl.textContent = `Connection failed: ${err.message}`;
    } finally {
      gateBtnEl.disabled = false;
      gateBtnEl.textContent = 'Unlock Portal';
    }
  };

  gateBtnEl.addEventListener('click', submitPasscode);
  gateInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitPasscode();
    }
  });
}

function showPasscodeGate(errorMessage = '') {
  if (IS_LOCAL_DEV) return;
  ensurePasscodeGateDom();
  gateErrEl.textContent = errorMessage;
  gateOverlayEl.classList.remove('hidden');
  setTimeout(() => gateInputEl && gateInputEl.focus(), 50);
}

async function initHostedAuth() {
  if (IS_LOCAL_DEV) return;

  if (apiKeyPanel) apiKeyPanel.classList.add('hidden');
  if (toggleKeyBtn) {
    toggleKeyBtn.textContent = '🔒 Lock';
    toggleKeyBtn.title = 'Lock portal & clear saved passcode on this device';
  }

  ensurePasscodeGateDom();
  const savedCode = getFamilyPasscode();

  if (!savedCode) {
    showPasscodeGate('');
    return;
  }

  gateOverlayEl.classList.remove('hidden');
  gateBtnEl.disabled = true;
  gateBtnEl.textContent = 'Checking saved access...';

  try {
    const resp = await fetch('/api/auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-family-passcode': savedCode
      },
      body: JSON.stringify({ passcode: savedCode })
    });
    if (resp.ok) {
      gateOverlayEl.classList.add('hidden');
      renderRailRadarQuotaBadge();
      if (window.VandeWatchdogUI) window.VandeWatchdogUI.refreshCloudTrips(false);
    } else {
      clearFamilyPasscode();
      showPasscodeGate('Passcode expired or changed. Please re-enter.');
    }
  } catch (_) {
    showPasscodeGate('Could not verify access right now. Try unlocking again.');
  } finally {
    gateBtnEl.disabled = false;
    gateBtnEl.textContent = 'Unlock Portal';
  }
}

// --- Session Persistence ---
function saveChatSession() {
  try {
    const payload = {
      messages: sessionMessages.slice(-60),
      chatHistory: chatHistory.slice(-24),
      promptHistory: promptHistory.slice(-40),
      lastFromCodes,
      lastToCodes
    };
    sessionStorage.setItem(CHAT_SESSION_STORAGE, JSON.stringify(payload));
  } catch (_) {}
}

function restoreChatSession() {
  try {
    const raw = sessionStorage.getItem(CHAT_SESSION_STORAGE);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.messages) || saved.messages.length === 0) return false;

    chatHistory = Array.isArray(saved.chatHistory) ? saved.chatHistory : [];
    promptHistory = Array.isArray(saved.promptHistory) ? saved.promptHistory : [];
    promptNavIndex = promptHistory.length;
    lastFromCodes = Array.isArray(saved.lastFromCodes) ? saved.lastFromCodes : [];
    lastToCodes = Array.isArray(saved.lastToCodes) ? saved.lastToCodes : [];
    sessionMessages = [];
    aiChatLog.replaceChildren();

    for (const msg of saved.messages) {
      addChatBubble(msg.role || 'bot', msg.text || '', msg.trainPayload || null, {
        persist: false,
        scroll: false
      });
      sessionMessages.push({
        role: msg.role || 'bot',
        text: msg.text || '',
        trainPayload: msg.trainPayload || null
      });
    }

    if (lastUserBubbleEl) {
      scrollBubbleToTop(lastUserBubbleEl);
    } else {
      aiChatLog.scrollTop = aiChatLog.scrollHeight;
    }
    return true;
  } catch (_) {
    return false;
  }
}

function scrollBubbleToTop(el) {
  if (!el || !aiChatLog) return;
  const targetTop =
    el.getBoundingClientRect().top - aiChatLog.getBoundingClientRect().top + aiChatLog.scrollTop - 8;
  aiChatLog.scrollTop = Math.max(0, targetTop);
}

function renderRailRadarQuotaBadge(remainingOverride = null) {
  if (!railQuotaBadge) return;
  if (IS_LOCAL_DEV && !getRailRadarKey()) {
    railQuotaBadge.classList.add('hidden');
    return;
  }

  if (remainingOverride !== null && remainingOverride !== undefined && String(remainingOverride).trim() !== '') {
    const val = String(remainingOverride).trim();
    localStorage.setItem(RAILRADAR_QUOTA_STORAGE, val);
    railQuotaBadge.textContent = `RailRadar: ${val} left`;
    railQuotaBadge.classList.remove('hidden');
    return;
  }

  const saved = (localStorage.getItem(RAILRADAR_QUOTA_STORAGE) || '').trim();
  railQuotaBadge.textContent = saved ? `RailRadar: ${saved} left` : 'RailRadar: Ready';
  railQuotaBadge.classList.remove('hidden');
}

function sanitizeCodeList(arr, fallbackSingle = '') {
  const raw = Array.isArray(arr) ? arr : [];
  const cleaned = [];
  const seen = new Set();
  for (const item of raw) {
    const code = String(item || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (code && code.length <= 10 && !seen.has(code)) {
      seen.add(code);
      cleaned.push(code);
    }
  }
  if (cleaned.length === 0 && fallbackSingle) {
    const single = String(fallbackSingle)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (single) cleaned.push(single);
  }
  return cleaned;
}

function getIstDatesContext() {
  const fmt = (offsetDays) => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now);
    const y = parseInt(parts.find((p) => p.type === 'year').value, 10);
    const m = parseInt(parts.find((p) => p.type === 'month').value, 10);
    const d = parseInt(parts.find((p) => p.type === 'day').value, 10);

    const target = new Date(Date.UTC(y, m - 1, d + offsetDays));
    const dd = String(target.getUTCDate()).padStart(2, '0');
    const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = target.getUTCFullYear();
    const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
      target.getUTCDay()
    ];
    return `${dd}/${mm}/${yyyy} (${weekday})`;
  };

  return {
    todayIst: fmt(0),
    tomorrowIst: fmt(1),
    arp60DayIst: fmt(60)
  };
}

function buildFreeSeatAvailabilityUrl(trainNumber, fromCode, toCode, travelDateStr) {
  const iso = anyDateToIso(travelDateStr || '');
  const src = String(fromCode || '').trim().toUpperCase();
  const dst = String(toCode || '').trim().toUpperCase();
  const trNo = String(trainNumber || '').trim();

  if (src && dst && iso) {
    const [yyyy, mm, dd] = iso.split('-');
    return `https://www.confirmtkt.com/rbooking/trains/from/${encodeURIComponent(src)}/to/${encodeURIComponent(dst)}/${dd}-${mm}-${yyyy}`;
  }
  return `https://www.confirmtkt.com/train-seat-availability/${encodeURIComponent(trNo)}`;
}

// --- Time, Day-Shift & Schedule Normalization Helpers ---
function minutesToHHMM(mins) {
  if (typeof mins !== 'number' || Number.isNaN(mins) || mins < 0) return '';
  const wrapped = Math.floor(mins) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function hhmmToMinutes(str) {
  const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return 9999;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh > 23 || mm > 59) return 9999;
  return hh * 60 + mm;
}

function parseDurationMinutes(minsOrStr) {
  if (typeof minsOrStr === 'number' && minsOrStr > 0) return Math.round(minsOrStr);
  if (typeof minsOrStr === 'string' && minsOrStr.trim()) {
    const hm = minsOrStr.match(/(\d+)\s*h\s*(\d+)?\s*m?/i);
    if (hm) return parseInt(hm[1], 10) * 60 + (hm[2] ? parseInt(hm[2], 10) : 0);
    const colon = minsOrStr.match(/^(\d{1,2}):(\d{2})/);
    if (colon) return parseInt(colon[1], 10) * 60 + parseInt(colon[2], 10);
    const num = parseInt(minsOrStr, 10);
    if (!Number.isNaN(num) && num > 0) return num;
  }
  return 0;
}

function formatDuration(minsOrStr) {
  const mins = parseDurationMinutes(minsOrStr);
  if (mins > 0) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  return typeof minsOrStr === 'string' ? minsOrStr.trim() : '';
}

function extractTimeValue(val) {
  if (typeof val === 'number' && val >= 0) {
    return { hhmm: minutesToHHMM(val), mins: Math.floor(val) % 1440 };
  }
  if (typeof val === 'string' && val.trim()) {
    const s = val.trim();
    const isoTime = s.match(/T(\d{2}:\d{2})/);
    const hhmm = isoTime ? isoTime[1] : s.slice(0, 5);
    const mins = hhmmToMinutes(hhmm);
    if (mins < 9999) return { hhmm, mins };
  }
  return { hhmm: '', mins: 9999 };
}

function extractBoardingDayNumber(fromSched, rawItem) {
  const keys = ['day', 'dayNumber', 'dayCount', 'departureDay', 'fromDay', 'boardingDay'];
  for (const obj of [fromSched, rawItem]) {
    if (!obj || typeof obj !== 'object') continue;
    for (const k of keys) {
      const n = Number(obj[k]);
      if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
    }
  }
  return 1;
}

function extractTrainArrayFromPayload(payload) {
  const inner = payload && payload.data !== undefined ? payload.data : payload;
  if (Array.isArray(inner)) return inner;
  if (!inner || typeof inner !== 'object') return [];

  const knownArrays = [
    inner.trains,
    inner.directTrains,
    inner.trainsBetween,
    inner.results,
    inner.items,
    inner.list
  ];
  const matched = knownArrays.find((arr) => Array.isArray(arr));
  if (matched) return matched;

  const fallbackArr = Object.values(inner).find(
    (v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object'
  );
  return fallbackArr || [];
}

function normalizeRailRadarTrain(rawItem, fallbackFrom, fallbackTo) {
  if (!rawItem || typeof rawItem !== 'object') return null;

  const nestedTrain = rawItem.train && typeof rawItem.train === 'object' ? rawItem.train : {};
  const item = { ...rawItem, ...nestedTrain };

  const trainNumber = String(
    item.trainNumber ||
      item.train_number ||
      item.number ||
      item.trainNo ||
      item.train_no ||
      rawItem.trainNumber ||
      rawItem.number ||
      ''
  ).trim();
  if (!trainNumber) return null;

  const trainName = String(
    item.trainName || item.train_name || item.name || rawItem.trainName || rawItem.name || 'Express'
  )
    .trim()
    .toUpperCase();

  const fromSched =
    rawItem.fromStationSchedule ||
    rawItem.from_station_schedule ||
    (typeof rawItem.fromStation === 'object' ? rawItem.fromStation : null) ||
    (typeof rawItem.from === 'object' ? rawItem.from : null) ||
    (typeof rawItem.source === 'object' ? rawItem.source : null) ||
    (typeof rawItem.boarding === 'object' ? rawItem.boarding : null) ||
    {};

  const toSched =
    rawItem.toStationSchedule ||
    rawItem.to_station_schedule ||
    (typeof rawItem.toStation === 'object' ? rawItem.toStation : null) ||
    (typeof rawItem.to === 'object' ? rawItem.to : null) ||
    (typeof rawItem.destination === 'object' ? rawItem.destination : null) ||
    (typeof rawItem.alighting === 'object' ? rawItem.alighting : null) ||
    {};

  const fromCode = String(
    fromSched.stationCode ||
      fromSched.station_code ||
      fromSched.code ||
      rawItem.fromStationCode ||
      rawItem.from_station_code ||
      rawItem.boardingStationCode ||
      rawItem.sourceCode ||
      (typeof rawItem.fromStation === 'string' ? rawItem.fromStation : '') ||
      (typeof rawItem.from === 'string' ? rawItem.from : '') ||
      fallbackFrom
  )
    .trim()
    .toUpperCase();

  const toCode = String(
    toSched.stationCode ||
      toSched.station_code ||
      toSched.code ||
      rawItem.toStationCode ||
      rawItem.to_station_code ||
      rawItem.alightingStationCode ||
      rawItem.destinationCode ||
      (typeof rawItem.toStation === 'string' ? rawItem.toStation : '') ||
      (typeof rawItem.to === 'string' ? rawItem.to : '') ||
      fallbackTo
  )
    .trim()
    .toUpperCase();

  const depCandidates = [
    fromSched.departureMinutes,
    fromSched.departure_minutes,
    fromSched.departureTime,
    fromSched.departure_time,
    fromSched.scheduledDeparture,
    fromSched.departure,
    fromSched.depTime,
    fromSched.std,
    rawItem.departureMinutes,
    rawItem.departure_minutes,
    rawItem.departureTime,
    rawItem.departure_time,
    rawItem.fromDepartureTime,
    rawItem.departure,
    rawItem.depTime,
    rawItem.std
  ];
  let dep = { hhmm: '', mins: 9999 };
  for (const c of depCandidates) {
    const parsed = extractTimeValue(c);
    if (parsed.mins < 9999) {
      dep = parsed;
      break;
    }
  }

  const arrCandidates = [
    toSched.arrivalMinutes,
    toSched.arrival_minutes,
    toSched.arrivalTime,
    toSched.arrival_time,
    toSched.scheduledArrival,
    toSched.arrival,
    toSched.arrTime,
    toSched.sta,
    rawItem.arrivalMinutes,
    rawItem.arrival_minutes,
    rawItem.arrivalTime,
    rawItem.arrival_time,
    rawItem.toArrivalTime,
    rawItem.arrival,
    rawItem.arrTime,
    rawItem.sta
  ];
  let arr = { hhmm: '', mins: 9999 };
  for (const c of arrCandidates) {
    const parsed = extractTimeValue(c);
    if (parsed.mins < 9999) {
      arr = parsed;
      break;
    }
  }

  const rawDuration =
    rawItem.travelTimeMinutes ||
    rawItem.durationMinutes ||
    rawItem.travel_time_minutes ||
    rawItem.duration ||
    rawItem.travelTime ||
    item.durationMinutes ||
    '';

  const durationMins = parseDurationMinutes(rawDuration);
  const duration = formatDuration(rawDuration);
  const boardingDayNumber = extractBoardingDayNumber(fromSched, rawItem);

  const rawCategory = String(
    item.category || item.trainCategory || item.type || item.trainType || rawItem.category || ''
  ).trim();

  const isSpecial =
    /^0/.test(trainNumber) ||
    /\b(special|spl|festival|suvidha|clone|holiday)\b/i.test(`${rawCategory} ${trainName}`);

  let classes = [];
  const rawClasses =
    rawItem.classes ||
    rawItem.availableClasses ||
    rawItem.coachClasses ||
    item.classes ||
    item.availableClasses;
  if (Array.isArray(rawClasses)) {
    classes = rawClasses
      .map((c) => (typeof c === 'string' ? c : c && (c.code || c.classCode || c.name)))
      .filter(Boolean)
      .map((c) => String(c).trim().toUpperCase())
      .filter((c) => VALID_CLASSES.has(c));
  }

  return {
    trainNumber,
    trainName,
    fromStation: fromCode || fallbackFrom,
    toStation: toCode || fallbackTo,
    depTime: dep.hhmm || '--:--',
    depMins: dep.mins,
    arrTime: arr.hhmm || '--:--',
    duration,
    durationMins,
    boardingDayNumber,
    category: rawCategory,
    isSpecial,
    classes
  };
}

function mergeTrainsAcrossCityStops(rawTrains) {
  const byTrain = new Map();

  for (const tr of rawTrains) {
    const key = tr.trainNumber;
    const variant = {
      fromStation: tr.fromStation,
      toStation: tr.toStation,
      depTime: tr.depTime,
      depMins: tr.depMins,
      arrTime: tr.arrTime,
      duration: tr.duration,
      durationMins: tr.durationMins,
      boardingDayNumber: tr.boardingDayNumber || 1
    };

    if (!byTrain.has(key)) {
      byTrain.set(key, {
        trainNumber: tr.trainNumber,
        trainName: tr.trainName,
        category: tr.category,
        isSpecial: tr.isSpecial,
        classes: [...(tr.classes || [])],
        variants: [variant]
      });
    } else {
      const existing = byTrain.get(key);
      for (const c of tr.classes || []) {
        if (!existing.classes.includes(c)) existing.classes.push(c);
      }
      const dup = existing.variants.some(
        (v) => v.fromStation === variant.fromStation && v.toStation === variant.toStation
      );
      if (!dup) existing.variants.push(variant);
    }
  }

  const merged = [];
  for (const entry of byTrain.values()) {
    entry.variants.sort((a, b) => {
      if (b.durationMins !== a.durationMins) return b.durationMins - a.durationMins;
      if (a.depMins !== b.depMins) return a.depMins - b.depMins;
      return a.toStation.localeCompare(b.toStation);
    });
    const primary = entry.variants[0];
    merged.push({
      ...entry,
      fromStation: primary.fromStation,
      toStation: primary.toStation,
      depTime: primary.depTime,
      depMins: primary.depMins,
      arrTime: primary.arrTime,
      duration: primary.duration,
      boardingDayNumber: primary.boardingDayNumber || 1
    });
  }

  merged.sort((a, b) => {
    if (a.depMins !== b.depMins) return a.depMins - b.depMins;
    return a.trainNumber.localeCompare(b.trainNumber);
  });

  return merged;
}

// --- Silent Local Browser Cache ---
function readCache(storageKey, cacheKey, ttlMs) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const entry = map && map[cacheKey];
    if (!entry || Date.now() - entry.savedAt > ttlMs) return null;
    return entry.value;
  } catch (_) {
    return null;
  }
}

function writeCache(storageKey, cacheKey, value, maxEntries = 40) {
  try {
    const raw = localStorage.getItem(storageKey);
    const map = raw ? JSON.parse(raw) : {};
    map[cacheKey] = { savedAt: Date.now(), value };
    const keys = Object.keys(map);
    if (keys.length > maxEntries) {
      keys.sort((a, b) => (map[a].savedAt || 0) - (map[b].savedAt || 0));
      for (const oldKey of keys.slice(0, keys.length - maxEntries)) delete map[oldKey];
    }
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch (_) {}
}

async function queryBetweenPair(src, dst, isoDate, byCity, apiKey) {
  let resp;

  if (IS_LOCAL_DEV) {
    const params = new URLSearchParams();
    if (isoDate) params.set('date', isoDate);
    if (byCity) params.set('byCity', 'true');
    const url = `${RAILRADAR_BASE}/trains/between/${encodeURIComponent(src)}/${encodeURIComponent(dst)}?${params.toString()}`;
    resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json'
      }
    });
  } else {
    const params = new URLSearchParams({ src, dst });
    if (isoDate) params.set('date', isoDate);
    if (byCity) params.set('byCity', 'true');
    resp = await fetch(`/api/railradar?${params.toString()}`, {
      method: 'GET',
      headers: {
        'x-family-passcode': getFamilyPasscode(),
        Accept: 'application/json'
      }
    });
  }

  const remMonth = resp.headers.get('X-RateLimit-Remaining-Month');
  if (remMonth !== null) {
    renderRailRadarQuotaBadge(remMonth);
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (!IS_LOCAL_DEV && resp.status === 401) {
      clearFamilyPasscode();
      showPasscodeGate('Session locked. Please enter your family passcode.');
    }
    const errMsg =
      (data && data.error && (data.error.message || data.error.code)) ||
      data.message ||
      `RailRadar HTTP ${resp.status}`;
    const err = new Error(errMsg);
    err.status = resp.status;
    throw err;
  }

  const rawList = extractTrainArrayFromPayload(data);
  return rawList.map((item) => normalizeRailRadarTrain(item, src, dst)).filter(Boolean);
}

async function fetchSortedTrains(fromCodesInput, toCodesInput, isoDate) {
  const apiKey = IS_LOCAL_DEV ? getRailRadarKey() : '';
  if (IS_LOCAL_DEV && !apiKey) {
    return {
      ok: false,
      missingKey: true,
      error: 'Add your free RailRadar API key in 🔑 API Keys to fetch live train lists.'
    };
  }
  if (!IS_LOCAL_DEV && !getFamilyPasscode()) {
    showPasscodeGate('Enter your family passcode to search live trains.');
    return { ok: false, error: 'Family passcode required.' };
  }

  const fromCodes = sanitizeCodeList(fromCodesInput);
  const toCodes = sanitizeCodeList(toCodesInput);
  if (fromCodes.length === 0 || toCodes.length === 0) {
    return { ok: false, error: 'Missing origin or destination station codes.' };
  }

  const cacheKey = `${[...fromCodes].sort().join(',')}|${[...toCodes].sort().join(',')}|${isoDate || 'ANY'}`;
  let mergedTrains = readCache(ROUTE_CACHE_STORAGE, cacheKey, ROUTE_CACHE_TTL_MS);

  if (!mergedTrains) {
    const collected = [];
    const allPairs = [];
    for (const s of fromCodes) {
      for (const d of toCodes) {
        if (s !== d) allPairs.push([s, d]);
      }
    }

    const directPairs = allPairs.slice(0, 12);
    if (allPairs.length > 12) {
      try {
        const sweep = await queryBetweenPair(fromCodes[0], toCodes[0], isoDate, true, apiKey);
        collected.push(...sweep);
      } catch (err) {
        if (err.status === 401 || err.status === 403 || err.status === 429) throw err;
      }
    }

    for (let i = 0; i < directPairs.length; i += 3) {
      const batch = directPairs.slice(i, i + 3);
      aiSendBtn.textContent = `Checking stations (${Math.min(i + batch.length, directPairs.length)}/${directPairs.length})...`;

      const settled = await Promise.allSettled(
        batch.map(([s, d]) => queryBetweenPair(s, d, isoDate, false, apiKey))
      );

      for (const res of settled) {
        if (res.status === 'fulfilled') {
          collected.push(...res.value);
        } else if (res.reason && [401, 403, 429].includes(res.reason.status)) {
          throw res.reason;
        }
      }
    }

    mergedTrains = mergeTrainsAcrossCityStops(collected);

    if (mergedTrains.length > 0) {
      writeCache(ROUTE_CACHE_STORAGE, cacheKey, mergedTrains);
    }
  }

  return {
    ok: true,
    trains: mergedTrains,
    checkedFromCodes: fromCodes,
    checkedToCodes: toCodes
  };
}

// --- 1-Stop Connecting Journey Fetcher (/api/connect) ---
async function fetchConnectingJourneys(src, dst, isoDate, hubs = []) {
  if (IS_LOCAL_DEV) {
    return {
      ok: false,
      error: '1-Stop Connecting Journey search runs via your hosted Vercel website (/api/connect).'
    };
  }
  if (!getFamilyPasscode()) {
    showPasscodeGate('Enter your family passcode to search connecting trains.');
    return { ok: false, error: 'Family passcode required.' };
  }
  if (!src || !dst || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate || '')) {
    return { ok: false, error: 'Origin, destination, and journey date are required for connecting trains.' };
  }

  const params = new URLSearchParams({ src, dst, date: isoDate });
  if (Array.isArray(hubs) && hubs.length > 0) {
    params.set('hubs', hubs.slice(0, 3).join(','));
  }

  const resp = await fetch(`/api/connect?${params.toString()}`, {
    method: 'GET',
    headers: {
      'x-family-passcode': getFamilyPasscode(),
      Accept: 'application/json'
    }
  });

  const remMonth = resp.headers.get('X-RateLimit-Remaining-Month');
  if (remMonth !== null) renderRailRadarQuotaBadge(remMonth);

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401) {
      clearFamilyPasscode();
      showPasscodeGate('Session locked. Please enter your family passcode.');
    }
    return {
      ok: false,
      error: (data && data.error && data.error.message) || `Connect HTTP ${resp.status}`
    };
  }

  return {
    ok: true,
    connections: Array.isArray(data.connections) ? data.connections : [],
    hubsChecked: Array.isArray(data.hubsChecked) ? data.hubsChecked : []
  };
}

function loadLegIntoForm(leg, preferredClass) {
  const current = readFormAsPlan();
  let nextClass =
    (preferredClass && VALID_CLASSES.has(preferredClass) && preferredClass) || current.travelClass;
  if (leg.classes && leg.classes.length > 0 && !leg.classes.includes(nextClass)) {
    const prefOrder = ['3A', '3E', '2A', 'CC', 'SL', '1A', 'EC', '2S'];
    nextClass = prefOrder.find((c) => leg.classes.includes(c)) || leg.classes[0];
  }

  const nextPlan = {
    ...current,
    trainNumber: leg.trainNumber,
    fromStation: leg.fromStation,
    toStation: leg.toStation,
    travelDate: leg.boardingDate ? isoToDdMmYyyy(leg.boardingDate) : current.travelDate,
    travelClass: nextClass
  };
  fillFormFromPlan(nextPlan);
  queueDraftSave();

  if (window.VandeWatchdogUI) {
    window.VandeWatchdogUI.setSelectedTrainMeta({
      trainNumber: leg.trainNumber,
      trainName: leg.trainName,
      depTime: leg.depTime,
      boardingDayNumber: leg.boardingDayNumber || 1
    });
  }
}

// --- Chat Rendering: Direct Trains, Dual-Date Badges, Watch Buttons & 1-Stop Connecting Cards ---
function addChatBubble(role, text, trainPayload = null, options = {}) {
  const { persist = true, scroll = true } = options;

  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;

  const textNode = document.createElement('div');
  textNode.textContent = text;
  div.appendChild(textNode);

  const requestedClass = ((trainPayload && trainPayload.requestedClass) || '').toUpperCase();

  // 1. Direct Train Cards
  if (trainPayload && Array.isArray(trainPayload.trains) && trainPayload.trains.length > 0) {
    const hdr = document.createElement('div');
    hdr.className = 'train-list-header';
    hdr.textContent = `${trainPayload.trains.length} Direct Train(s) — Ascending by Departure`;
    div.appendChild(hdr);

    const listWrap = document.createElement('div');
    listWrap.className = 'train-cards';

    for (const tr of trainPayload.trains) {
      const card = document.createElement('div');
      card.className = 'train-card';

      const variants =
        Array.isArray(tr.variants) && tr.variants.length > 0
          ? tr.variants
          : [
              {
                fromStation: tr.fromStation,
                toStation: tr.toStation,
                depTime: tr.depTime,
                arrTime: tr.arrTime,
                duration: tr.duration,
                boardingDayNumber: tr.boardingDayNumber || 1
              }
            ];
      let activeVariant = variants[0];

      const topRow = document.createElement('div');
      topRow.className = 'train-card-top';

      const timeCol = document.createElement('div');
      timeCol.className = 'train-time-col';
      const depDiv = document.createElement('div');
      depDiv.className = 'train-dep';
      const arrDiv = document.createElement('div');
      arrDiv.className = 'train-arr';
      timeCol.append(depDiv, arrDiv);

      const infoCol = document.createElement('div');
      infoCol.className = 'train-info-col';

      const titleRow = document.createElement('div');
      titleRow.className = 'train-title-row';

      const titleDiv = document.createElement('div');
      titleDiv.className = 'train-title';
      titleDiv.textContent = `${tr.trainNumber} · ${tr.trainName}`;
      titleDiv.title = `${tr.trainNumber} ${tr.trainName}`;
      titleRow.appendChild(titleDiv);

      if (tr.isSpecial) {
        const splTag = document.createElement('span');
        splTag.className = 'train-special-tag';
        splTag.textContent = 'Special';
        titleRow.appendChild(splTag);
      }

      const dayShiftTag = document.createElement('span');
      dayShiftTag.className = 'wd-badge-shift hidden';
      titleRow.appendChild(dayShiftTag);

      const metaDiv = document.createElement('div');
      metaDiv.className = 'train-meta';
      infoCol.append(titleRow, metaDiv);

      const seatsBtn = document.createElement('button');
      seatsBtn.type = 'button';
      seatsBtn.className = 'btn-light train-select-btn';
      seatsBtn.textContent = 'Seats ↗';

      const refreshCardMeta = () => {
        depDiv.textContent = activeVariant.depTime || '--:--';
        arrDiv.textContent = `→ ${activeVariant.arrTime || '--:--'}`;
        const dayNum = Number(activeVariant.boardingDayNumber || 1);
        if (dayNum > 1) {
          dayShiftTag.textContent = `Day-${dayNum} Shift`;
          dayShiftTag.title = `Train originates ${dayNum - 1} day(s) earlier — ARP & Tatkal open earlier!`;
          dayShiftTag.classList.remove('hidden');
        } else {
          dayShiftTag.classList.add('hidden');
        }

        const metaParts = [`${activeVariant.fromStation} → ${activeVariant.toStation}`];
        if (activeVariant.duration) metaParts.push(activeVariant.duration);
        if (tr.classes && tr.classes.length > 0) metaParts.push(tr.classes.join(', '));
        metaDiv.textContent = metaParts.join(' · ');
        seatsBtn.title = `Open free live seat availability on ConfirmTkt (${activeVariant.fromStation} → ${activeVariant.toStation})`;
      };
      refreshCardMeta();

      if (variants.length > 1) {
        const stopsRow = document.createElement('div');
        stopsRow.className = 'stop-chips-row';
        const lbl = document.createElement('span');
        lbl.className = 'stop-chips-label';
        lbl.textContent = 'Terminals:';
        stopsRow.appendChild(lbl);

        const sameOrigin = variants.every((v) => v.fromStation === variants[0].fromStation);

        variants.forEach((v, idx) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = `stop-chip ${idx === 0 ? 'active' : ''}`.trim();
          chip.textContent = sameOrigin ? v.toStation : `${v.fromStation}→${v.toStation}`;
          chip.title = `${v.fromStation} (${v.depTime}) → ${v.toStation} (${v.arrTime})`;
          chip.addEventListener('click', () => {
            activeVariant = v;
            stopsRow.querySelectorAll('.stop-chip').forEach((b) => b.classList.remove('active'));
            chip.classList.add('active');
            refreshCardMeta();
          });
          stopsRow.appendChild(chip);
        });
        infoCol.appendChild(stopsRow);
      }

      seatsBtn.addEventListener('click', () => {
        const current = readFormAsPlan();
        const url = buildFreeSeatAvailabilityUrl(
          tr.trainNumber,
          activeVariant.fromStation,
          activeVariant.toStation,
          current.travelDate
        );
        window.open(url, '_blank', 'noopener,noreferrer');
      });

      const watchBtn = document.createElement('button');
      watchBtn.type = 'button';
      watchBtn.className = 'btn-saffron train-select-btn';
      watchBtn.textContent = '🔔';
      watchBtn.title = 'Arm Cloud Watchdog email alert for this train';
      watchBtn.addEventListener('click', async () => {
        if (!window.VandeWatchdogUI) {
          showToast('Watchdog UI is still loading.', true);
          return;
        }
        const current = readFormAsPlan();
        const isoDate = trainPayload.isoDate || anyDateToIso(current.travelDate);
        if (!isoDate) {
          showToast('Pick a Journey Date on the right before arming Watchdog.', true);
          return;
        }
        watchBtn.disabled = true;
        try {
          const trip = await window.VandeWatchdogUI.armSingleTrip({
            trainNumber: tr.trainNumber,
            trainName: tr.trainName,
            fromStation: activeVariant.fromStation,
            toStation: activeVariant.toStation,
            boardingDate: isoDate,
            depTime: activeVariant.depTime,
            boardingDayNumber: activeVariant.boardingDayNumber || 1,
            travelClass: requestedClass || current.travelClass
          });
          if (trip) {
            showToast(`Cloud Watchdog armed for ${trip.trainNo} → ${trip.alertEmail}`);
          }
        } catch (err) {
          showToast(err.message, true);
        } finally {
          watchBtn.disabled = false;
        }
      });

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'btn-blue train-select-btn';
      selectBtn.textContent = 'Select';
      selectBtn.addEventListener('click', () => {
        listWrap.querySelectorAll('.train-card').forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');

        const current = readFormAsPlan();
        let nextClass =
          (requestedClass && VALID_CLASSES.has(requestedClass) && requestedClass) ||
          current.travelClass;

        if (tr.classes && tr.classes.length > 0 && !tr.classes.includes(nextClass)) {
          const prefOrder = ['3A', '3E', '2A', 'CC', 'SL', '1A', 'EC', '2S'];
          nextClass = prefOrder.find((c) => tr.classes.includes(c)) || tr.classes[0];
        }

        const nextPlan = {
          ...current,
          trainNumber: tr.trainNumber,
          fromStation: activeVariant.fromStation,
          toStation: activeVariant.toStation,
          travelClass: nextClass
        };
        fillFormFromPlan(nextPlan);
        queueDraftSave();

        if (window.VandeWatchdogUI) {
          window.VandeWatchdogUI.setSelectedTrainMeta({
            trainNumber: tr.trainNumber,
            trainName: tr.trainName,
            depTime: activeVariant.depTime,
            boardingDayNumber: activeVariant.boardingDayNumber || 1
          });
        }

        const dayNote =
          Number(activeVariant.boardingDayNumber || 1) > 1
            ? ` (Day-${activeVariant.boardingDayNumber} shift detected!)`
            : '';
        showToast(
          `Selected ${tr.trainNumber} (${activeVariant.fromStation} → ${activeVariant.toStation}, ${nextClass})${dayNote}`
        );
      });

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'train-card-actions';
      actionsDiv.append(seatsBtn, watchBtn, selectBtn);

      topRow.append(timeCol, infoCol, actionsDiv);
      card.appendChild(topRow);
      listWrap.appendChild(card);
    }

    div.appendChild(listWrap);

    const srcForConn =
      (Array.isArray(trainPayload.fromCodes) && trainPayload.fromCodes[0]) ||
      trainPayload.trains[0].fromStation;
    const dstForConn =
      (Array.isArray(trainPayload.toCodes) && trainPayload.toCodes[0]) ||
      trainPayload.trains[0].toStation;
    const dateForConn = trainPayload.isoDate || anyDateToIso(readFormAsPlan().travelDate);

    if (srcForConn && dstForConn && dateForConn) {
      const splitBtn = document.createElement('button');
      splitBtn.type = 'button';
      splitBtn.className = 'btn-sm btn-light';
      splitBtn.style.marginTop = '10px';
      splitBtn.style.width = '100%';
      splitBtn.textContent = `🔀 Direct Waitlisted? Find 1-Stop Connecting Trains (${srcForConn} → ${dstForConn})`;
      splitBtn.addEventListener('click', async () => {
        splitBtn.disabled = true;
        splitBtn.textContent = 'Scanning junction transfers...';
        try {
          const res = await fetchConnectingJourneys(
            srcForConn,
            dstForConn,
            dateForConn,
            trainPayload.suggestedHubs || []
          );
          if (!res.ok) {
            addChatBubble('err', `Connecting search failed: ${res.error}`);
            return;
          }
          if (res.connections.length === 0) {
            addChatBubble(
              'bot',
              `Checked intermediate junctions [${res.hubsChecked.join(', ')}] for ${srcForConn} → ${dstForConn} on ${dateForConn}, and found no 90m–6h transfers.`
            );
            return;
          }
          addChatBubble(
            'bot',
            `Found ${res.connections.length} split-journey option(s) for ${srcForConn} → ${dstForConn}. Load each leg to book or watch both legs in one click:`,
            {
              connections: res.connections,
              hubsChecked: res.hubsChecked,
              requestedClass: requestedClass || readFormAsPlan().travelClass
            }
          );
        } catch (err) {
          addChatBubble('err', `Connecting search error: ${err.message}`);
        } finally {
          splitBtn.disabled = false;
          splitBtn.textContent = `🔀 Direct Waitlisted? Find 1-Stop Connecting Trains (${srcForConn} → ${dstForConn})`;
        }
      });
      div.appendChild(splitBtn);
    }
  }

  // 2. 1-Stop Connecting Journey Cards
  if (trainPayload && Array.isArray(trainPayload.connections) && trainPayload.connections.length > 0) {
    const hubsLabel =
      Array.isArray(trainPayload.hubsChecked) && trainPayload.hubsChecked.length > 0
        ? ` via [${trainPayload.hubsChecked.join(', ')}]`
        : '';
    const hdr = document.createElement('div');
    hdr.className = 'train-list-header';
    hdr.textContent = `${trainPayload.connections.length} Split-Journey Option(s)${hubsLabel}`;
    div.appendChild(hdr);

    const connWrap = document.createElement('div');
    connWrap.className = 'train-cards';

    for (const conn of trainPayload.connections) {
      const card = document.createElement('div');
      card.className = 'conn-card';

      const head = document.createElement('div');
      head.className = 'conn-head';
      head.innerHTML = `
        <span>🔀 Via ${conn.hub}</span>
        <span>Total: ${conn.totalDurationText || '--'}</span>
      `;

      const l1 = conn.leg1;
      const l2 = conn.leg2;
      const l1Shift =
        Number(l1.boardingDayNumber) > 1
          ? ` <span class="wd-badge-shift">Day-${l1.boardingDayNumber}</span>`
          : '';
      const l2Shift =
        Number(l2.boardingDayNumber) > 1
          ? ` <span class="wd-badge-shift">Day-${l2.boardingDayNumber}</span>`
          : '';

      const leg1El = document.createElement('div');
      leg1El.className = 'conn-leg';
      leg1El.innerHTML = `
        <div><strong>Leg 1:</strong> ${l1.trainNumber} · ${l1.trainName}${l1Shift}</div>
        <div class="train-meta">${l1.fromStation} (${l1.depTime}) → ${l1.toStation} (${l1.arrTime}) · ${l1.boardingDate} · ${l1.duration || ''}</div>
      `;

      const layoverEl = document.createElement('div');
      layoverEl.className = `conn-layover ${conn.layoverMins < 150 ? 'tight' : ''}`.trim();
      layoverEl.textContent = `⏳ Layover at ${conn.hub}: ${conn.layoverText} · ${conn.bufferRating}`;

      const leg2El = document.createElement('div');
      leg2El.className = 'conn-leg';
      leg2El.innerHTML = `
        <div><strong>Leg 2:</strong> ${l2.trainNumber} · ${l2.trainName}${l2Shift}</div>
        <div class="train-meta">${l2.fromStation} (${l2.depTime}) → ${l2.toStation} (${l2.arrTime}) · ${l2.boardingDate} · ${l2.duration || ''}</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'conn-actions';

      const loadL1Btn = document.createElement('button');
      loadL1Btn.type = 'button';
      loadL1Btn.className = 'btn-sm btn-blue';
      loadL1Btn.textContent = 'Load Leg 1';
      loadL1Btn.addEventListener('click', () => {
        loadLegIntoForm(l1, requestedClass);
        showToast(`Loaded Leg 1: ${l1.trainNumber} (${l1.fromStation} → ${l1.toStation})`);
      });

      const loadL2Btn = document.createElement('button');
      loadL2Btn.type = 'button';
      loadL2Btn.className = 'btn-sm btn-light';
      loadL2Btn.textContent = 'Load Leg 2';
      loadL2Btn.addEventListener('click', () => {
        loadLegIntoForm(l2, requestedClass);
        showToast(`Loaded Leg 2: ${l2.trainNumber} (${l2.fromStation} → ${l2.toStation})`);
      });

      const watchBothBtn = document.createElement('button');
      watchBothBtn.type = 'button';
      watchBothBtn.className = 'btn-sm btn-saffron';
      watchBothBtn.textContent = '🔔 Watch Both Legs';
      watchBothBtn.addEventListener('click', async () => {
        if (!window.VandeWatchdogUI) return;
        watchBothBtn.disabled = true;
        watchBothBtn.textContent = 'Arming...';
        try {
          const ok = await window.VandeWatchdogUI.armConnectingJourney(
            conn,
            requestedClass || readFormAsPlan().travelClass
          );
          if (ok) {
            showToast(`Cloud Watchdog armed for both legs via ${conn.hub}!`);
          }
        } catch (err) {
          showToast(err.message, true);
        } finally {
          watchBothBtn.disabled = false;
          watchBothBtn.textContent = '🔔 Watch Both Legs';
        }
      });

      actions.append(loadL1Btn, loadL2Btn, watchBothBtn);
      card.append(head, leg1El, layoverEl, leg2El, actions);
      connWrap.appendChild(card);
    }

    div.appendChild(connWrap);
  }

  aiChatLog.appendChild(div);

  if (role === 'user') {
    lastUserBubbleEl = div;
  }

  let sessionEntry = null;
  if (persist) {
    sessionEntry = { role, text, trainPayload: trainPayload || null };
    sessionMessages.push(sessionEntry);
    saveChatSession();
  }

  if (scroll) {
    const hasCards =
      trainPayload &&
      ((trainPayload.trains && trainPayload.trains.length > 0) ||
        (trainPayload.connections && trainPayload.connections.length > 0));
    if (role !== 'user' && lastUserBubbleEl && hasCards) {
      scrollBubbleToTop(lastUserBubbleEl);
    } else {
      aiChatLog.scrollTop = aiChatLog.scrollHeight;
    }
  }

  return { div, textNode, sessionEntry };
}

// --- Gemini Prompt & Parsing ---
function buildSystemInstruction() {
  const dates = getIstDatesContext();
  const currentPlan = readFormAsPlan();

  return `You are Vande Sister 3.1, an Indian Railways IRCTC AI booking assistant focused on train discovery, Dual-Date safety, and 1-stop connecting routes.
Current IST Date Context:
- Today (IST): ${dates.todayIst}
- Tomorrow (IST): ${dates.tomorrowIst}
- 60-Day Advance Reservation (ARP) Opening Date Today: ${dates.arp60DayIst}

User's Saved Family Nicknames (nickname -> exact IRCTC Master List name):
${JSON.stringify(familyAliases || [])}

User's Saved Trips:
${JSON.stringify((savedTrips || []).map((t) => ({ name: t.name, plan: t.plan })))}

Current Form State on Dashboard:
${JSON.stringify(currentPlan)}

Your Job:
1. Parse English, Hindi/Hinglish text, audio voice messages, or attached ticket/timetable photos.
   - If audio is attached, listen closely to the speaker's exact words (Indian accents, Hinglish, station names, train numbers, classes like 3AC/3E/SL/CC, quotas like Tatkal/ARP, and any saved Family Nicknames) and put a clean verbatim transcription into the "transcript" field. For typed text without audio, set "transcript" to "".
2. NEVER pick a single default station code for a multi-station city!
   - Populate "fromStationCodes" and "toStationCodes" with arrays of ALL major long-distance express IRCTC station codes serving the origin and destination places.
   - If the user names a city with multiple express terminals (e.g., Mumbai -> ["CSMT","MMCT","LTT","BDTS","DR","KYN","PNVL","BVI"]; Delhi -> ["NDLS","NZM","DLI","ANVT","DEE"]; Kolkata -> ["HWH","SDAH","KOAA","SHM"]; Bengaluru -> ["SBC","YPR","SMVB","KJM"]; Chennai -> ["MAS","MS","TBM"]; Hyderabad -> ["SC","HYB","KCG","LPI"]; Jaipur -> ["JP","DPA"]), include ALL of its major long-distance terminals and set "fromStation"/"toStation" to "" inside "planUpdates".
   - If the user names a single-station town (e.g., Dhaulpur/Dholpur -> ["DHO"]) OR a specific terminal (e.g., Bandra -> ["BDTS"]), return that 1-element array and set that single code in "planUpdates".
3. Always provide "suggestedHubs": an array of 2 to 3 major Indian Railways intermediate junction codes geographically between the origin and destination (e.g., ["KOTA", "BPL", "JHS"] or ["BRC", "MTJ", "CNB"]) for 1-stop connecting train fallback.
4. Set "wantConnecting": true ONLY if the user explicitly asks for connecting, split, break-journey, or 1-stop trains (or says direct trains are waitlisted/full).
5. Set "searchTrains": true whenever the user gives a route without a specific 5-digit train number, OR asks to see/check trains. Leave "trainNumber": "" when searching.
6. Default to mode "NORMAL" and quota "GENERAL" unless the user specifically asks for ARP, Ladies, Senior Citizen, or Tatkal.
7. Allowed values inside "planUpdates":
   - mode: "NORMAL" or "ARP"
   - quota: "GENERAL", "TATKAL", "PREMIUM TATKAL", "LADIES", "LOWER BERTH/SR.CITIZEN"
   - travelDate: "DD/MM/YYYY"
   - fromStation / toStation: single uppercase IRCTC station code if unambiguous, or "" if multiple stations in a city are being searched
   - trainNumber: 5-digit string or ""
   - travelClass: "SL", "3E", "3A", "2A", "1A", "CC", "EC", "2S"
   - backupClass: "" or class code
   - paymentMethod: "QR_SCAN", "CREDIT_CARD", "NETBANKING", "E_WALLET"
   - netbankingBank: "" or one of ["City Union Bank","Punjab National Bank","IDFC First Bank","Canara Bank","Indian Bank","Kotak Mahindra Bank","Karur Vysya Bank","State Bank of India"]
   - foodPreference: "WANT_FOOD" or "NO_FOOD"
   - reservationChoice: "", "Book, only if all berths are allotted in same coach.", "Book, only if at least 1 lower berth is allotted.", "Book, only if 2 lower berths are allotted."
   - passengers: array of { "name": "UPPERCASE NAME", "age": "", "gender": "", "berth": "" }

Respond ONLY with a valid JSON object matching this exact schema:
{
  "transcript": "",
  "reply": "Short helpful summary of what you filled.",
  "applyToForm": true,
  "searchTrains": true,
  "wantConnecting": false,
  "fromStationCodes": ["DHO"],
  "toStationCodes": ["CSMT", "MMCT", "LTT", "BDTS", "DR", "KYN", "PNVL", "BVI"],
  "suggestedHubs": ["JHS", "BPL", "KOTA"],
  "planUpdates": {}
}`;
}

function extractJsonObject(rawText) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch (_) {}

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch (_) {}
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch (_) {}
  }
  return null;
}

function mergeAndApplyAiUpdates(updates, fromCodes = [], toCodes = [], clearTrainIfRouteChanged = true) {
  if (!updates || typeof updates !== 'object') return readFormAsPlan();
  const current = readFormAsPlan();
  const merged = { ...current };

  if (updates.mode && VALID_MODES.has(String(updates.mode).toUpperCase())) {
    merged.mode = String(updates.mode).toUpperCase();
  }
  if (updates.quota && VALID_QUOTAS.has(String(updates.quota).toUpperCase())) {
    merged.quota = String(updates.quota).toUpperCase();
  }

  const prevFrom = current.fromStation;
  const prevTo = current.toStation;

  if (fromCodes.length > 1) {
    merged.fromStation = '';
  } else if (fromCodes.length === 1) {
    merged.fromStation = fromCodes[0];
  } else if (typeof updates.fromStation === 'string') {
    merged.fromStation = updates.fromStation.trim().toUpperCase();
  }

  if (toCodes.length > 1) {
    merged.toStation = '';
  } else if (toCodes.length === 1) {
    merged.toStation = toCodes[0];
  } else if (typeof updates.toStation === 'string') {
    merged.toStation = updates.toStation.trim().toUpperCase();
  }

  const routeChanged =
    merged.fromStation !== prevFrom ||
    merged.toStation !== prevTo ||
    fromCodes.length > 1 ||
    toCodes.length > 1;

  if (typeof updates.trainNumber === 'string') {
    merged.trainNumber = updates.trainNumber.trim();
  } else if (routeChanged && clearTrainIfRouteChanged) {
    merged.trainNumber = '';
  }

  if (typeof updates.travelDate === 'string' && updates.travelDate.trim()) {
    const iso = anyDateToIso(updates.travelDate.trim());
    if (iso) merged.travelDate = isoToDdMmYyyy(iso);
  }

  if (updates.travelClass && VALID_CLASSES.has(String(updates.travelClass).toUpperCase())) {
    merged.travelClass = String(updates.travelClass).toUpperCase();
  }
  if (typeof updates.backupClass === 'string') {
    const bk = updates.backupClass.trim().toUpperCase();
    merged.backupClass = VALID_CLASSES.has(bk) ? bk : '';
  }

  if (updates.paymentMethod && VALID_PAYMENTS.has(String(updates.paymentMethod).toUpperCase())) {
    merged.paymentMethod = String(updates.paymentMethod).toUpperCase();
  }
  if (typeof updates.netbankingBank === 'string') {
    merged.netbankingBank = VALID_BANKS.has(updates.netbankingBank) ? updates.netbankingBank : '';
  }
  if (updates.foodPreference && VALID_FOOD.has(String(updates.foodPreference).toUpperCase())) {
    merged.foodPreference = String(updates.foodPreference).toUpperCase();
  }
  if (typeof updates.reservationChoice === 'string') {
    merged.reservationChoice = updates.reservationChoice;
  }

  if (Array.isArray(updates.passengers) && updates.passengers.length > 0) {
    const cleaned = updates.passengers
      .map((p) => {
        if (typeof p === 'string') return parsePassengerLine(p);
        if (!p || !p.name) return null;
        const alias = resolveNickname(p.name);
        return {
          name: (alias ? alias.masterName : String(p.name)).trim().toUpperCase(),
          age: p.age ? String(p.age).trim() : '',
          gender: p.gender ? String(p.gender).trim() : '',
          berth: p.berth ? String(p.berth).trim() : ''
        };
      })
      .filter(Boolean);

    if (cleaned.length > 0) merged.passengers = cleaned;
  }

  fillFormFromPlan(merged);
  queueDraftSave();
  return merged;
}

async function callGeminiModel(apiKey, modelName, contents) {
  const payload = {
    systemInstruction: {
      parts: [{ text: buildSystemInstruction() }]
    },
    contents,
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  let resp;
  if (IS_LOCAL_DEV) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } else {
    resp = await fetch('/api/gemini', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-family-passcode': getFamilyPasscode()
      },
      body: JSON.stringify({ model: modelName, ...payload })
    });
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (!IS_LOCAL_DEV && resp.status === 401) {
      clearFamilyPasscode();
      showPasscodeGate('Session locked. Please enter your family passcode.');
    }
    const msg = (data && data.error && data.error.message) || `HTTP ${resp.status}`;
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }

  const parts =
    (data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts) ||
    [];

  const textParts = parts.filter((p) => !p.thought && typeof p.text === 'string');
  return (textParts.length > 0 ? textParts : parts).map((p) => p.text || '').join('\n');
}

async function callGeminiWithFallback(apiKey, contents) {
  let lastErr = null;

  for (let i = 0; i < FREE_GEMINI_MODELS.length; i++) {
    const model = FREE_GEMINI_MODELS[i];
    try {
      if (i > 0) aiSendBtn.textContent = `Retrying (${i + 1}/${FREE_GEMINI_MODELS.length})...`;
      const rawText = await callGeminiModel(apiKey, model, contents);
      activeModelBadge.textContent = model;
      return rawText;
    } catch (err) {
      lastErr = err;
      if (err.status === 401 || err.status === 403) {
        throw err;
      }
      const retryable =
        [400, 404, 429, 500, 502, 503, 504].includes(err.status) ||
        /high demand|overloaded|unavailable|quota|not found|not supported|deprecated/i.test(err.message);

      if (retryable && i < FREE_GEMINI_MODELS.length - 1) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error('All free Gemini models are temporarily busy. Please try again in a moment.');
}

async function runGeminiAndHandleResponse(userParts, displayMsg, isVoice = false) {
  const geminiKey = IS_LOCAL_DEV ? getGeminiKey() : '';
  const userBubble = addChatBubble('user', displayMsg);
  const nextContents = [...chatHistory.slice(-8), { role: 'user', parts: userParts }];

  aiSendBtn.disabled = true;
  aiMicBtn.disabled = true;
  aiSendBtn.textContent = isVoice ? 'Listening...' : 'Thinking...';

  try {
    const rawJsonText = await callGeminiWithFallback(geminiKey, nextContents);
    const parsed = extractJsonObject(rawJsonText);

    if (!parsed) {
      if (isVoice && userBubble && userBubble.textNode) {
        userBubble.textNode.textContent = '🎤 Voice request';
        if (userBubble.sessionEntry) userBubble.sessionEntry.text = '🎤 Voice request';
        saveChatSession();
      }
      addChatBubble('bot', rawJsonText || 'I processed that — please check the form.');
      return;
    }

    let effectiveUserText = displayMsg;
    if (isVoice) {
      const spoken = String(parsed.transcript || '').trim();
      const label = spoken ? `🎤 "${spoken}"` : '🎤 Voice request';
      if (userBubble && userBubble.textNode) userBubble.textNode.textContent = label;
      if (userBubble && userBubble.sessionEntry) userBubble.sessionEntry.text = label;
      if (spoken) {
        promptHistory.push(spoken);
        promptNavIndex = promptHistory.length;
        effectiveUserText = spoken;
      }
    }

    chatHistory.push({ role: 'user', parts: [{ text: effectiveUserText }] });
    chatHistory.push({ role: 'model', parts: [{ text: JSON.stringify(parsed) }] });

    const updates = parsed.planUpdates || {};
    let fromCodes = sanitizeCodeList(parsed.fromStationCodes, updates.fromStation);
    let toCodes = sanitizeCodeList(parsed.toStationCodes, updates.toStation);
    const suggestedHubs = sanitizeCodeList(parsed.suggestedHubs);
    const wantConnecting = Boolean(parsed.wantConnecting);

    let latestPlan = readFormAsPlan();
    if (parsed.applyToForm !== false && parsed.planUpdates) {
      latestPlan = mergeAndApplyAiUpdates(updates, fromCodes, toCodes, Boolean(parsed.searchTrains));
    }

    if (fromCodes.length === 0) {
      fromCodes = latestPlan.fromStation ? [latestPlan.fromStation] : lastFromCodes;
    } else {
      lastFromCodes = fromCodes;
    }
    if (toCodes.length === 0) {
      toCodes = latestPlan.toStation ? [latestPlan.toStation] : lastToCodes;
    } else {
      lastToCodes = toCodes;
    }

    saveChatSession();

    const isoDate = anyDateToIso(latestPlan.travelDate);

    // Explicit 1-Stop Connecting Journey request
    if (wantConnecting && fromCodes.length > 0 && toCodes.length > 0 && isoDate) {
      aiSendBtn.textContent = 'Finding connections...';
      const connRes = await fetchConnectingJourneys(fromCodes[0], toCodes[0], isoDate, suggestedHubs);
      if (!connRes.ok) {
        addChatBubble('err', `Could not find connecting journeys: ${connRes.error}`);
        return;
      }
      if (connRes.connections.length === 0) {
        addChatBubble(
          'bot',
          `${parsed.reply || ''} Checked hubs [${connRes.hubsChecked.join(', ')}] for ${fromCodes[0]} → ${toCodes[0]} on ${latestPlan.travelDate}, with no 90m–6h transfers found.`
        );
        return;
      }
      addChatBubble(
        'bot',
        parsed.reply || `Found ${connRes.connections.length} connecting option(s) for ${fromCodes[0]} → ${toCodes[0]}:`,
        {
          connections: connRes.connections,
          hubsChecked: connRes.hubsChecked,
          requestedClass: latestPlan.travelClass
        }
      );
      showToast(`Found ${connRes.connections.length} 1-stop connecting option(s)!`);
      return;
    }

    const shouldFetchTrains =
      Boolean(parsed.searchTrains) && fromCodes.length > 0 && toCodes.length > 0;

    if (!shouldFetchTrains) {
      addChatBubble('bot', parsed.reply || 'Updated your booking details on the right.');
      showToast('Updated booking form & synced with Extension!');
      return;
    }

    aiSendBtn.textContent = 'Finding trains...';

    try {
      const rr = await fetchSortedTrains(fromCodes, toCodes, isoDate);

      if (!rr.ok) {
        if (rr.missingKey && IS_LOCAL_DEV) apiKeyPanel.classList.remove('hidden');
        addChatBubble('bot', `${parsed.reply || 'Details filled on the right.'}\n\nNote: ${rr.error}`);
        return;
      }

      if (rr.trains.length === 0) {
        if (isoDate && !IS_LOCAL_DEV) {
          aiSendBtn.textContent = 'Checking 1-stop hubs...';
          const connRes = await fetchConnectingJourneys(fromCodes[0], toCodes[0], isoDate, suggestedHubs);
          if (connRes.ok && connRes.connections.length > 0) {
            addChatBubble(
              'bot',
              `No direct trains found between [${fromCodes.join(', ')}] and [${toCodes.join(', ')}] on ${latestPlan.travelDate}. Here are the best 1-stop connecting routes:`,
              {
                connections: connRes.connections,
                hubsChecked: connRes.hubsChecked,
                requestedClass: latestPlan.travelClass
              }
            );
            showToast(`No direct trains — found ${connRes.connections.length} connecting route(s)!`);
            return;
          }
        }

        addChatBubble(
          'bot',
          `${parsed.reply || 'Details filled.'} Checked [${fromCodes.join(', ')}] → [${toCodes.join(', ')}]${latestPlan.travelDate ? ` on ${latestPlan.travelDate}` : ''}, and no direct or 1-stop connecting trains were returned.`
        );
        return;
      }

      addChatBubble(
        'bot',
        parsed.reply || 'Details filled! Click Seats ↗, 🔔 Watch, or Select to load a train:',
        {
          trains: rr.trains,
          requestedClass: latestPlan.travelClass,
          fromCodes,
          toCodes,
          isoDate,
          suggestedHubs
        }
      );
      showToast(`Found ${rr.trains.length} train(s) across [${toCodes.join(', ')}] — click Seats ↗, 🔔, or Select!`);
    } catch (rrErr) {
      addChatBubble('err', `Details filled on the right, but RailRadar train search failed: ${rrErr.message}`);
    }
  } catch (err) {
    if (isVoice && userBubble && userBubble.textNode) {
      userBubble.textNode.textContent = '🎤 Voice request (failed)';
      if (userBubble.sessionEntry) userBubble.sessionEntry.text = '🎤 Voice request (failed)';
      saveChatSession();
    }
    addChatBubble('err', `Gemini API Error: ${err.message}`);
  } finally {
    aiSendBtn.disabled = false;
    aiMicBtn.disabled = false;
    aiSendBtn.textContent = 'Ask AI';
  }
}

async function handleUserPrompt() {
  const geminiKey = IS_LOCAL_DEV ? getGeminiKey() : '';
  if (IS_LOCAL_DEV && !geminiKey) {
    apiKeyPanel.classList.remove('hidden');
    geminiKeyInput.focus();
    showToast('Paste your free Gemini API key first.', true);
    return;
  }
  if (!IS_LOCAL_DEV && !getFamilyPasscode()) {
    showPasscodeGate('Please enter your family passcode first.');
    return;
  }

  const promptText = aiPromptInput.value.trim();
  if (!promptText && !pendingImage) return;

  if (promptText) {
    promptHistory.push(promptText);
    promptNavIndex = promptHistory.length;
  }

  const displayMsg = pendingImage
    ? `${promptText || 'Read this ticket / timetable image'} [📷 ${pendingImage.name}]`
    : promptText;

  const userParts = [];
  if (pendingImage) {
    userParts.push({
      inlineData: {
        mimeType: pendingImage.mimeType,
        data: pendingImage.base64
      }
    });
  }
  userParts.push({
    text: promptText || 'Extract stations, date, train, class, and passenger details from this image and fill the form.'
  });

  aiPromptInput.value = '';
  pendingImage = null;
  aiImageAttachBar.classList.add('hidden');
  aiImageInput.value = '';

  await runGeminiAndHandleResponse(userParts, displayMsg, false);
}

// --- API Key Panel (Local Dev) / Lock Button (Vercel Hosted) ---
toggleKeyBtn.addEventListener('click', () => {
  if (!IS_LOCAL_DEV) {
    clearFamilyPasscode();
    showPasscodeGate('Portal locked. Enter your family passcode to unlock.');
    return;
  }

  apiKeyPanel.classList.toggle('hidden');
  if (!apiKeyPanel.classList.contains('hidden')) {
    geminiKeyInput.value = getGeminiKey();
    railRadarKeyInput.value = getRailRadarKey();
    geminiKeyInput.focus();
  }
});

saveKeyBtn.addEventListener('click', () => {
  const gKey = geminiKeyInput.value.trim();
  const rKey = railRadarKeyInput.value.trim();
  if (!gKey) {
    showToast('Paste your Gemini API key first.', true);
    geminiKeyInput.focus();
    return;
  }

  const prevRKey = getRailRadarKey();
  localStorage.setItem(GEMINI_KEY_STORAGE, gKey);
  if (rKey) {
    localStorage.setItem(RAILRADAR_KEY_STORAGE, rKey);
    if (rKey !== prevRKey) localStorage.removeItem(RAILRADAR_QUOTA_STORAGE);
  } else {
    localStorage.removeItem(RAILRADAR_KEY_STORAGE);
    localStorage.removeItem(RAILRADAR_QUOTA_STORAGE);
  }

  renderRailRadarQuotaBadge();
  apiKeyPanel.classList.add('hidden');
  showToast(rKey ? 'Both Gemini & RailRadar keys saved!' : 'Gemini key saved! Add RailRadar key anytime for train lists.');
});

clearKeyBtn.addEventListener('click', () => {
  localStorage.removeItem(GEMINI_KEY_STORAGE);
  localStorage.removeItem(RAILRADAR_KEY_STORAGE);
  localStorage.removeItem(RAILRADAR_QUOTA_STORAGE);
  geminiKeyInput.value = '';
  railRadarKeyInput.value = '';
  renderRailRadarQuotaBadge();
  showToast('Cleared saved API keys.');
});

resetChatBtn.addEventListener('click', () => {
  chatHistory = [];
  sessionMessages = [];
  promptHistory = [];
  promptNavIndex = -1;
  lastUserBubbleEl = null;
  lastFromCodes = [];
  lastToCodes = [];
  try {
    sessionStorage.removeItem(CHAT_SESSION_STORAGE);
  } catch (_) {}
  aiChatLog.replaceChildren();
  addChatBubble('bot', WELCOME_MSG);
});

// --- Photo / Ticket Screenshot Upload ---
aiPhotoBtn.addEventListener('click', () => aiImageInput.click());

aiImageInput.addEventListener('change', () => {
  const file = aiImageInput.files && aiImageInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const res = String(reader.result || '');
    const commaIdx = res.indexOf(',');
    if (commaIdx === -1) return;
    pendingImage = {
      mimeType: file.type || 'image/jpeg',
      base64: res.slice(commaIdx + 1),
      name: file.name
    };
    aiImageName.textContent = `📷 ${file.name}`;
    aiImageAttachBar.classList.remove('hidden');
    aiPromptInput.focus();
  };
  reader.readAsDataURL(file);
});

aiRemoveImgBtn.addEventListener('click', () => {
  pendingImage = null;
  aiImageInput.value = '';
  aiImageAttachBar.classList.add('hidden');
});

// --- High-Accuracy Voice Input (Gemini Direct Audio with Clean Fallback) ---
function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { recorder: 'audio/webm;codecs=opus', clean: 'audio/webm' },
    { recorder: 'audio/webm', clean: 'audio/webm' },
    { recorder: 'audio/mp4', clean: 'audio/mp4' },
    { recorder: 'audio/ogg;codecs=opus', clean: 'audio/ogg' }
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.recorder)) return c;
  }
  return { recorder: '', clean: 'audio/webm' };
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx !== -1 ? res.slice(idx + 1) : '');
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function cleanupMicStream() {
  if (recordAutoStopTimer) {
    clearTimeout(recordAutoStopTimer);
    recordAutoStopTimer = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  micListening = false;
  aiMicBtn.classList.remove('listening');
  aiMicBtn.title = 'Click to speak trip in English, Hindi, or Hinglish';
  aiPromptInput.placeholder = DEFAULT_PROMPT_PLACEHOLDER;
}

async function handleVoiceRecording(base64Audio, cleanMimeType) {
  const userParts = [
    {
      inlineData: {
        mimeType: cleanMimeType || 'audio/webm',
        data: base64Audio
      }
    },
    {
      text: 'Listen carefully to this voice message in English, Hindi, or Hinglish. Put the exact spoken words into "transcript" (accurately recognizing Indian Railways station names, train numbers, dates, classes like 3A/3AC/SL/CC, quotas like Tatkal/ARP, and any saved Family Nicknames). Then extract all trip details and search trains as usual.'
    }
  ];

  await runGeminiAndHandleResponse(userParts, '🎤 Transcribing your voice...', true);
}

function startFallbackSpeechRec() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    showToast('Voice input is not supported in this browser.', true);
    return;
  }

  speechRec = new SpeechRec();
  speechRec.lang = 'en-IN';
  speechRec.continuous = true;
  speechRec.interimResults = true;

  speechRec.onstart = () => {
    micListening = true;
    aiMicBtn.classList.add('listening');
    aiPromptInput.placeholder = 'Listening... click mic again when done, then review & press Ask AI';
  };

  speechRec.onresult = (e) => {
    const chunks = [];
    for (let i = 0; i < e.results.length; i++) {
      const part = String(e.results[i][0].transcript || '').trim();
      if (part) chunks.push(part);
    }
    aiPromptInput.value = chunks.join(' ').replace(/\s+/g, ' ').trim();
  };

  speechRec.onerror = () => {
    micListening = false;
    aiMicBtn.classList.remove('listening');
    aiPromptInput.placeholder = DEFAULT_PROMPT_PLACEHOLDER;
  };

  speechRec.onend = () => {
    micListening = false;
    aiMicBtn.classList.remove('listening');
    aiPromptInput.placeholder = DEFAULT_PROMPT_PLACEHOLDER;
    aiPromptInput.focus();
  };

  speechRec.start();
}

aiMicBtn.addEventListener('click', async () => {
  if (micListening) {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    } else if (speechRec) {
      speechRec.stop();
    }
    return;
  }

  if (IS_LOCAL_DEV && !getGeminiKey()) {
    apiKeyPanel.classList.remove('hidden');
    geminiKeyInput.focus();
    showToast('Paste your free Gemini API key first.', true);
    return;
  }
  if (!IS_LOCAL_DEV && !getFamilyPasscode()) {
    showPasscodeGate('Please enter your family passcode first.');
    return;
  }

  const picked = pickSupportedAudioMime();
  if (!picked || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    startFallbackSpeechRec();
    return;
  }

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = picked.recorder
      ? new MediaRecorder(mediaStream, { mimeType: picked.recorder })
      : new MediaRecorder(mediaStream);

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
    };

    mediaRecorder.onstop = async () => {
      const chunks = audioChunks;
      audioChunks = [];
      const rawMime = (mediaRecorder && mediaRecorder.mimeType) || picked.clean || 'audio/webm';
      const cleanMime = rawMime.split(';')[0].trim();
      cleanupMicStream();

      const blob = new Blob(chunks, { type: cleanMime });
      if (blob.size < 1000) {
        showToast('Recording too short — click mic, speak your trip, then click mic again.', true);
        return;
      }

      try {
        const base64 = await blobToBase64(blob);
        if (!base64) {
          showToast('Could not read voice recording. Please try again.', true);
          return;
        }
        await handleVoiceRecording(base64, cleanMime);
      } catch (err) {
        showToast(err.message || 'Voice recording failed.', true);
      }
    };

    mediaRecorder.onerror = () => {
      cleanupMicStream();
      showToast('Microphone recording error. Please try again.', true);
    };

    mediaRecorder.start();
    micListening = true;
    aiMicBtn.classList.add('listening');
    aiMicBtn.title = 'Click again to stop recording & send';
    aiPromptInput.placeholder = 'Recording... speak your trip, then click mic again to send';

    recordAutoStopTimer = setTimeout(() => {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      }
    }, 25000);
  } catch (err) {
    cleanupMicStream();
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
    showToast(
      denied
        ? 'Microphone blocked — click the lock/tune icon in Chrome address bar and allow Microphone.'
        : `Could not start microphone: ${err.message}`,
      true
    );
  }
});

// --- Send & Up/Down Prompt History Recall ---
aiSendBtn.addEventListener('click', handleUserPrompt);
aiPromptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    handleUserPrompt();
    return;
  }
  if (e.key === 'ArrowUp' && promptHistory.length > 0) {
    e.preventDefault();
    promptNavIndex = Math.max(0, promptNavIndex - 1);
    aiPromptInput.value = promptHistory[promptNavIndex] || '';
    return;
  }
  if (e.key === 'ArrowDown' && promptHistory.length > 0) {
    e.preventDefault();
    promptNavIndex = Math.min(promptHistory.length, promptNavIndex + 1);
    aiPromptInput.value = promptNavIndex < promptHistory.length ? promptHistory[promptNavIndex] : '';
  }
});

// --- Initial Setup ---
if (IS_LOCAL_DEV) {
  if (!getGeminiKey() || !getRailRadarKey()) {
    apiKeyPanel.classList.remove('hidden');
    geminiKeyInput.value = getGeminiKey();
    railRadarKeyInput.value = getRailRadarKey();
  }
  renderRailRadarQuotaBadge();
} else {
  initHostedAuth();
}

if (!restoreChatSession()) {
  addChatBubble('bot', WELCOME_MSG);
}
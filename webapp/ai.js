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
const MAX_AGENT_TOOL_STEPS = 2;
const TEXT_CALL_TIMEOUT_MS = 8500;
const MEDIA_CALL_TIMEOUT_MS = 16000;
const MODEL_COOLDOWN_MS = 3 * 60 * 1000;

const FREE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite'
];

let preferredModelIdx = 0;
const modelCooldownUntil = new Map();
const noThinkingConfigModels = new Set();
let byCityClusterWorks = null;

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
const AC_CLASSES_SET = new Set(['1A', '2A', '3A', '3E', 'CC', 'EC', 'EV']);

// Primary express terminals prioritized ahead of minor suburban pass-through halts
const SECONDARY_SUBURBAN_CODES = new Set(['DR', 'KYN', 'DPA', 'KJM', 'TBM', 'LPI', 'SHM']);

const DEFAULT_PROMPT_PLACEHOLDER =
  'e.g., from dhaulpur to mumbai for 26 jan 3ac nirmit bansal (↑/↓ history)';

const WELCOME_MSG =
  'Namaste! Ask me to plan a trip, verify a train route (e.g., "Does 19666 go from Dhaulpur to Jaipur?"), check exact 60-day ARP / Tatkal dates, or save a family nickname.';

// --- Modular Tool Declarations (Loaded Only When a Turn Needs Them) ---
const TOOL_SEARCH_DIRECT = {
  name: 'search_direct_trains',
  description:
    'Search live Indian Railways direct trains between origin station code(s) and destination station code(s) when verifying alternative trains.',
  parameters: {
    type: 'OBJECT',
    properties: {
      fromStationCodes: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Uppercase IRCTC station codes for origin.'
      },
      toStationCodes: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Uppercase IRCTC station codes for destination.'
      },
      travelDate: {
        type: 'STRING',
        description: 'Optional journey date in YYYY-MM-DD or DD/MM/YYYY format.'
      }
    },
    required: ['fromStationCodes', 'toStationCodes']
  }
};

const TOOL_INSPECT_SCHEDULE = {
  name: 'inspect_train_schedule',
  description:
    'Fetch the halt-by-halt timetable of a specific 5-digit train number to verify halts, travel direction, or Day-2/Day-3 boarding shifts.',
  parameters: {
    type: 'OBJECT',
    properties: {
      trainNumber: {
        type: 'STRING',
        description: '5-digit Indian Railways train number, e.g. "19666" or "12138".'
      },
      fromStation: {
        type: 'STRING',
        description: 'Optional uppercase boarding station code.'
      },
      toStation: {
        type: 'STRING',
        description: 'Optional uppercase destination station code.'
      }
    },
    required: ['trainNumber']
  }
};

const TOOL_CALC_WINDOWS = {
  name: 'calculate_booking_windows',
  description:
    'Deterministically calculate train Origin Date, 60-day ARP opening date (08:00 IST), and Tatkal opening date/time accounting for Day-1/Day-2/Day-3 shifts.',
  parameters: {
    type: 'OBJECT',
    properties: {
      boardingDate: {
        type: 'STRING',
        description: 'Passenger boarding date in YYYY-MM-DD or DD/MM/YYYY format.'
      },
      boardingDayNumber: {
        type: 'INTEGER',
        description: 'Train running day number at boarding station (1, 2, 3...).'
      },
      travelClass: {
        type: 'STRING',
        description: 'Coach class code such as 3A, 3E, 2A, 1A, CC, EC, SL, or 2S.'
      }
    },
    required: ['boardingDate']
  }
};

const TOOL_SEARCH_CONNECTING = {
  name: 'search_connecting_trains',
  description:
    'Search 1-stop connecting train combinations via intermediate junctions.',
  parameters: {
    type: 'OBJECT',
    properties: {
      fromStation: { type: 'STRING', description: 'Primary uppercase origin station code.' },
      toStation: { type: 'STRING', description: 'Primary uppercase destination station code.' },
      travelDate: { type: 'STRING', description: 'Journey date in YYYY-MM-DD or DD/MM/YYYY format.' },
      hubs: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description: 'Optional 2 to 3 intermediate junction codes.'
      }
    },
    required: ['fromStation', 'toStation', 'travelDate']
  }
};

const TOOL_SAVE_NICKNAME = {
  name: 'save_family_nickname',
  description:
    'Save or update a Family Nickname shortcut mapped to an uppercase IRCTC Master List passenger name.',
  parameters: {
    type: 'OBJECT',
    properties: {
      nickname: { type: 'STRING', description: 'Short nickname such as "Mom", "Dad", or "Chachu".' },
      masterName: { type: 'STRING', description: 'Exact full name in IRCTC Master List, e.g. "SUNITA BANSAL".' }
    },
    required: ['nickname', 'masterName']
  }
};

function selectToolsForTurn(promptText, hasImage, isVoice) {
  const txt = String(promptText || '').trim();
  const decls = [];

  if (isVoice) {
    decls.push(TOOL_INSPECT_SCHEDULE, TOOL_CALC_WINDOWS, TOOL_SAVE_NICKNAME);
    return [{ functionDeclarations: decls }];
  }

  const hasTrainNo = /\b\d{5}\b/.test(txt);
  const asksWindowMath =
    /\b(arp|tatkal|60[\s-]*day|open(?:s|ing)?|window|when\s+(?:can|do|does|will|to)\s+(?:i\s+|we\s+)?book|advance\s+reservation|booking\s+date|day[\s-]*[234]|shift)\b/i.test(
      txt
    );
  const asksSaveNickname =
    /\b(nick\s*name|alias|shortcut|save\s+.+\s+as|remember\s+.+\s+as|map\s+.+\s+to)\b/i.test(txt);

  if (hasTrainNo || hasImage) {
    decls.push(TOOL_INSPECT_SCHEDULE);
    if (hasTrainNo) decls.push(TOOL_SEARCH_DIRECT);
  }
  if (asksWindowMath) {
    decls.push(TOOL_CALC_WINDOWS);
  }
  if (asksSaveNickname) {
    decls.push(TOOL_SAVE_NICKNAME);
  }

  return decls.length > 0 ? [{ functionDeclarations: decls }] : null;
}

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

(function injectAdvisorStyles() {
  if (document.getElementById('vandeAdvisorStyles')) return;
  const style = document.createElement('style');
  style.id = 'vandeAdvisorStyles';
  style.textContent = `
    .ai-thinking-bubble {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: #cbd5e1;
      font-size: 12.5px;
      font-weight: 600;
    }
    .ai-thinking-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #fb923c;
      box-shadow: 0 0 10px rgba(251, 146, 60, 0.8);
      animation: vandePulseDot 0.9s ease-in-out infinite alternate;
      flex-shrink: 0;
    }
    @keyframes vandePulseDot {
      from { opacity: 0.35; transform: scale(0.85); }
      to { opacity: 1; transform: scale(1.15); }
    }
    .ai-tool-traces {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-bottom: 8px;
    }
    .ai-tool-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 999px;
      font-family: var(--font-mono, monospace);
      font-size: 10px;
      font-weight: 700;
      background: rgba(16, 185, 129, 0.16);
      color: #6ee7b7;
      border: 1px solid rgba(52, 211, 153, 0.36);
      letter-spacing: 0.01em;
    }
    .ai-tool-pill.warn {
      background: rgba(245, 158, 11, 0.18);
      color: #fde68a;
      border-color: rgba(251, 191, 36, 0.42);
    }
    .ai-advisor-box {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 11px;
      background: linear-gradient(135deg, rgba(30, 58, 138, 0.38) 0%, rgba(15, 23, 42, 0.72) 100%);
      border: 1px solid rgba(251, 146, 60, 0.42);
      color: #f1f5f9;
      font-size: 12.2px;
      line-height: 1.5;
    }
    .ai-advisor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 4px;
    }
    .ai-advisor-kicker {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: #fdba74;
    }
    .ai-advisor-pick-btn {
      height: 26px;
      padding: 0 10px;
      border-radius: 7px;
      font-size: 11px;
      font-weight: 800;
      background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
      color: #ffffff;
      border: 1px solid rgba(253, 186, 116, 0.5);
      cursor: pointer;
    }
    .ai-advisor-pick-btn:hover {
      background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%);
    }
    .ai-advisor-tip + .ai-advisor-verdict {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed rgba(148, 163, 184, 0.26);
    }
    .ai-advisor-loading {
      font-size: 11.5px;
      color: #93c5fd;
      font-style: italic;
    }
    .ai-clarify-box {
      margin-top: 10px;
      padding: 9px 11px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(52, 211, 153, 0.36);
      color: #d1fae5;
      font-size: 12.2px;
      font-weight: 600;
    }
    .ai-reply-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 9px;
    }
    .ai-reply-chip {
      height: auto;
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(37, 99, 235, 0.24);
      color: #dbeafe;
      border: 1px solid rgba(96, 165, 250, 0.45);
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .ai-reply-chip:hover {
      background: rgba(249, 115, 22, 0.32);
      color: #ffedd5;
      border-color: rgba(251, 146, 60, 0.62);
    }
    .ai-pick-badge {
      font-family: var(--font-mono, monospace);
      font-size: 9.5px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(249, 115, 22, 0.26);
      color: #fed7aa;
      border: 1px solid rgba(251, 146, 60, 0.6);
      flex-shrink: 0;
    }
    .train-card.ai-recommended {
      border-color: rgba(251, 146, 60, 0.65);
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
let activeThinkingBubbleEl = null;
let activeThinkingLabelEl = null;
let pendingImage = null;
let speechRec = null;
let mediaRecorder = null;
let mediaStream = null;
let audioChunks = [];
let recordAutoStopTimer = null;
let micListening = false;
let lastFromCodes = [];
let lastToCodes = [];
let sessionRequestedClass = '';
let activeAnalysisSeq = 0;

const knownTrainsByNumber = new Map();
const agentTrainScheduleCache = new Map();
const pendingSchedulePromises = new Map();
let turnSearchCache = {
  directSearch: null,
  connectingSearch: null
};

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

function rememberTrainsInLookupMap(trains) {
  if (!Array.isArray(trains)) return;
  for (const tr of trains) {
    if (tr && tr.trainNumber) {
      knownTrainsByNumber.set(String(tr.trainNumber).trim(), tr);
    }
  }
}

function showThinkingBubble(initialText = 'Thinking...') {
  removeThinkingBubble();
  if (!aiChatLog) return;
  const div = document.createElement('div');
  div.className = 'chat-msg bot';
  const row = document.createElement('div');
  row.className = 'ai-thinking-bubble';
  const dot = document.createElement('span');
  dot.className = 'ai-thinking-dot';
  const lbl = document.createElement('span');
  lbl.textContent = initialText;
  row.append(dot, lbl);
  div.appendChild(row);
  aiChatLog.appendChild(div);
  aiChatLog.scrollTop = aiChatLog.scrollHeight;
  activeThinkingBubbleEl = div;
  activeThinkingLabelEl = lbl;
}

function updateThinkingBubble(nextText) {
  if (activeThinkingLabelEl && nextText) {
    activeThinkingLabelEl.textContent = nextText;
  }
}

function removeThinkingBubble() {
  if (activeThinkingBubbleEl) {
    activeThinkingBubbleEl.remove();
    activeThinkingBubbleEl = null;
    activeThinkingLabelEl = null;
  }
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
      <h2 id="vandeGateTitle">Vande Sisters 3.1</h2>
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

// --- Session Persistence (In-Tab Memory; Cleared on Full Page Reload) ---
function saveChatSession() {
  try {
    const payload = {
      messages: sessionMessages.slice(-60),
      chatHistory: chatHistory.slice(-16),
      promptHistory: promptHistory.slice(-40),
      lastFromCodes,
      lastToCodes,
      sessionRequestedClass
    };
    sessionStorage.setItem(CHAT_SESSION_STORAGE, JSON.stringify(payload));
  } catch (_) {}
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

function prioritizePrimaryTerminals(codes) {
  if (codes.length <= 1) return codes;
  const primary = codes.filter((c) => !SECONDARY_SUBURBAN_CODES.has(c));
  return primary.length > 0 ? primary : codes;
}

function addDaysToIsoString(iso, deltaDays) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getTodayIstIsoString() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  const d = parts.find((p) => p.type === 'day').value;
  return `${y}-${m}-${d}`;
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
    if (/^(src|dst|source|dest|na|n\/a|--|-)$/i.test(s)) return { hhmm: '', mins: 9999 };
    const isoTime = s.match(/T(\d{2}:\d{2})/);
    const hm = s.match(/(\d{1,2}):(\d{2})/);
    const hhmm = isoTime
      ? isoTime[1]
      : hm
      ? `${String(parseInt(hm[1], 10)).padStart(2, '0')}:${hm[2]}`
      : '';
    const mins = hhmmToMinutes(hhmm);
    if (mins < 9999) return { hhmm, mins };
  }
  return { hhmm: '', mins: 9999 };
}

function extractBoardingDayNumber(fromSched, rawItem) {
  const keys = ['day', 'dayNumber', 'dayCount', 'day_number', 'departureDay', 'fromDay', 'boardingDay'];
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
      durationMins: primary.durationMins,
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

  const rawFrom = sanitizeCodeList(fromCodesInput);
  const rawTo = sanitizeCodeList(toCodesInput);
  if (rawFrom.length === 0 || rawTo.length === 0) {
    return { ok: false, error: 'Missing origin or destination station codes.' };
  }

  const fromCodes = prioritizePrimaryTerminals(rawFrom);
  const toCodes = prioritizePrimaryTerminals(rawTo);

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

    if (allPairs.length === 1) {
      const [s, d] = allPairs[0];
      const list = await queryBetweenPair(s, d, isoDate, false, apiKey);
      collected.push(...list);
    } else if (allPairs.length > 1) {
      let coveredAllTerminals = false;
      let checkedFirstPair = false;

      // Fast 1-call city sweep when supported by RailRadar / proxy
      if (byCityClusterWorks !== false) {
        try {
          const sweep = await queryBetweenPair(fromCodes[0], toCodes[0], isoDate, true, apiKey);
          collected.push(...sweep);
          checkedFirstPair = true;

          const expandedFrom =
            fromCodes.length === 1 || sweep.some((t) => t.fromStation && t.fromStation !== fromCodes[0]);
          const expandedTo =
            toCodes.length === 1 || sweep.some((t) => t.toStation && t.toStation !== toCodes[0]);

          if (sweep.length > 0 && expandedFrom && expandedTo) {
            byCityClusterWorks = true;
            coveredAllTerminals = true;
          }
        } catch (err) {
          if (err.status === 401 || err.status === 403 || err.status === 429) throw err;
        }
      }

      // Single parallel burst across primary terminal pairs (replaces 4 sequential waves of 3)
      if (!coveredAllTerminals) {
        const remainingPairs = allPairs
          .filter(([s, d]) => !(checkedFirstPair && s === fromCodes[0] && d === toCodes[0]))
          .slice(0, 8);

        if (remainingPairs.length > 0) {
          aiSendBtn.textContent = 'Checking terminals...';
          updateThinkingBubble('⚡ Checking all city terminals in parallel...');

          const settled = await Promise.allSettled(
            remainingPairs.map(([s, d]) => queryBetweenPair(s, d, isoDate, false, apiKey))
          );

          let foundExtraTerminalTrains = false;
          for (const res of settled) {
            if (res.status === 'fulfilled') {
              if (res.value.length > 0) foundExtraTerminalTrains = true;
              collected.push(...res.value);
            } else if (res.reason && [401, 403, 429].includes(res.reason.status)) {
              throw res.reason;
            }
          }

          if (checkedFirstPair && foundExtraTerminalTrains && byCityClusterWorks === null) {
            byCityClusterWorks = false;
          }
        }
      }
    }

    mergedTrains = mergeTrainsAcrossCityStops(collected);

    if (mergedTrains.length > 0) {
      writeCache(ROUTE_CACHE_STORAGE, cacheKey, mergedTrains);
    }
  }

  rememberTrainsInLookupMap(mergedTrains);

  return {
    ok: true,
    trains: mergedTrains,
    checkedFromCodes: fromCodes,
    checkedToCodes: toCodes,
    cacheKey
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

// --- Deterministic Tool Execution & Concurrent Schedule Pre-Warming ---
function parseTrainTimetablePayload(payload) {
  const inner = payload && payload.data !== undefined ? payload.data : payload;
  if (!inner || typeof inner !== 'object') return { trainName: '', stops: [] };
  const trainObj = inner.train && typeof inner.train === 'object' ? inner.train : inner;
  const trainName = String(
    trainObj.trainName || trainObj.train_name || trainObj.name || inner.trainName || ''
  )
    .trim()
    .toUpperCase();

  const candidates = [
    inner.route,
    inner.stops,
    inner.stations,
    inner.schedule,
    inner.timetable,
    trainObj.route,
    trainObj.stops,
    trainObj.stations,
    trainObj.schedule
  ];
  const rawStops = candidates.find((arr) => Array.isArray(arr) && arr.length > 0) || [];

  const getOrder = (s) => {
    for (const v of [s?.sequence, s?.seq, s?.stopNumber, s?.stop_number, s?.serialNo]) {
      if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) return Number(v);
    }
    return null;
  };

  const ordered = rawStops.slice();
  if (ordered.length > 1 && ordered.every((s) => getOrder(s) !== null)) {
    ordered.sort((a, b) => getOrder(a) - getOrder(b));
  }

  const normalizedStops = ordered
    .map((s, idx) => {
      const code = String(
        s?.stationCode || s?.station_code || s?.code || s?.stnCode || s?.station?.code || ''
      )
        .trim()
        .toUpperCase();
      if (!code) return null;
      const name = String(
        s?.stationName || s?.station_name || s?.name || s?.station?.name || code
      ).trim();

      let dep = '';
      let rawDepMins = null;
      for (const c of [
        s?.departureMinutes,
        s?.departure_minutes,
        s?.scheduledDepartureMinutes,
        s?.departureTime,
        s?.departure_time,
        s?.scheduledDeparture,
        s?.departure,
        s?.depTime
      ]) {
        const parsed = extractTimeValue(c);
        if (parsed.hhmm) {
          dep = parsed.hhmm;
          if (typeof c === 'number' && Number.isFinite(c)) rawDepMins = c;
          break;
        }
      }

      let arr = '';
      for (const c of [
        s?.arrivalMinutes,
        s?.arrival_minutes,
        s?.scheduledArrivalMinutes,
        s?.arrivalTime,
        s?.arrival_time,
        s?.scheduledArrival,
        s?.arrival,
        s?.arrTime
      ]) {
        const parsed = extractTimeValue(c);
        if (parsed.hhmm) {
          arr = parsed.hhmm;
          break;
        }
      }

      let day = extractBoardingDayNumber(s, null);
      if (day === 1 && typeof rawDepMins === 'number' && rawDepMins >= 1440) {
        day = Math.min(6, Math.floor(rawDepMins / 1440) + 1);
      }

      return { seq: idx + 1, code, name, arr: arr || '--:--', dep: dep || '--:--', day };
    })
    .filter(Boolean);

  return { trainName, stops: normalizedStops };
}

async function fetchAndCacheTrainSchedule(trainNo) {
  if (agentTrainScheduleCache.has(trainNo)) {
    return { ok: true, schedule: agentTrainScheduleCache.get(trainNo) };
  }
  if (pendingSchedulePromises.has(trainNo)) {
    return pendingSchedulePromises.get(trainNo);
  }

  const task = (async () => {
    try {
      let resp;
      if (IS_LOCAL_DEV) {
        const apiKey = getRailRadarKey();
        if (!apiKey) return { ok: false, error: 'RailRadar API key is not configured locally.' };
        resp = await fetch(`${RAILRADAR_BASE}/trains/${encodeURIComponent(trainNo)}?haltsOnly=true`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
        });
      } else {
        resp = await fetch(`/api/railradar?trainNo=${encodeURIComponent(trainNo)}`, {
          method: 'GET',
          headers: { 'x-family-passcode': getFamilyPasscode(), Accept: 'application/json' }
        });
      }

      const rem = resp.headers.get('X-RateLimit-Remaining-Month');
      if (rem !== null) renderRailRadarQuotaBadge(rem);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          ok: false,
          error: (data && data.error && data.error.message) || `RailRadar HTTP ${resp.status}`
        };
      }
      const schedule = parseTrainTimetablePayload(data);
      if (schedule && schedule.stops.length > 0) {
        agentTrainScheduleCache.set(trainNo, schedule);
      }
      return { ok: true, schedule };
    } catch (err) {
      return { ok: false, error: err.message || 'Schedule fetch failed.' };
    } finally {
      pendingSchedulePromises.delete(trainNo);
    }
  })();

  pendingSchedulePromises.set(trainNo, task);
  return task;
}

function warmTrainSchedulesInBackground(promptText) {
  const matches = String(promptText || '').match(/\b\d{5}\b/g);
  if (!matches) return;
  const unique = Array.from(new Set(matches)).slice(0, 2);
  for (const trNo of unique) {
    fetchAndCacheTrainSchedule(trNo).catch(() => {});
  }
}

async function runToolInspectTrainSchedule(args) {
  const trainNo = String(args.trainNumber || '')
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
  const fromCode = String(args.fromStation || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const toCode = String(args.toStation || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (!/^\d{5}$/.test(trainNo)) {
    return {
      trace: { label: `Route Check: ${trainNo || '?'}`, warn: true },
      result: { ok: false, error: 'Train number must be a 5-digit Indian Railways train number.' }
    };
  }

  const fetched = await fetchAndCacheTrainSchedule(trainNo);
  if (!fetched.ok) {
    return {
      trace: { label: `Route Check: ${trainNo}`, warn: true },
      result: { ok: false, error: fetched.error }
    };
  }

  const schedule = fetched.schedule;
  if (!schedule || schedule.stops.length === 0) {
    return {
      trace: { label: `Route Check: ${trainNo} (no data)`, warn: true },
      result: { ok: false, error: `No halt schedule returned for Train ${trainNo}.` }
    };
  }

  const stops = schedule.stops;
  const originStop = stops[0];
  const finalStop = stops[stops.length - 1];
  let routeCheck = { status: 'TIMETABLE_ONLY', validForBooking: true };
  let isWarn = false;

  if (fromCode || toCode) {
    const fromIdx = fromCode ? stops.findIndex((s) => s.code === fromCode) : 0;
    const toIdx = toCode ? stops.findIndex((s) => s.code === toCode) : -1;

    if (fromCode && fromIdx === -1) {
      isWarn = true;
      routeCheck = {
        status: 'NO_HALT_FROM',
        validForBooking: false,
        message: `Train ${trainNo} (${schedule.trainName}) does NOT halt at ${fromCode}. It runs ${originStop.code} -> ${finalStop.code}.`
      };
    } else if (toCode && toIdx === -1) {
      isWarn = true;
      routeCheck = {
        status: 'NO_HALT_TO',
        validForBooking: false,
        message: `Train ${trainNo} (${schedule.trainName}) halts at ${fromCode} but does NOT halt at ${toCode}. It runs ${originStop.code} -> ${finalStop.code}.`
      };
    } else if (fromCode && toCode && fromIdx >= toIdx) {
      isWarn = true;
      if (fromIdx === toIdx) {
        routeCheck = {
          status: 'SAME_STATION',
          validForBooking: false,
          message: `Origin and destination are both ${fromCode}.`
        };
      } else {
        const revFrom = stops[toIdx];
        const revTo = stops[fromIdx];
        routeCheck = {
          status: 'WRONG_DIRECTION',
          validForBooking: false,
          reversedDirection: true,
          actualDirection: `${toCode} -> ${fromCode}`,
          message: `REVERSED DIRECTION: Train ${trainNo} (${schedule.trainName}) runs ${originStop.code} -> ${finalStop.code}, halting at ${toCode} first (dep ${revFrom.dep}, Day ${revFrom.day}) and reaching ${fromCode} later (arr ${revTo.arr}, Day ${revTo.day}). It NEVER runs ${fromCode} -> ${toCode}.`
        };
      }
    } else if (fromCode && fromIdx === stops.length - 1) {
      isWarn = true;
      routeCheck = {
        status: 'TERMINATES_AT_FROM',
        validForBooking: false,
        message: `Train ${trainNo} terminates at ${fromCode} and cannot be boarded there.`
      };
    } else {
      const bStop = stops[fromIdx];
      const aStop = toIdx !== -1 ? stops[toIdx] : finalStop;
      routeCheck = {
        status: 'OK',
        validForBooking: true,
        fromStation: bStop.code,
        toStation: aStop.code,
        depTimeAtFrom: bStop.dep,
        boardingDayNumber: bStop.day,
        arrTimeAtTo: aStop.arr,
        arrivalDayNumber: aStop.day,
        message: `Valid route: Train ${trainNo} (${schedule.trainName}) departs ${bStop.code} at ${bStop.dep} (Day ${bStop.day}) and reaches ${aStop.code} at ${aStop.arr} (Day ${aStop.day}).`
      };

      if (bStop.dep && bStop.dep !== '--:--') {
        knownTrainsByNumber.set(trainNo, {
          trainNumber: trainNo,
          trainName: schedule.trainName,
          fromStation: bStop.code,
          toStation: aStop.code,
          depTime: bStop.dep,
          arrTime: aStop.arr,
          boardingDayNumber: bStop.day,
          variants: [
            {
              fromStation: bStop.code,
              toStation: aStop.code,
              depTime: bStop.dep,
              arrTime: aStop.arr,
              boardingDayNumber: bStop.day
            }
          ]
        });
      }
    }
  }

  const routeSuffix = fromCode || toCode ? ` (${fromCode || originStop.code}→${toCode || finalStop.code})` : '';
  return {
    trace: {
      label: `Route Check: ${trainNo}${routeSuffix}`,
      warn: isWarn
    },
    result: {
      ok: true,
      trainNumber: trainNo,
      trainName: schedule.trainName,
      originStation: `${originStop.code} (${originStop.name})`,
      destinationStation: `${finalStop.code} (${finalStop.name})`,
      totalHalts: stops.length,
      routeCheck,
      halts: stops.slice(0, 24)
    }
  };
}

function runToolCalculateBookingWindows(args) {
  const rawDate = String(args.boardingDate || '').trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : anyDateToIso(rawDate);
  const dayNum = Math.max(1, Math.min(6, Number(args.boardingDayNumber) || 1));
  const cls = String(args.travelClass || '3A')
    .trim()
    .toUpperCase();

  if (!iso) {
    return {
      trace: { label: 'Dual-Date Math (invalid date)', warn: true },
      result: { ok: false, error: 'Provide boardingDate in YYYY-MM-DD or DD/MM/YYYY format.' }
    };
  }

  let dual;
  if (window.VandeWatchdogUI && typeof window.VandeWatchdogUI.computeDualDate === 'function') {
    dual = window.VandeWatchdogUI.computeDualDate(iso, dayNum, cls);
  } else {
    const originDate = addDaysToIsoString(iso, -(dayNum - 1));
    const arpDate = addDaysToIsoString(originDate, -60);
    const isAC = AC_CLASSES_SET.has(cls);
    const todayIst = getTodayIstIsoString();
    const tomorrowIst = addDaysToIsoString(todayIst, 1);
    const arpOpenMs = Date.parse(`${arpDate}T08:00:00+05:30`);
    dual = {
      boardingDate: iso,
      boardingDayNumber: dayNum,
      isShifted: dayNum > 1,
      originDate,
      arpDate,
      isOutsideArp: Number.isFinite(arpOpenMs) && Date.now() < arpOpenMs,
      tatkalDate: addDaysToIsoString(originDate, -1),
      tatkalTime: isAC ? '10:00' : '11:00',
      isTatkalWindow: originDate === tomorrowIst
    };
  }

  return {
    trace: {
      label: `Dual-Date Math: ${iso} (Day ${dual.boardingDayNumber})`,
      warn: false
    },
    result: {
      ok: true,
      boardingDateIso: dual.boardingDate,
      boardingDateDdMmYyyy: isoToDdMmYyyy(dual.boardingDate),
      boardingDayNumber: dual.boardingDayNumber,
      isDateShifted: dual.isShifted,
      trainOriginDateIso: dual.originDate,
      trainOriginDateDdMmYyyy: isoToDdMmYyyy(dual.originDate),
      arp60DayOpenDateIso: dual.arpDate,
      arp60DayOpenDateDdMmYyyy: isoToDdMmYyyy(dual.arpDate),
      arpOpensAtIst: '08:00 IST',
      isCurrentlyOutside60DayArp: dual.isOutsideArp,
      tatkalOpenDateIso: dual.tatkalDate,
      tatkalOpenDateDdMmYyyy: isoToDdMmYyyy(dual.tatkalDate),
      tatkalOpensAtIst: `${dual.tatkalTime} IST`,
      isTatkalTomorrowWindow: dual.isTatkalWindow
    }
  };
}

async function runToolSearchDirectTrains(args) {
  const fromCodes = sanitizeCodeList(args.fromStationCodes);
  const toCodes = sanitizeCodeList(args.toStationCodes);
  const rawDate = String(args.travelDate || '').trim();
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : anyDateToIso(rawDate);

  const rr = await fetchSortedTrains(fromCodes, toCodes, isoDate);
  const routeLabel = `${fromCodes[0] || '?'}${fromCodes.length > 1 ? '+' : ''}→${toCodes[0] || '?'}${
    toCodes.length > 1 ? '+' : ''
  }`;

  if (!rr.ok) {
    return {
      trace: { label: `Train Search: ${routeLabel}`, warn: true },
      result: { ok: false, error: rr.error }
    };
  }

  turnSearchCache.directSearch = {
    rr,
    fromCodes,
    toCodes,
    isoDate
  };

  return {
    trace: {
      label: `Train Search: ${routeLabel} (${rr.trains.length})`,
      warn: rr.trains.length === 0
    },
    result: {
      ok: true,
      totalDirectTrains: rr.trains.length,
      checkedFromCodes: rr.checkedFromCodes,
      checkedToCodes: rr.checkedToCodes,
      travelDateIso: isoDate || null,
      trains: summarizeTrainsForContext(rr.trains)
    }
  };
}

async function runToolSearchConnectingTrains(args) {
  const src = String(args.fromStation || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const dst = String(args.toStation || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const rawDate = String(args.travelDate || '').trim();
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : anyDateToIso(rawDate);
  const hubs = sanitizeCodeList(args.hubs);

  const res = await fetchConnectingJourneys(src, dst, isoDate, hubs);
  if (!res.ok) {
    return {
      trace: { label: `1-Stop Search: ${src}→${dst}`, warn: true },
      result: { ok: false, error: res.error }
    };
  }

  turnSearchCache.connectingSearch = {
    res,
    src,
    dst,
    isoDate
  };

  return {
    trace: {
      label: `1-Stop Search: ${src}→${dst} (${res.connections.length})`,
      warn: res.connections.length === 0
    },
    result: {
      ok: true,
      count: res.connections.length,
      hubsChecked: res.hubsChecked,
      connections: res.connections.slice(0, 6).map((c) => ({
        hub: c.hub,
        layoverText: c.layoverText,
        bufferRating: c.bufferRating,
        totalDurationText: c.totalDurationText,
        leg1: {
          no: c.leg1.trainNumber,
          name: c.leg1.trainName,
          from: c.leg1.fromStation,
          to: c.leg1.toStation,
          dep: c.leg1.depTime,
          arr: c.leg1.arrTime,
          day: c.leg1.boardingDayNumber
        },
        leg2: {
          no: c.leg2.trainNumber,
          name: c.leg2.trainName,
          from: c.leg2.fromStation,
          to: c.leg2.toStation,
          dep: c.leg2.depTime,
          arr: c.leg2.arrTime,
          day: c.leg2.boardingDayNumber
        }
      }))
    }
  };
}

function runToolSaveFamilyNickname(args) {
  const nickname = String(args.nickname || '').trim().slice(0, 24);
  const masterName = String(args.masterName || '')
    .trim()
    .toUpperCase()
    .slice(0, 80);

  if (!nickname || !masterName) {
    return {
      trace: { label: 'Save Nickname (missing info)', warn: true },
      result: { ok: false, error: 'Both nickname and exact IRCTC Master List name are required.' }
    };
  }

  const idx = familyAliases.findIndex((a) => a.nickname.toLowerCase() === nickname.toLowerCase());
  if (idx !== -1) {
    familyAliases[idx] = { ...familyAliases[idx], nickname, masterName };
  } else {
    familyAliases.push({ id: `alias_${Date.now()}`, nickname, masterName });
  }

  if (typeof renderAliasesUI === 'function') renderAliasesUI();
  if (typeof sendToExtension === 'function') {
    sendToExtension({ action: 'SAVE_DATA', storagePatch: { familyAliases } });
  }

  return {
    trace: { label: `Saved Nickname: ${nickname} → ${masterName}`, warn: false },
    result: {
      ok: true,
      nickname,
      masterName,
      totalNicknames: familyAliases.length
    }
  };
}

async function executeAgentTool(toolName, args, onStatus) {
  try {
    if (toolName === 'inspect_train_schedule') {
      if (onStatus) onStatus(`🔧 Checking Train ${args.trainNumber || ''}...`);
      return await runToolInspectTrainSchedule(args);
    }
    if (toolName === 'calculate_booking_windows') {
      if (onStatus) onStatus('🔧 Calculating ARP & Tatkal dates...');
      return runToolCalculateBookingWindows(args);
    }
    if (toolName === 'search_direct_trains') {
      if (onStatus) onStatus('🔧 Searching live trains...');
      return await runToolSearchDirectTrains(args);
    }
    if (toolName === 'search_connecting_trains') {
      if (onStatus) onStatus('🔧 Scanning 1-stop junctions...');
      return await runToolSearchConnectingTrains(args);
    }
    if (toolName === 'save_family_nickname') {
      if (onStatus) onStatus(`🔧 Saving "${args.nickname || 'nickname'}"...`);
      return runToolSaveFamilyNickname(args);
    }

    return {
      trace: { label: `Unknown Tool: ${toolName}`, warn: true },
      result: { ok: false, error: `Unknown tool ${toolName}` }
    };
  } catch (err) {
    return {
      trace: { label: `${toolName} failed`, warn: true },
      result: { ok: false, error: err.message || 'Tool execution failed.' }
    };
  }
}

function loadLegIntoForm(leg, preferredClass) {
  const current = readFormAsPlan();
  let nextClass =
    (preferredClass && VALID_CLASSES.has(preferredClass) && preferredClass) ||
    (sessionRequestedClass && VALID_CLASSES.has(sessionRequestedClass) && sessionRequestedClass) ||
    current.travelClass;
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
      fromStation: leg.fromStation,
      toStation: leg.toStation,
      depTime: leg.depTime,
      boardingDayNumber: leg.boardingDayNumber || 1,
      forceAutoMode: true,
      silentAutoModeToast: false
    });
  }
}

// --- Instant 0ms Local Train Scorer (Highlights a Top Pick Immediately Before Background AI Finishes) ---
function pickBestTrainLocally(trains, requestedClass) {
  if (!Array.isArray(trains) || trains.length === 0) return '';
  const wantCls = String(requestedClass || '').trim().toUpperCase();
  let bestNo = '';
  let bestScore = -Infinity;

  for (const t of trains) {
    let score = 0;
    if (!t.isSpecial) score += 45;
    if (wantCls && Array.isArray(t.classes) && t.classes.length > 0) {
      score += t.classes.includes(wantCls) ? 35 : -30;
    }
    if (t.depMins >= 360 && t.depMins <= 1350) {
      score += 18; // 06:00 - 22:30 convenient boarding hours
    }
    if (t.durationMins > 0) {
      score -= t.durationMins / 30;
    }
    if (score > bestScore) {
      bestScore = score;
      bestNo = String(t.trainNumber || '').trim();
    }
  }
  return bestNo;
}

// --- Additive AI Advisor Helpers ---
function extractAdvisorFromParsed(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  const tip = typeof parsed.advisorTip === 'string' ? parsed.advisorTip.trim() : '';
  const verdict = typeof parsed.analystVerdict === 'string' ? parsed.analystVerdict.trim() : '';
  const topTrainNo =
    typeof parsed.recommendedTrainNumber === 'string' ? parsed.recommendedTrainNumber.trim() : '';
  const clarifyingQuestion =
    typeof parsed.clarifyingQuestion === 'string' ? parsed.clarifyingQuestion.trim() : '';
  const suggestedReplies = Array.isArray(parsed.suggestedReplies)
    ? parsed.suggestedReplies
        .map((s) => String(s || '').trim())
        .filter((s) => s.length > 0 && s.length <= 64)
        .slice(0, 4)
    : [];

  if (!tip && !verdict && !topTrainNo && !clarifyingQuestion && suggestedReplies.length === 0) {
    return null;
  }
  return {
    tip,
    clarifyingQuestion,
    suggestedReplies,
    topTrainNo,
    verdict
  };
}

function applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, listWrap, advisor, isAnalyzing = false) {
  if (!advisorHost || !clarifyHost || !chipsHost) return;

  advisorHost.replaceChildren();
  clarifyHost.replaceChildren();
  chipsHost.replaceChildren();

  const tip = (advisor && advisor.tip) || '';
  const verdict = (advisor && advisor.verdict) || '';
  const topTrainNo = String((advisor && advisor.topTrainNo) || '').trim();
  const question = (advisor && advisor.clarifyingQuestion) || '';
  const replies = (advisor && Array.isArray(advisor.suggestedReplies) && advisor.suggestedReplies) || [];

  let matchedCard = null;
  if (listWrap) {
    listWrap.querySelectorAll('.train-card').forEach((c) => {
      const isPick = Boolean(topTrainNo) && c.dataset.trainNumber === topTrainNo;
      c.classList.toggle('ai-recommended', isPick);
      const badge = c.querySelector('.ai-pick-badge');
      if (badge) badge.classList.toggle('hidden', !isPick);
      if (isPick) matchedCard = c;
    });
  }

  if (tip || verdict || isAnalyzing || (matchedCard && topTrainNo)) {
    const box = document.createElement('div');
    box.className = 'ai-advisor-box';

    const head = document.createElement('div');
    head.className = 'ai-advisor-head';

    const kicker = document.createElement('span');
    kicker.className = 'ai-advisor-kicker';
    kicker.textContent = verdict || topTrainNo ? '✨ AI Train & Quota Advisor' : '✨ AI Rail Advisor';
    head.appendChild(kicker);

    if (matchedCard && topTrainNo) {
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'ai-advisor-pick-btn';
      pickBtn.textContent = `✨ Select #${topTrainNo}`;
      pickBtn.title = `Load recommended train ${topTrainNo} into the booking form`;
      pickBtn.addEventListener('click', () => {
        const selBtn = matchedCard.querySelector('.train-select-primary');
        if (selBtn) selBtn.click();
      });
      head.appendChild(pickBtn);
    }

    box.appendChild(head);

    if (tip) {
      const tipEl = document.createElement('div');
      tipEl.className = 'ai-advisor-tip';
      tipEl.textContent = tip;
      box.appendChild(tipEl);
    }

    if (verdict) {
      const verdictEl = document.createElement('div');
      verdictEl.className = 'ai-advisor-verdict';
      verdictEl.textContent = verdict;
      box.appendChild(verdictEl);
    } else if (isAnalyzing) {
      const loadingEl = document.createElement('div');
      loadingEl.className = 'ai-advisor-verdict ai-advisor-loading';
      loadingEl.textContent = 'Comparing live departures, travel times, and Day-shift windows...';
      box.appendChild(loadingEl);
    }

    advisorHost.appendChild(box);
  }

  if (question) {
    const qBox = document.createElement('div');
    qBox.className = 'ai-clarify-box';
    qBox.textContent = `💬 ${question}`;
    clarifyHost.appendChild(qBox);
  }

  if (replies.length > 0) {
    const row = document.createElement('div');
    row.className = 'ai-reply-chips';
    for (const label of replies) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-reply-chip';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (aiSendBtn.disabled) return;
        aiPromptInput.value = label;
        handleUserPrompt();
      });
      row.appendChild(btn);
    }
    chipsHost.appendChild(row);
  }
}

// --- Chat Rendering: Tool Traces, Direct Trains, AI Advisor, Dual-Date Badges & 1-Stop Cards ---
function addChatBubble(role, text, trainPayload = null, options = {}) {
  const { persist = true, scroll = true } = options;

  if (role !== 'user') {
    removeThinkingBubble();
  }

  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;

  if (role === 'bot' && trainPayload && Array.isArray(trainPayload.toolTraces) && trainPayload.toolTraces.length > 0) {
    const traceRow = document.createElement('div');
    traceRow.className = 'ai-tool-traces';
    for (const tr of trainPayload.toolTraces) {
      if (!tr || !tr.label) continue;
      const pill = document.createElement('span');
      pill.className = `ai-tool-pill ${tr.warn ? 'warn' : ''}`.trim();
      pill.textContent = `🛠️ ${tr.label}`;
      traceRow.appendChild(pill);
    }
    if (traceRow.children.length > 0) div.appendChild(traceRow);
  }

  const textNode = document.createElement('div');
  textNode.textContent = text;
  div.appendChild(textNode);

  const advisorHost = document.createElement('div');
  const clarifyHost = document.createElement('div');
  const chipsHost = document.createElement('div');

  if (role === 'bot') {
    div.appendChild(advisorHost);
  }

  const requestedClass = ((trainPayload && trainPayload.requestedClass) || '').toUpperCase();
  let directListWrap = null;

  // 1. Direct Train Cards
  if (trainPayload && Array.isArray(trainPayload.trains) && trainPayload.trains.length > 0) {
    const hdr = document.createElement('div');
    hdr.className = 'train-list-header';
    hdr.textContent = `${trainPayload.trains.length} Direct Train(s) — Ascending by Departure`;
    div.appendChild(hdr);

    const listWrap = document.createElement('div');
    listWrap.className = 'train-cards';
    directListWrap = listWrap;

    for (const tr of trainPayload.trains) {
      const card = document.createElement('div');
      card.className = 'train-card';
      card.dataset.trainNumber = String(tr.trainNumber || '').trim();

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

      const aiPickTag = document.createElement('span');
      aiPickTag.className = 'ai-pick-badge hidden';
      aiPickTag.textContent = '★ AI Pick';
      titleRow.appendChild(aiPickTag);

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
            travelClass: requestedClass || sessionRequestedClass || current.travelClass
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
      selectBtn.className = 'btn-blue train-select-btn train-select-primary';
      selectBtn.textContent = 'Select';
      selectBtn.addEventListener('click', () => {
        listWrap.querySelectorAll('.train-card').forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');

        const current = readFormAsPlan();
        const preferred =
          (requestedClass && VALID_CLASSES.has(requestedClass) && requestedClass) ||
          (sessionRequestedClass && VALID_CLASSES.has(sessionRequestedClass) && sessionRequestedClass) ||
          '';
        let nextClass = preferred || current.travelClass;

        if (tr.classes && tr.classes.length > 0 && (!preferred || !tr.classes.includes(nextClass))) {
          if (preferred && tr.classes.includes(preferred)) {
            nextClass = preferred;
          } else if (!tr.classes.includes(nextClass) || !preferred) {
            const prefOrder = ['3A', '3E', '2A', 'CC', 'SL', '1A', 'EC', '2S'];
            nextClass = prefOrder.find((c) => tr.classes.includes(c)) || tr.classes[0];
          }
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

        let autoModeInfo = null;
        if (window.VandeWatchdogUI) {
          autoModeInfo = window.VandeWatchdogUI.setSelectedTrainMeta({
            trainNumber: tr.trainNumber,
            trainName: tr.trainName,
            fromStation: activeVariant.fromStation,
            toStation: activeVariant.toStation,
            depTime: activeVariant.depTime,
            boardingDayNumber: activeVariant.boardingDayNumber || 1,
            forceAutoMode: true,
            silentAutoModeToast: true
          });
        }

        const dayNote =
          Number(activeVariant.boardingDayNumber || 1) > 1
            ? ` (Day-${activeVariant.boardingDayNumber} shift!)`
            : '';
        const modeNote =
          autoModeInfo && autoModeInfo.opensToday
            ? autoModeInfo.mode === 'ARP'
              ? ' · Mode → ARP (opens 8 AM today)'
              : ' · Mode → NORMAL (past 8 AM)'
            : '';
        showToast(
          `Selected ${tr.trainNumber} (${activeVariant.fromStation} → ${activeVariant.toStation}, ${nextClass})${dayNote}${modeNote}`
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
              requestedClass: requestedClass || sessionRequestedClass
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
            requestedClass || sessionRequestedClass || readFormAsPlan().travelClass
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

  if (role === 'bot') {
    div.append(clarifyHost, chipsHost);
    if (trainPayload && trainPayload.advisor) {
      applyAdvisorUiState(
        advisorHost,
        clarifyHost,
        chipsHost,
        directListWrap,
        trainPayload.advisor,
        false
      );
    }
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

  const updateAdvisor = (nextAdvisor, isAnalyzing = false) => {
    applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, directListWrap, nextAdvisor, isAnalyzing);
    if (sessionEntry) {
      sessionEntry.trainPayload = {
        ...(sessionEntry.trainPayload || {}),
        advisor: nextAdvisor
      };
      saveChatSession();
    }
  };

  return { div, textNode, sessionEntry, updateAdvisor };
}

// --- Compact, Low-Latency Gemini Prompts ---
function buildSystemInstruction(hasActiveTools = false) {
  const dates = getIstDatesContext();
  const currentPlan = readFormAsPlan();
  const isFirstTurn = chatHistory.length === 0;

  const activeChatContext = {
    originCodes: lastFromCodes,
    destinationCodes: lastToCodes,
    classInChat: sessionRequestedClass || null,
    dateInChat: isFirstTurn ? null : currentPlan.travelDate || null
  };

  const compactSavedTrips = (savedTrips || []).slice(0, 12).map((t) => ({
    name: t.name,
    from: t.plan && t.plan.fromStation,
    to: t.plan && t.plan.toStation,
    train: t.plan && t.plan.trainNumber,
    cls: t.plan && t.plan.travelClass
  }));

  const formContextBlock = isFirstTurn
    ? `Unconfirmed Form Draft (DO NOT copy fields into a new chat unless user asks to edit current form): ${JSON.stringify(currentPlan)}`
    : `Current Dashboard Form: ${JSON.stringify(currentPlan)}`;

  const toolGuidance = hasActiveTools
    ? `Tool Rules:
- Call "inspect_train_schedule" when a 5-digit train number is mentioned to verify halts, direction, and Day-2/Day-3 shift. If WRONG_DIRECTION or NO_HALT, do NOT put that trainNumber in planUpdates; warn the user and call "search_direct_trains" if both stations are known.
- Call "calculate_booking_windows" for ARP/Tatkal opening date questions or Day-2/Day-3 shifts.
- Call "save_family_nickname" when asked to save/remember a family nickname.`
    : `Speed Note: Do NOT invent train numbers. Set "searchTrains": true when both origin and destination are known and no specific 5-digit trainNumber was selected, or "wantConnecting": true if 1-stop connecting trains are requested.`;

  return `You are Vande Sisters 3.1, a fast Indian Railways IRCTC AI Concierge.
IST Dates: Today=${dates.todayIst} | Tomorrow=${dates.tomorrowIst} | 60-Day ARP Cutoff=${dates.arp60DayIst}
Active Chat State: ${JSON.stringify(activeChatContext)}
Saved Family Nicknames: ${JSON.stringify(familyAliases || [])}
Saved Trips: ${JSON.stringify(compactSavedTrips)}
${formContextBlock}

${toolGuidance}

Rules:
1. Understand English, Hindi, Hinglish, voice audio (put verbatim speech in "transcript", else ""), or ticket/timetable images. Keep "reply" concise and helpful.
2. NEVER guess unstated stations or classes:
   - Missing origin -> "fromStationCodes": [], "fromStation": "", "searchTrains": false; ask in "clarifyingQuestion".
   - Missing destination -> "toStationCodes": [], "toStation": "", "searchTrains": false; ask in "clarifyingQuestion".
   - Only set "travelClass" in "planUpdates" if explicitly requested; otherwise "".
   - Set "isNewTrip": true for a brand-new trip request.
3. Multi-terminal cities — include primary express terminals and leave "fromStation"/"toStation" as "" in "planUpdates":
   - Mumbai: ["CSMT","MMCT","LTT","BDTS","PNVL","BVI"]
   - Delhi: ["NDLS","NZM","ANVT","DEE","DLI"]
   - Kolkata: ["HWH","SDAH","KOAA"]
   - Bengaluru: ["SBC","YPR","SMVB"]
   - Chennai: ["MAS","MS"]
   - Hyderabad: ["SC","HYB","KCG"]
   - Single-station city/named terminal (e.g. Jaipur -> ["JP"], Pune -> ["PUNE"], Dhaulpur -> ["DHO"]): pass 1-element array and set that code in "planUpdates".
4. When both stations are known, include 2-3 intermediate junction codes in "suggestedHubs".
5. If user selects a train from lastShownTrains (or verified train), set "trainNumber", single "fromStation", single "toStation" in "planUpdates" and "searchTrains": false.
6. Allowed "planUpdates" fields (include ONLY changed/stated fields):
   mode ("NORMAL"|"ARP"), quota ("GENERAL"|"TATKAL"|"PREMIUM TATKAL"|"LADIES"|"LOWER BERTH/SR.CITIZEN"), travelDate ("DD/MM/YYYY"), fromStation, toStation, trainNumber, travelClass ("SL"|"3E"|"3A"|"2A"|"1A"|"CC"|"EC"|"2S"|""), backupClass, paymentMethod ("QR_SCAN"|"CREDIT_CARD"|"NETBANKING"|"E_WALLET"), netbankingBank, foodPreference ("WANT_FOOD"|"NO_FOOD"), reservationChoice ("", "Book, only if all berths are allotted in same coach.", "Book, only if at least 1 lower berth is allotted.", "Book, only if 2 lower berths are allotted."), passengers ([{ "name": "UPPERCASE NAME", "age": "", "gender": "", "berth": "" }]).

Return ONLY valid JSON:
{"transcript":"","reply":"","advisorTip":"","recommendedTrainNumber":"","analystVerdict":"","clarifyingQuestion":"","suggestedReplies":[],"isNewTrip":false,"applyToForm":true,"searchTrains":false,"wantConnecting":false,"fromStationCodes":[],"toStationCodes":[],"suggestedHubs":[],"planUpdates":{}}`;
}

function buildTrainAnalystInstruction() {
  const dates = getIstDatesContext();
  return `You are Vande Sisters 3.1's Live Train Analyst (Today IST: ${dates.todayIst}, 60-Day ARP cutoff: ${dates.arp60DayIst}).
Compare the live trains for the user's request:
1. Pick "topTrainNo" (exact trainNumber from list) honoring any time/train preference in userRequest, fast duration, convenient hours, class match, and regular daily/superfast reliability over 0xxxx Special trains.
2. Write "verdict" (max 2 short sentences): name top pick with dep/arr & duration, why it wins, and warn if day > 1 (Day-2/Day-3 shift means ARP/Tatkal open 1-2 days earlier).
3. Add 2-3 short 1-tap follow-ups (max 6 words each) in "suggestedReplies".
Return ONLY valid JSON: {"topTrainNo":"","verdict":"","suggestedReplies":[]}`;
}

function extractJsonObject(rawText) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const asValidObj = (val) => (val && typeof val === 'object' && !Array.isArray(val) ? val : null);

  try {
    const direct = asValidObj(JSON.parse(trimmed));
    if (direct) return direct;
  } catch (_) {}

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const openFence = !fenced ? trimmed.match(/```(?:json)?\s*(\{[\s\S]*)$/i) : null;
  const source =
    fenced && fenced[1]
      ? fenced[1].trim()
      : openFence && openFence[1]
      ? openFence[1].trim()
      : trimmed;

  if (source !== trimmed) {
    try {
      const fromFence = asValidObj(JSON.parse(source));
      if (fromFence) return fromFence;
    } catch (_) {}
  }

  const start = source.indexOf('{');
  if (start === -1) return null;

  const chars = [];
  const stack = [];
  let inString = false;
  let escaped = false;

  for (let i = start; i < source.length; i++) {
    const ch = source[i];

    if (inString) {
      if (escaped) {
        escaped = false;
        chars.push(ch);
      } else if (ch === '\\') {
        escaped = true;
        chars.push(ch);
      } else if (ch === '"') {
        inString = false;
        chars.push(ch);
      } else if (ch === '\n') {
        chars.push('\\n');
      } else if (ch === '\r') {
        chars.push('\\r');
      } else if (ch === '\t') {
        chars.push('\\t');
      } else {
        chars.push(ch);
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      chars.push(ch);
      continue;
    }

    if (ch === '{') {
      stack.push('}');
      chars.push(ch);
    } else if (ch === '[') {
      stack.push(']');
      chars.push(ch);
    } else if (ch === '}' || ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
        chars.push(ch);
        if (stack.length === 0) break;
      } else if (
        ch === '}' &&
        stack.length >= 2 &&
        stack[stack.length - 1] === ']' &&
        stack[stack.length - 2] === '}'
      ) {
        const rest = source.slice(i + 1).trimStart();
        if (!rest.startsWith(']')) {
          chars.push(']');
          stack.pop();
          stack.pop();
          chars.push('}');
          if (stack.length === 0) break;
        }
      }
    } else {
      chars.push(ch);
    }
  }

  if (inString) {
    if (escaped) chars.push('\\');
    chars.push('"');
  }
  while (stack.length > 0) {
    chars.push(stack.pop());
  }

  const candidate = chars.join('');
  for (const attempt of [candidate, candidate.replace(/,\s*([}\]])/g, '$1')]) {
    try {
      const obj = asValidObj(JSON.parse(attempt));
      if (obj) return obj;
    } catch (_) {}
  }

  return null;
}

function salvageBrokenJsonPayload(rawText) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const looksLikeSchemaJson =
    /^(?:```(?:json)?\s*)?\{/i.test(trimmed) ||
    /"(?:reply|planUpdates|searchTrains|fromStationCodes)"\s*:/.test(trimmed);

  if (!looksLikeSchemaJson) return null;

  const replyMatch = trimmed.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)"/);
  let cleanReply = 'I processed your trip request — please check the form or try once more.';
  if (replyMatch && replyMatch[1]) {
    try {
      cleanReply = JSON.parse(`"${replyMatch[1]}"`);
    } catch (_) {
      cleanReply = replyMatch[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
  }

  return {
    transcript: '',
    reply: cleanReply,
    applyToForm: false,
    searchTrains: false
  };
}

function mergeAndApplyAiUpdates(
  updates,
  fromCodes = [],
  toCodes = [],
  clearTrainIfRouteChanged = true,
  treatAsNewTrip = false
) {
  const safeUpdates = updates && typeof updates === 'object' ? updates : {};
  const current = readFormAsPlan();
  const merged = { ...current };

  if (treatAsNewTrip) {
    merged.mode = 'NORMAL';
    merged.quota = 'GENERAL';
    merged.fromStation = '';
    merged.toStation = '';
    merged.travelDate = '';
    merged.trainNumber = '';
    merged.travelClass = 'SL';
    merged.backupClass = '';
  }

  if (safeUpdates.mode && VALID_MODES.has(String(safeUpdates.mode).toUpperCase())) {
    merged.mode = String(safeUpdates.mode).toUpperCase();
  }
  if (safeUpdates.quota && VALID_QUOTAS.has(String(safeUpdates.quota).toUpperCase())) {
    merged.quota = String(safeUpdates.quota).toUpperCase();
  }

  const prevFrom = current.fromStation;
  const prevTo = current.toStation;

  if (fromCodes.length > 1) {
    merged.fromStation = '';
  } else if (fromCodes.length === 1) {
    merged.fromStation = fromCodes[0];
  } else if (!treatAsNewTrip && typeof safeUpdates.fromStation === 'string' && safeUpdates.fromStation.trim()) {
    merged.fromStation = safeUpdates.fromStation.trim().toUpperCase();
  }

  if (toCodes.length > 1) {
    merged.toStation = '';
  } else if (toCodes.length === 1) {
    merged.toStation = toCodes[0];
  } else if (!treatAsNewTrip && typeof safeUpdates.toStation === 'string' && safeUpdates.toStation.trim()) {
    merged.toStation = safeUpdates.toStation.trim().toUpperCase();
  }

  const routeChanged =
    merged.fromStation !== prevFrom ||
    merged.toStation !== prevTo ||
    fromCodes.length > 1 ||
    toCodes.length > 1;

  if (typeof safeUpdates.trainNumber === 'string' && safeUpdates.trainNumber.trim()) {
    merged.trainNumber = safeUpdates.trainNumber.trim();
  } else if (treatAsNewTrip || (routeChanged && clearTrainIfRouteChanged)) {
    merged.trainNumber = '';
  }

  if (typeof safeUpdates.travelDate === 'string' && safeUpdates.travelDate.trim()) {
    const iso = anyDateToIso(safeUpdates.travelDate.trim());
    if (iso) merged.travelDate = isoToDdMmYyyy(iso);
  }

  if (safeUpdates.travelClass && VALID_CLASSES.has(String(safeUpdates.travelClass).toUpperCase())) {
    const explicitCls = String(safeUpdates.travelClass).toUpperCase();
    merged.travelClass = explicitCls;
    sessionRequestedClass = explicitCls;
  } else if (treatAsNewTrip) {
    sessionRequestedClass = '';
  }

  if (typeof safeUpdates.backupClass === 'string') {
    const bk = safeUpdates.backupClass.trim().toUpperCase();
    merged.backupClass = VALID_CLASSES.has(bk) ? bk : '';
  }

  if (safeUpdates.paymentMethod && VALID_PAYMENTS.has(String(safeUpdates.paymentMethod).toUpperCase())) {
    merged.paymentMethod = String(safeUpdates.paymentMethod).toUpperCase();
  }
  if (typeof safeUpdates.netbankingBank === 'string') {
    merged.netbankingBank = VALID_BANKS.has(safeUpdates.netbankingBank) ? safeUpdates.netbankingBank : '';
  }
  if (safeUpdates.foodPreference && VALID_FOOD.has(String(safeUpdates.foodPreference).toUpperCase())) {
    merged.foodPreference = String(safeUpdates.foodPreference).toUpperCase();
  }
  if (typeof safeUpdates.reservationChoice === 'string') {
    merged.reservationChoice = safeUpdates.reservationChoice;
  }

  if (Array.isArray(safeUpdates.passengers) && safeUpdates.passengers.length > 0) {
    const cleaned = safeUpdates.passengers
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

  if (merged.trainNumber && window.VandeWatchdogUI) {
    if (knownTrainsByNumber.has(merged.trainNumber)) {
      const known = knownTrainsByNumber.get(merged.trainNumber);
      const variants = Array.isArray(known.variants) ? known.variants : [];
      const matchedVariant =
        variants.find(
          (v) =>
            (!merged.fromStation || v.fromStation === merged.fromStation) &&
            (!merged.toStation || v.toStation === merged.toStation)
        ) || known;

      window.VandeWatchdogUI.setSelectedTrainMeta({
        trainNumber: known.trainNumber,
        trainName: known.trainName,
        fromStation: matchedVariant.fromStation || merged.fromStation,
        toStation: matchedVariant.toStation || merged.toStation,
        depTime: matchedVariant.depTime,
        boardingDayNumber: matchedVariant.boardingDayNumber || 1,
        forceAutoMode: true,
        silentAutoModeToast: false
      });
    } else if (typeof window.VandeWatchdogUI.syncMetaFromFormTrain === 'function') {
      window.VandeWatchdogUI.syncMetaFromFormTrain(true);
    }
  }

  return merged;
}

// --- Sticky Healthy Model Ordering & Zero-Thinking Low-Latency Caller ---
function getOrderedModelIndices() {
  const now = Date.now();
  const healthy = [];
  const cooling = [];
  const total = FREE_GEMINI_MODELS.length;

  for (let offset = 0; offset < total; offset++) {
    const idx = (preferredModelIdx + offset) % total;
    const model = FREE_GEMINI_MODELS[idx];
    const until = modelCooldownUntil.get(model) || 0;
    if (until > now) cooling.push(idx);
    else healthy.push(idx);
  }

  return [...healthy, ...cooling];
}

function markModelHealthy(idx) {
  preferredModelIdx = idx;
  modelCooldownUntil.delete(FREE_GEMINI_MODELS[idx]);
}

function markModelCoolingDown(modelName) {
  modelCooldownUntil.set(modelName, Date.now() + MODEL_COOLDOWN_MS);
}

async function callGeminiRaw(apiKey, modelName, contents, options = {}) {
  const {
    systemInstructionText = buildSystemInstruction(false),
    tools = null,
    toolMode = 'AUTO',
    jsonMode = true,
    maxOutputTokens = 750,
    timeoutMs = TEXT_CALL_TIMEOUT_MS,
    disableThinking = true
  } = options;

  const generationConfig = {
    temperature: 0.1,
    maxOutputTokens
  };

  if (jsonMode && (!tools || tools.length === 0)) {
    generationConfig.responseMimeType = 'application/json';
  }
  if (disableThinking && !noThinkingConfigModels.has(modelName)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const payload = {
    systemInstruction: {
      parts: [{ text: systemInstructionText }]
    },
    contents,
    generationConfig
  };

  if (Array.isArray(tools) && tools.length > 0) {
    payload.tools = tools;
    payload.toolConfig = {
      functionCallingConfig: {
        mode: toolMode
      }
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let resp;
  try {
    if (IS_LOCAL_DEV) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } else {
      resp = await fetch('/api/gemini', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-family-passcode': getFamilyPasscode()
        },
        body: JSON.stringify({ model: modelName, ...payload }),
        signal: controller.signal
      });
    }
  } catch (fetchErr) {
    clearTimeout(timer);
    if (fetchErr && fetchErr.name === 'AbortError') {
      const timeoutErr = new Error(`${modelName} timed out after ${Math.round(timeoutMs / 1000)}s`);
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw fetchErr;
  }
  clearTimeout(timer);

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (!IS_LOCAL_DEV && resp.status === 401) {
      clearFamilyPasscode();
      showPasscodeGate('Session locked. Please enter your family passcode.');
    }
    const msg = (data && data.error && data.error.message) || `HTTP ${resp.status}`;

    // Instant retry on same model if thinkingConfig isn't supported by that model
    if (
      resp.status === 400 &&
      disableThinking &&
      !noThinkingConfigModels.has(modelName) &&
      /thinking|budget|unknown name/i.test(msg)
    ) {
      noThinkingConfigModels.add(modelName);
      return callGeminiRaw(apiKey, modelName, contents, { ...options, disableThinking: false });
    }

    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }

  return data;
}

function extractTextFromCandidateData(data) {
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

async function callGeminiModel(apiKey, modelName, contents, customSystemInstruction = null, extraOpts = {}) {
  const data = await callGeminiRaw(apiKey, modelName, contents, {
    systemInstructionText: customSystemInstruction || buildSystemInstruction(false),
    tools: null,
    jsonMode: true,
    ...extraOpts
  });
  return extractTextFromCandidateData(data);
}

async function callGeminiWithFallback(
  apiKey,
  contents,
  customSystemInstruction = null,
  quietRetry = false,
  extraOpts = {}
) {
  let lastErr = null;
  const order = getOrderedModelIndices();

  for (let step = 0; step < order.length; step++) {
    const idx = order[step];
    const model = FREE_GEMINI_MODELS[idx];
    try {
      if (step > 0 && !quietRetry) {
        aiSendBtn.textContent = `Switching model (${step + 1}/${order.length})...`;
        updateThinkingBubble('⚡ Switching to fastest available AI model...');
      }
      const rawText = await callGeminiModel(apiKey, model, contents, customSystemInstruction, extraOpts);
      markModelHealthy(idx);
      activeModelBadge.textContent = model;
      return rawText;
    } catch (err) {
      lastErr = err;
      if (err.status === 401 || err.status === 403) {
        throw err;
      }
      markModelCoolingDown(model);
      const retryable =
        [400, 404, 429, 500, 502, 503, 504].includes(err.status) ||
        /high demand|overloaded|unavailable|quota|not found|not supported|deprecated|timed out/i.test(err.message);

      if (retryable && step < order.length - 1) {
        await new Promise((r) => setTimeout(r, 80));
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error('All free Gemini models are temporarily busy. Please try again in a moment.');
}

async function runAgentLoopForSingleModel(apiKey, modelName, initialContents, activeTools, timeoutMs, onStatus) {
  const workingContents = [...initialContents];
  const toolTraces = [];
  const sysText = buildSystemInstruction(true);

  for (let step = 0; step <= MAX_AGENT_TOOL_STEPS; step++) {
    const forceFinalAnswer = step === MAX_AGENT_TOOL_STEPS;
    const data = await callGeminiRaw(apiKey, modelName, workingContents, {
      systemInstructionText: sysText,
      tools: forceFinalAnswer ? null : activeTools,
      toolMode: forceFinalAnswer ? 'NONE' : 'AUTO',
      jsonMode: forceFinalAnswer,
      timeoutMs
    });

    const candidateContent =
      data && data.candidates && data.candidates[0] && data.candidates[0].content;
    const parts = Array.isArray(candidateContent && candidateContent.parts)
      ? candidateContent.parts
      : [];
    const fnCallParts = parts.filter((p) => p && p.functionCall && p.functionCall.name);

    if (fnCallParts.length === 0 || forceFinalAnswer) {
      return {
        rawText: extractTextFromCandidateData(data),
        toolTraces
      };
    }

    workingContents.push(candidateContent);

    const outcomes = await Promise.all(
      fnCallParts.map((part) => {
        const fc = part.functionCall;
        const args = fc.args && typeof fc.args === 'object' ? fc.args : {};
        return executeAgentTool(fc.name, args, onStatus).then((outcome) => ({ name: fc.name, outcome }));
      })
    );

    const responseParts = [];
    for (const { name, outcome } of outcomes) {
      if (outcome && outcome.trace) toolTraces.push(outcome.trace);
      responseParts.push({
        functionResponse: {
          name,
          response: (outcome && outcome.result) || { ok: false, error: 'Empty tool response' }
        }
      });
    }

    workingContents.push({
      role: 'user',
      parts: responseParts
    });

    if (onStatus) onStatus('Finalizing answer...');
  }

  return { rawText: '', toolTraces };
}

async function callGeminiSmart(apiKey, contents, activeTools, hasMedia, onStatus) {
  const timeoutMs = hasMedia ? MEDIA_CALL_TIMEOUT_MS : TEXT_CALL_TIMEOUT_MS;

  // Fast Path: 1-shot strict JSON mode when no pre-reply tool calls are needed
  if (!activeTools || activeTools.length === 0) {
    const rawText = await callGeminiWithFallback(apiKey, contents, buildSystemInstruction(false), false, {
      timeoutMs,
      maxOutputTokens: 700
    });
    return { rawText, toolTraces: [] };
  }

  let lastErr = null;
  const order = getOrderedModelIndices();

  for (let step = 0; step < order.length; step++) {
    const idx = order[step];
    const model = FREE_GEMINI_MODELS[idx];
    try {
      if (step > 0 && onStatus) {
        onStatus(`Switching model (${step + 1}/${order.length})...`);
      }
      const res = await runAgentLoopForSingleModel(apiKey, model, contents, activeTools, timeoutMs, onStatus);
      markModelHealthy(idx);
      activeModelBadge.textContent = model;
      return res;
    } catch (err) {
      lastErr = err;
      if (err.status === 401 || err.status === 403) {
        throw err;
      }
      markModelCoolingDown(model);
      const retryable =
        [400, 404, 429, 500, 502, 503, 504].includes(err.status) ||
        /high demand|overloaded|unavailable|quota|not found|not supported|deprecated|tool|function|timed out/i.test(
          err.message
        );

      if (retryable && step < order.length - 1) {
        await new Promise((r) => setTimeout(r, 80));
        continue;
      }
      break;
    }
  }

  if (lastErr && (lastErr.status === 401 || lastErr.status === 403)) {
    throw lastErr;
  }
  const fallbackRaw = await callGeminiWithFallback(apiKey, contents, buildSystemInstruction(false), false, {
    timeoutMs
  });
  return { rawText: fallbackRaw, toolTraces: [] };
}

function summarizeTrainsForContext(trains) {
  return (trains || []).slice(0, 10).map((t) => ({
    no: t.trainNumber,
    name: t.trainName,
    from: t.fromStation,
    to: t.toStation,
    dep: t.depTime,
    arr: t.arrTime,
    dur: t.duration,
    day: t.boardingDayNumber || 1,
    special: Boolean(t.isSpecial),
    classes: t.classes || []
  }));
}

function buildCompactHistorySnapshot(parsed, toolTraces) {
  const compact = {
    reply: parsed.reply || '',
    fromStationCodes: parsed.fromStationCodes || [],
    toStationCodes: parsed.toStationCodes || [],
    planUpdates: parsed.planUpdates || {}
  };
  if (parsed.recommendedTrainNumber) compact.recommendedTrainNumber = parsed.recommendedTrainNumber;
  if (toolTraces && toolTraces.length > 0) compact.toolsUsed = toolTraces.map((t) => t.label);
  return compact;
}

function attachSearchContextToLastModelTurn(compactTrains, analystResult = null) {
  for (let i = chatHistory.length - 1; i >= 0; i--) {
    if (chatHistory[i].role === 'model' && chatHistory[i].parts && chatHistory[i].parts[0]) {
      try {
        const obj = JSON.parse(chatHistory[i].parts[0].text || '{}');
        obj.lastShownTrains = compactTrains;
        if (analystResult) {
          obj.analystPick = analystResult.topTrainNo || '';
          obj.analystVerdict = analystResult.verdict || '';
        }
        chatHistory[i].parts[0].text = JSON.stringify(obj);
        saveChatSession();
      } catch (_) {}
      break;
    }
  }
}

async function analyzeTrainsWithGemini(
  geminiKey,
  userRequest,
  plan,
  explicitClass,
  trains,
  baseAdvisor,
  bubbleHandle,
  seq
) {
  const compact = summarizeTrainsForContext(trains);
  attachSearchContextToLastModelTurn(compact, baseAdvisor);

  if (trains.length < 2) return;

  if (baseAdvisor && baseAdvisor.verdict && baseAdvisor.topTrainNo) {
    bubbleHandle.updateAdvisor(baseAdvisor, false);
    return;
  }

  // Highlight an instant 0ms local pick right away while the 2-sentence verdict generates
  const instantPickNo = (baseAdvisor && baseAdvisor.topTrainNo) || pickBestTrainLocally(trains, explicitClass);
  const interimAdvisor = {
    ...(baseAdvisor || {}),
    topTrainNo: instantPickNo
  };
  bubbleHandle.updateAdvisor(interimAdvisor, true);

  try {
    const promptPayload = {
      userRequest,
      requestedClass: explicitClass || 'NONE_SPECIFIED',
      travelDate: plan.travelDate,
      quota: plan.quota,
      trains: compact
    };
    const raw = await callGeminiWithFallback(
      geminiKey,
      [{ role: 'user', parts: [{ text: JSON.stringify(promptPayload) }] }],
      buildTrainAnalystInstruction(),
      true,
      { maxOutputTokens: 280, timeoutMs: 7000 }
    );
    if (seq !== activeAnalysisSeq) return;

    const analysis = extractJsonObject(raw);
    if (!analysis || !analysis.verdict) {
      bubbleHandle.updateAdvisor(interimAdvisor, false);
      return;
    }

    const nextReplies =
      Array.isArray(analysis.suggestedReplies) && analysis.suggestedReplies.length > 0
        ? analysis.suggestedReplies
            .map((s) => String(s || '').trim())
            .filter((s) => s.length > 0 && s.length <= 64)
            .slice(0, 4)
        : (baseAdvisor && baseAdvisor.suggestedReplies) || [];

    const mergedAdvisor = {
      tip: (baseAdvisor && baseAdvisor.tip) || '',
      clarifyingQuestion: (baseAdvisor && baseAdvisor.clarifyingQuestion) || '',
      suggestedReplies: nextReplies,
      topTrainNo: String(analysis.topTrainNo || instantPickNo || '').trim(),
      verdict: String(analysis.verdict || '').trim()
    };

    bubbleHandle.updateAdvisor(mergedAdvisor, false);
    attachSearchContextToLastModelTurn(compact, mergedAdvisor);
  } catch (_) {
    if (seq === activeAnalysisSeq) {
      bubbleHandle.updateAdvisor(interimAdvisor, false);
    }
  }
}

async function runGeminiAndHandleResponse(userParts, displayMsg, isVoice = false, rawPromptText = '', hasImage = false) {
  const geminiKey = IS_LOCAL_DEV ? getGeminiKey() : '';
  const isFirstChatTurn = chatHistory.length === 0;
  const prevRouteWasIncomplete = lastFromCodes.length === 0 || lastToCodes.length === 0;

  turnSearchCache = { directSearch: null, connectingSearch: null };

  // Pre-fetch any 5-digit train schedule concurrently while Gemini is thinking
  if (rawPromptText) {
    warmTrainSchedulesInBackground(rawPromptText);
  }

  const activeTools = selectToolsForTurn(rawPromptText, hasImage, isVoice);
  const hasMedia = Boolean(isVoice || hasImage);

  const userBubble = addChatBubble('user', displayMsg);
  showThinkingBubble(isVoice ? '🎤 Transcribing & planning...' : '✨ Thinking...');

  const nextContents = [...chatHistory.slice(-6), { role: 'user', parts: userParts }];
  const myAnalysisSeq = ++activeAnalysisSeq;

  aiSendBtn.disabled = true;
  aiMicBtn.disabled = true;
  aiSendBtn.textContent = isVoice ? 'Listening...' : 'Thinking...';

  try {
    const agentOut = await callGeminiSmart(geminiKey, nextContents, activeTools, hasMedia, (statusText) => {
      aiSendBtn.textContent = statusText;
      updateThinkingBubble(statusText);
    });
    const rawJsonText = agentOut.rawText;
    const toolTraces = Array.isArray(agentOut.toolTraces) ? agentOut.toolTraces : [];
    let parsed = extractJsonObject(rawJsonText);

    if (!parsed && rawJsonText && rawJsonText.trim()) {
      const salvaged = salvageBrokenJsonPayload(rawJsonText);
      if (salvaged) {
        try {
          const strictRaw = await callGeminiWithFallback(geminiKey, nextContents, null, true, {
            maxOutputTokens: 700,
            timeoutMs: 7000
          });
          parsed = extractJsonObject(strictRaw);
        } catch (_) {}
        if (!parsed) parsed = salvaged;
      } else {
        parsed = {
          transcript: '',
          reply: rawJsonText.trim(),
          applyToForm: false,
          searchTrains: false
        };
      }
    }

    if (!parsed) {
      if (isVoice && userBubble && userBubble.textNode) {
        userBubble.textNode.textContent = '🎤 Voice request';
        if (userBubble.sessionEntry) userBubble.sessionEntry.text = '🎤 Voice request';
        saveChatSession();
      }
      addChatBubble(
        'bot',
        'I processed that — please check the form.',
        toolTraces.length > 0 ? { toolTraces } : null
      );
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

    const historySnapshot = buildCompactHistorySnapshot(parsed, toolTraces);
    chatHistory.push({ role: 'user', parts: [{ text: effectiveUserText }] });
    chatHistory.push({ role: 'model', parts: [{ text: JSON.stringify(historySnapshot) }] });

    const advisor = extractAdvisorFromParsed(parsed);
    const updates = parsed.planUpdates || {};
    let fromCodes = sanitizeCodeList(parsed.fromStationCodes, updates.fromStation);
    let toCodes = sanitizeCodeList(parsed.toStationCodes, updates.toStation);
    const suggestedHubs = sanitizeCodeList(parsed.suggestedHubs);
    const wantConnecting = Boolean(parsed.wantConnecting);

    if (fromCodes.length === 0 && turnSearchCache.directSearch) {
      fromCodes = turnSearchCache.directSearch.fromCodes;
    }
    if (toCodes.length === 0 && turnSearchCache.directSearch) {
      toCodes = turnSearchCache.directSearch.toCodes;
    }

    const hasAnyRouteOrDateInput =
      fromCodes.length > 0 ||
      toCodes.length > 0 ||
      Boolean(updates.travelDate && String(updates.travelDate).trim()) ||
      Boolean(updates.trainNumber && String(updates.trainNumber).trim());

    const treatAsNewTrip =
      (isFirstChatTurn && hasAnyRouteOrDateInput) ||
      (Boolean(parsed.isNewTrip) && !prevRouteWasIncomplete && hasAnyRouteOrDateInput);

    if (treatAsNewTrip) {
      lastFromCodes = [];
      lastToCodes = [];
    }

    let latestPlan = readFormAsPlan();
    if (parsed.applyToForm !== false) {
      latestPlan = mergeAndApplyAiUpdates(
        updates,
        fromCodes,
        toCodes,
        Boolean(parsed.searchTrains),
        treatAsNewTrip
      );
    }

    if (fromCodes.length > 0) {
      lastFromCodes = fromCodes;
    } else if (!treatAsNewTrip) {
      fromCodes =
        lastFromCodes.length > 0
          ? lastFromCodes
          : latestPlan.fromStation
          ? [latestPlan.fromStation]
          : [];
    }

    if (toCodes.length > 0) {
      lastToCodes = toCodes;
    } else if (!treatAsNewTrip) {
      toCodes =
        lastToCodes.length > 0
          ? lastToCodes
          : latestPlan.toStation
          ? [latestPlan.toStation]
          : [];
    }

    saveChatSession();

    const isoDate = anyDateToIso(latestPlan.travelDate);

    // Explicit 1-Stop Connecting Journey request
    if (
      (wantConnecting || turnSearchCache.connectingSearch) &&
      fromCodes.length > 0 &&
      toCodes.length > 0 &&
      isoDate
    ) {
      aiSendBtn.textContent = 'Finding connections...';
      updateThinkingBubble('🔀 Scanning 1-stop junction transfers...');
      const connRes =
        turnSearchCache.connectingSearch &&
        turnSearchCache.connectingSearch.src === fromCodes[0] &&
        turnSearchCache.connectingSearch.dst === toCodes[0]
          ? turnSearchCache.connectingSearch.res
          : await fetchConnectingJourneys(fromCodes[0], toCodes[0], isoDate, suggestedHubs);

      if (!connRes.ok) {
        addChatBubble(
          'bot',
          `${parsed.reply || 'Updated details on the right.'}\n\nNote: ${connRes.error}`,
          advisor || toolTraces.length > 0 ? { advisor, toolTraces } : null
        );
        return;
      }
      if (connRes.connections.length === 0) {
        addChatBubble(
          'bot',
          `${parsed.reply || ''} Checked hubs [${connRes.hubsChecked.join(', ')}] for ${fromCodes[0]} → ${toCodes[0]} on ${latestPlan.travelDate}, with no 90m–6h transfers found.`,
          advisor || toolTraces.length > 0 ? { advisor, toolTraces } : null
        );
        return;
      }
      addChatBubble(
        'bot',
        parsed.reply ||
          `Found ${connRes.connections.length} connecting option(s) for ${fromCodes[0]} → ${toCodes[0]}:`,
        {
          connections: connRes.connections,
          hubsChecked: connRes.hubsChecked,
          requestedClass: sessionRequestedClass,
          advisor,
          toolTraces
        }
      );
      showToast(`Found ${connRes.connections.length} 1-stop connecting option(s)!`);
      return;
    }

    const completedPendingRoute =
      !isFirstChatTurn &&
      prevRouteWasIncomplete &&
      fromCodes.length > 0 &&
      toCodes.length > 0 &&
      !latestPlan.trainNumber;

    const shouldFetchTrains =
      fromCodes.length > 0 &&
      toCodes.length > 0 &&
      (Boolean(parsed.searchTrains) ||
        completedPendingRoute ||
        Boolean(turnSearchCache.directSearch && !latestPlan.trainNumber));

    if (!shouldFetchTrains) {
      addChatBubble(
        'bot',
        parsed.reply || 'Updated your trip details.',
        advisor || toolTraces.length > 0 ? { advisor, toolTraces } : null
      );
      showToast('Processed request!');
      return;
    }

    aiSendBtn.textContent = 'Finding trains...';
    updateThinkingBubble('🚄 Loading live direct trains...');

    try {
      const rr =
        turnSearchCache.directSearch && turnSearchCache.directSearch.rr && turnSearchCache.directSearch.rr.ok
          ? turnSearchCache.directSearch.rr
          : await fetchSortedTrains(fromCodes, toCodes, isoDate);

      if (!rr.ok) {
        if (rr.missingKey && IS_LOCAL_DEV) apiKeyPanel.classList.remove('hidden');
        addChatBubble(
          'bot',
          `${parsed.reply || 'Details filled on the right.'}\n\nNote: ${rr.error}`,
          advisor || toolTraces.length > 0 ? { advisor, toolTraces } : null
        );
        return;
      }

      if (rr.trains.length === 0) {
        if (isoDate && !IS_LOCAL_DEV) {
          aiSendBtn.textContent = 'Checking 1-stop hubs...';
          updateThinkingBubble('🔀 No direct trains — checking 1-stop junctions...');
          const connRes = await fetchConnectingJourneys(fromCodes[0], toCodes[0], isoDate, suggestedHubs);
          if (connRes.ok && connRes.connections.length > 0) {
            addChatBubble(
              'bot',
              `No direct trains found between [${rr.checkedFromCodes.join(', ')}] and [${rr.checkedToCodes.join(', ')}] on ${latestPlan.travelDate}. Here are the best 1-stop connecting routes:`,
              {
                connections: connRes.connections,
                hubsChecked: connRes.hubsChecked,
                requestedClass: sessionRequestedClass,
                advisor,
                toolTraces
              }
            );
            showToast(`No direct trains — found ${connRes.connections.length} connecting route(s)!`);
            return;
          }
        }

        addChatBubble(
          'bot',
          `${parsed.reply || 'Details filled.'} Checked [${rr.checkedFromCodes.join(', ')}] → [${rr.checkedToCodes.join(', ')}]${
            latestPlan.travelDate ? ` on ${latestPlan.travelDate}` : ''
          }, and no direct or 1-stop connecting trains were returned.`,
          advisor || toolTraces.length > 0 ? { advisor, toolTraces } : null
        );
        return;
      }

      const initialTopPick =
        (advisor && advisor.topTrainNo) || pickBestTrainLocally(rr.trains, sessionRequestedClass);
      const initialAdvisor =
        advisor || initialTopPick
          ? {
              ...(advisor || {}),
              topTrainNo: initialTopPick
            }
          : null;

      const botBubble = addChatBubble(
        'bot',
        parsed.reply || 'Details filled! Click Seats ↗, 🔔 Watch, or Select to load a train:',
        {
          trains: rr.trains,
          requestedClass: sessionRequestedClass,
          fromCodes: rr.checkedFromCodes,
          toCodes: rr.checkedToCodes,
          isoDate,
          suggestedHubs,
          advisor: initialAdvisor,
          toolTraces
        }
      );
      showToast(
        `Found ${rr.trains.length} train(s) across [${rr.checkedToCodes.join(', ')}] — click Seats ↗, 🔔, or Select!`
      );

      analyzeTrainsWithGemini(
        geminiKey,
        effectiveUserText,
        latestPlan,
        sessionRequestedClass,
        rr.trains,
        initialAdvisor,
        botBubble,
        myAnalysisSeq
      );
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
    removeThinkingBubble();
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

  const hadImage = Boolean(pendingImage);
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
    text:
      promptText ||
      'Extract stations, date, train, class, and passenger details from this image, verify any 5-digit train route with inspect_train_schedule, and fill the form.'
  });

  aiPromptInput.value = '';
  pendingImage = null;
  aiImageAttachBar.classList.add('hidden');
  aiImageInput.value = '';

  await runGeminiAndHandleResponse(userParts, displayMsg, false, promptText, hadImage);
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
  showToast(
    rKey
      ? 'Both Gemini & RailRadar keys saved!'
      : 'Gemini key saved! Add RailRadar key anytime for train lists.'
  );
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
  activeAnalysisSeq++;
  removeThinkingBubble();
  chatHistory = [];
  sessionMessages = [];
  promptHistory = [];
  promptNavIndex = -1;
  lastUserBubbleEl = null;
  lastFromCodes = [];
  lastToCodes = [];
  sessionRequestedClass = '';
  try {
    sessionStorage.removeItem(CHAT_SESSION_STORAGE);
  } catch (_) {}
  aiChatLog.replaceChildren();
  addChatBubble('bot', WELCOME_MSG, null, { persist: false });
});

if (typeof classSelect !== 'undefined' && classSelect) {
  classSelect.addEventListener('change', () => {
    sessionRequestedClass = (classSelect.value || '').trim().toUpperCase();
    saveChatSession();
  });
}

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
      text: 'Listen carefully to this voice message in English, Hindi, or Hinglish. Put the exact spoken words into "transcript" (accurately recognizing Indian Railways station names, train numbers, dates, classes like 3A/3AC/SL/CC, quotas like Tatkal/ARP, and any saved Family Nicknames). Use your tools if needed, then return the required JSON.'
    }
  ];

  await runGeminiAndHandleResponse(userParts, '🎤 Transcribing your voice...', true, '', false);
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

// --- Clean Fresh-State Init on Every Page Reload ---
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

try {
  sessionStorage.removeItem(CHAT_SESSION_STORAGE);
} catch (_) {}
addChatBubble('bot', WELCOME_MSG, null, { persist: false });
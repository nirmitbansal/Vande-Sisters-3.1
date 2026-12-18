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
const ROUTE_CACHE_STORAGE = 'vande_railradar_route_cache_v6';
const ROUTE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const RAILRADAR_BASE = 'https://api.railradar.in/v1';
const MAX_AGENT_TOOL_STEPS = 2;
const TEXT_CALL_TIMEOUT_MS = 14500;
const MEDIA_CALL_TIMEOUT_MS = 18000;
const FAST_SEARCH_LLM_GRACE_MS = 2600;
const MODEL_COOLDOWN_MS = 2 * 60 * 1000;

const FREE_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen'
];

let preferredModelIdx = 0;
const modelCooldownUntil = new Map();
const localModelThinkingMode = new Map();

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
const TATKAL_EXCLUDED_CLASSES = new Set(['1A', 'EC', 'EA']);
const AC_TATKAL_CLASSES = ['2A', '3A', '3E', 'CC'];
const NON_AC_TATKAL_CLASSES = ['SL', '2S'];
const SECONDARY_SUBURBAN_CODES = new Set();

const FAST_CITY_MAP = {
  mumbai: ['CSMT', 'MMCT', 'LTT', 'BDTS', 'DR', 'DDR', 'BVI', 'ADH', 'TNA', 'KYN', 'PNVL', 'BSR'],
  bombay: ['CSMT', 'MMCT', 'LTT', 'BDTS', 'DR', 'DDR', 'BVI', 'ADH', 'TNA', 'KYN', 'PNVL', 'BSR'],
  'navi mumbai': ['PNVL', 'LTT', 'CSMT'],
  panvel: ['PNVL'],
  borivali: ['BVI'],
  bandra: ['BDTS'],
  dadar: ['DR'],
  kalyan: ['KYN'],
  thane: ['TNA'],
  csmt: ['CSMT'],
  mmct: ['MMCT'],
  bdts: ['BDTS'],
  ltt: ['LTT'],
  delhi: ['NDLS', 'NZM', 'ANVT', 'DEE', 'DLI'],
  'new delhi': ['NDLS', 'NZM', 'ANVT'],
  nizamuddin: ['NZM'],
  anand: ['ANND'],
  'anand vihar': ['ANVT'],
  kolkata: ['HWH', 'SDAH', 'KOAA'],
  calcutta: ['HWH', 'SDAH', 'KOAA'],
  howrah: ['HWH'],
  sealdah: ['SDAH'],
  bengaluru: ['SBC', 'YPR', 'SMVB'],
  bangalore: ['SBC', 'YPR', 'SMVB'],
  chennai: ['MAS', 'MS'],
  madras: ['MAS', 'MS'],
  hyderabad: ['SC', 'HYB', 'KCG'],
  secunderabad: ['SC'],
  jaipur: ['JP'],
  pune: ['PUNE'],
  dhaulpur: ['DHO'],
  dholpur: ['DHO'],
  agra: ['AGC', 'AF'],
  gwalior: ['GWL'],
  jhansi: ['JHS'],
  bhopal: ['BPL', 'RKMP'],
  kota: ['KOTA'],
  ahmedabad: ['ADI'],
  ahmedbad: ['ADI'],
  amdavad: ['ADI'],
  surat: ['ST'],
  vadodara: ['BRC'],
  vadodra: ['BRC'],
  baroda: ['BRC'],
  banglore: ['SBC', 'YPR', 'SMVB'],
  hydrabad: ['SC', 'HYB', 'KCG'],
  allahbad: ['PRYJ'],
  gurgaon: ['GGN'],
  gurugram: ['GGN'],
  indore: ['INDB'],
  ujjain: ['UJN'],
  ratlam: ['RTM'],
  mathura: ['MTJ'],
  bharatpur: ['BTE'],
  sawaimadhopur: ['SWM'],
  'sawai madhopur': ['SWM'],
  udaipur: ['UDZ'],
  jodhpur: ['JU'],
  ajmer: ['AII'],
  bikaner: ['BKN'],
  lucknow: ['LKO', 'LC'],
  kanpur: ['CNB'],
  varanasi: ['BSB', 'BSBS'],
  banaras: ['BSB', 'BSBS'],
  prayagraj: ['PRYJ'],
  allahabad: ['PRYJ'],
  ayodhya: ['AYC', 'AY'],
  patna: ['PNBE', 'DNR'],
  nagpur: ['NGP'],
  raipur: ['R'],
  chandigarh: ['CDG'],
  amritsar: ['ASR'],
  ludhiana: ['LDH'],
  ambala: ['UMB'],
  jammu: ['JAT'],
  katra: ['SVDK'],
  haridwar: ['HW'],
  dehradun: ['DDN'],
  goa: ['MAO', 'THVM'],
  madgaon: ['MAO'],
  ernakulam: ['ERS', 'ERN'],
  kochi: ['ERS', 'ERN'],
  trivandrum: ['TVC'],
  coimbatore: ['CBE'],
  visakhapatnam: ['VSKP'],
  vizag: ['VSKP'],
  bhubaneswar: ['BBS'],
  guwahati: ['GHY'],
  ranchi: ['RNC']
};

const FAST_CITY_KEYS_DESC = Object.keys(FAST_CITY_MAP).sort((a, b) => b.length - a.length);

const MONTH_NAME_TO_NUM = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

const STOP_WORDS_FOR_STATION_PARSE = new Set([
  'FOR', 'ON', 'IN', 'BY', 'AT', 'WITH', 'AND', 'OR', 'THE', 'BOOK', 'TICKET', 'TICKETS',
  'TRAIN', 'TRAINS', 'FROM', 'TO', 'SE', 'TOMORROW', 'TODAY', 'TONIGHT', 'KAL', 'AAJ', 'PARSO',
  'TATKAL', 'PREMIUM', 'GENERAL', 'LADIES', 'SLEEPER', 'AC', 'FIRST', 'SECOND', 'THIRD',
  'CHAIR', 'CAR', 'MORNING', 'EVENING', 'NIGHT', 'FASTEST', 'DIRECT', 'CONNECTING',
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'SEPT', 'OCT', 'NOV', 'DEC'
]);

const NON_PASSENGER_WORDS = new Set([
  'from', 'to', 'se', 'via', 'between', 'for', 'on', 'in', 'by', 'at', 'with', 'of', 'the', 'a', 'an',
  'please', 'plz', 'kindly', 'need', 'want', 'book', 'booking', 'ticket', 'tickets', 'train', 'trains',
  'search', 'find', 'show', 'check', 'list', 'options', 'option', 'tomorrow', 'tmrw', 'tmw', 'tommorow',
  'today', 'tonight', 'kal', 'aaj', 'parso', 'parson', 'day', 'after', 'next', 'this',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun',
  'jan', 'january', 'feb', 'february', 'mar', 'march', 'apr', 'april', 'may', 'jun', 'june',
  'jul', 'july', 'aug', 'august', 'sep', 'sept', 'september', 'oct', 'october', 'nov', 'november', 'dec', 'december',
  'tatkal', 'premium', 'general', 'ladies', 'quota', 'arp', 'normal', 'mode', 'immediate', 'rush',
  'sl', 'sleeper', '3a', '3ac', '3e', '2a', '2ac', '1a', '1ac', 'cc', 'ec', '2s', 'ac', 'nonac',
  'chair', 'car', 'executive', 'economy', 'first', 'second', 'third', 'sitting', 'class',
  'morning', 'subah', 'early', 'afternoon', 'evening', 'shaam', 'night', 'overnight', 'raat', 'late',
  'fast', 'fastest', 'quick', 'shortest', 'direct', 'connecting', 'split', 'stop',
  'berth', 'lower', 'upper', 'middle', 'side', 'window', 'preference', 'lb', 'ub', 'mb', 'su', 'ws', 'np',
  'upi', 'qr', 'scan', 'paytm', 'card', 'credit', 'debit', 'netbanking', 'wallet', 'ewallet', 'ipay',
  'food', 'no', 'without', 'passenger', 'passengers', 'psgn', 'name', 'names', 'only', 'switch',
  'change', 'select', 'load', 'does', 'go', 'goes', 'halt', 'halts', 'boarding', 'station', 'terminus',
  'terminal', 'jn', 'junction', 'central', 'cantt', 'express', 'superfast', 'sf', 'mail',
  'vande', 'bharat', 'rajdhani', 'shatabdi', 'duronto', 'tejas', 'garib', 'rath', 'sampark', 'kranti',
  'save', 'remember', 'as', 'alias', 'nickname', 'me', 'my', 'us', 'our',
  'male', 'female', 'transgender', 'age', 'yr', 'yrs', 'year', 'years', 'old'
]);

const DEFAULT_PROMPT_PLACEHOLDER =
  'e.g., from dhaulpur to mumbai for 26 jan 3ac nirmit bansal (↑/↓ history)';

const WELCOME_MSG =
  'Namaste! Ask me to plan a trip, check tomorrow\'s Tatkal trains, verify a train route (e.g., "Does 19666 go from Dhaulpur to Jaipur?"), check 60-day ARP dates, or save a family nickname.';

const TOOL_SEARCH_DIRECT = {
  name: 'search_direct_trains',
  description:
    'Search live Indian Railways direct trains between origin station code(s) and destination station code(s).',
  parameters: {
    type: 'OBJECT',
    properties: {
      fromStationCodes: { type: 'ARRAY', items: { type: 'STRING' } },
      toStationCodes: { type: 'ARRAY', items: { type: 'STRING' } },
      travelDate: { type: 'STRING' }
    },
    required: ['fromStationCodes', 'toStationCodes']
  }
};

const TOOL_INSPECT_SCHEDULE = {
  name: 'inspect_train_schedule',
  description:
    'Fetch the halt-by-halt timetable of a specific 5-digit train number to verify halts, travel direction, and Day-2/Day-3 boarding shifts.',
  parameters: {
    type: 'OBJECT',
    properties: {
      trainNumber: { type: 'STRING', description: '5-digit train number, e.g. "19666" or "12979".' },
      fromStation: { type: 'STRING' },
      toStation: { type: 'STRING' }
    },
    required: ['trainNumber']
  }
};

const TOOL_SAVE_NICKNAME = {
  name: 'save_family_nickname',
  description:
    'Save or update a Family Nickname shortcut mapped to an exact uppercase IRCTC Master List passenger name.',
  parameters: {
    type: 'OBJECT',
    properties: {
      nickname: { type: 'STRING' },
      masterName: { type: 'STRING' }
    },
    required: ['nickname', 'masterName']
  }
};

function selectToolsForTurn(promptText, hasImage, isVoice) {
  const txt = String(promptText || '').trim();
  const decls = [];

  if (isVoice) {
    decls.push(TOOL_INSPECT_SCHEDULE, TOOL_SAVE_NICKNAME);
    return [{ functionDeclarations: decls }];
  }

  const hasTrainNo = /\b\d{5}\b/.test(txt);
  const asksSaveNickname =
    /\b(nick\s*name|alias|shortcut|save\s+.+\s+as|remember\s+.+\s+as|map\s+.+\s+to)\b/i.test(txt);

  if (hasTrainNo || hasImage) {
    decls.push(TOOL_INSPECT_SCHEDULE);
    if (hasTrainNo) decls.push(TOOL_SEARCH_DIRECT);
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
      flex-wrap: wrap;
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
    .train-window-badge {
      font-family: var(--font-mono, monospace);
      font-size: 9.5px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      flex-shrink: 0;
      letter-spacing: 0.01em;
    }
    .train-window-badge.open {
      background: rgba(16, 185, 129, 0.2);
      color: #6ee7b7;
      border: 1px solid rgba(52, 211, 153, 0.55);
    }
    .train-window-badge.upcoming {
      background: rgba(245, 158, 11, 0.2);
      color: #fde68a;
      border: 1px solid rgba(251, 191, 36, 0.55);
    }
    .train-window-badge.muted {
      background: rgba(148, 163, 184, 0.18);
      color: #cbd5e1;
      border: 1px solid rgba(148, 163, 184, 0.38);
    }
    .train-window-badge.departed {
      background: rgba(239, 68, 68, 0.18);
      color: #fca5a5;
      border: 1px solid rgba(248, 113, 113, 0.42);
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
      animation: vandePulseDot 0.85s ease-in-out infinite alternate;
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
      background: linear-gradient(135deg, rgba(30, 58, 138, 0.38) 0%, rgba(15, 23, 42, 0.76) 100%);
      border: 1px solid rgba(251, 146, 60, 0.45);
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
      margin-bottom: 5px;
    }
    .ai-advisor-head-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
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
    .ai-advisor-action-btn {
      height: 26px;
      padding: 0 11px;
      border-radius: 7px;
      font-size: 11px;
      font-weight: 800;
      background: rgba(16, 185, 129, 0.22);
      color: #a7f3d0;
      border: 1px solid rgba(52, 211, 153, 0.58);
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .ai-advisor-action-btn:hover {
      background: rgba(16, 185, 129, 0.36);
      color: #ffffff;
    }
    .ai-advisor-action-btn.active {
      background: rgba(37, 99, 235, 0.32);
      color: #dbeafe;
      border-color: rgba(96, 165, 250, 0.65);
    }
    .ai-advisor-alert {
      padding: 7px 9px;
      margin-bottom: 6px;
      border-radius: 8px;
      background: rgba(249, 115, 22, 0.14);
      border: 1px solid rgba(251, 146, 60, 0.38);
      color: #ffedd5;
      font-weight: 600;
    }
    .ai-advisor-tip + .ai-advisor-verdict {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed rgba(148, 163, 184, 0.26);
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
let sessionRequestedQuota = '';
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

function showThinkingBubble(initialText = '✨ Thinking...') {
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

function saveChatSession() {
  try {
    const stripFn = (msg) => {
      if (!msg || !msg.trainPayload || !msg.trainPayload.advisor) return msg;
      const cleanAdvisor = { ...msg.trainPayload.advisor };
      delete cleanAdvisor.quickActions;
      return {
        ...msg,
        trainPayload: {
          ...msg.trainPayload,
          advisor: cleanAdvisor
        }
      };
    };
    const payload = {
      messages: sessionMessages.slice(-40).map(stripFn),
      chatHistory: chatHistory.slice(-14),
      promptHistory: promptHistory.slice(-40),
      lastFromCodes,
      lastToCodes,
      sessionRequestedClass,
      sessionRequestedQuota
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

// --- Live IST Clock & Deterministic Date Window Helpers ---
function getIstClockContext() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);

  const getNum = (t) => parseInt((parts.find((p) => p.type === t) || {}).value || '0', 10);
  const year = getNum('year');
  const month = getNum('month');
  const day = getNum('day');
  const hour = getNum('hour') % 24;
  const minute = getNum('minute');
  const nowMins = hour * 60 + minute;

  const pad = (n) => String(n).padStart(2, '0');
  const todayIso = `${year}-${pad(month)}-${pad(day)}`;
  const tomorrowIso = addDaysToIsoString(todayIso, 1);
  const dayAfterIso = addDaysToIsoString(todayIso, 2);
  const arp60DayIso = addDaysToIsoString(todayIso, 60);

  const fmtWithDay = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dt.getUTCDay()];
    return `${pad(d)}/${pad(m)}/${y} (${wd})`;
  };

  const hr12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour >= 12 ? 'PM' : 'AM';

  return {
    year,
    month,
    day,
    hour,
    minute,
    nowMins,
    time24h: `${pad(hour)}:${pad(minute)} IST`,
    time12h: `${hr12}:${pad(minute)} ${ampm} IST`,
    todayIso,
    tomorrowIso,
    dayAfterIso,
    arp60DayIso,
    todayIst: fmtWithDay(todayIso),
    tomorrowIst: fmtWithDay(tomorrowIso),
    dayAfterIst: fmtWithDay(dayAfterIso),
    arp60DayIst: fmtWithDay(arp60DayIso)
  };
}

function getTodayIstIsoString() {
  return getIstClockContext().todayIso;
}

// --- 0ms Local Railway Intent + Passenger Extractor ---
function resolveStationPhraseToCodes(phrase, allowRawStationCode = false) {
  const clean = String(phrase || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(junction|jn|terminus|terminal|station|cantt|city|central)\b/g, (m) =>
      m === 'central' ? 'central' : ''
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return { codes: [], label: '' };

  if (FAST_CITY_MAP[clean]) {
    return { codes: [...FAST_CITY_MAP[clean]], label: clean.toUpperCase() };
  }

  const words = clean.split(' ').filter(Boolean);
  for (let span = Math.min(2, words.length); span >= 1; span--) {
    for (let i = 0; i + span <= words.length; i++) {
      const candidate = words.slice(i, i + span).join(' ');
      if (FAST_CITY_MAP[candidate]) {
        return { codes: [...FAST_CITY_MAP[candidate]], label: candidate.toUpperCase() };
      }
    }
  }

  if (allowRawStationCode && words.length === 1) {
    const upper = words[0].toUpperCase();
    if (/^[A-Z]{2,5}$/.test(upper) && !STOP_WORDS_FOR_STATION_PARSE.has(upper)) {
      return { codes: [upper], label: upper };
    }
  }
  return { codes: [], label: '' };
}

function parseLocalDateFromText(text, clock) {
  const lower = String(text || '').toLowerCase();

  if (/\b(day\s+after\s+tomorrow|parso|parson)\b/.test(lower)) {
    return { isoDate: clock.dayAfterIso, relativeTag: 'DAY_AFTER' };
  }
  if (/\b(tomorrow|tmrw|tmw|tommorow|kal)\b/.test(lower)) {
    return { isoDate: clock.tomorrowIso, relativeTag: 'TOMORROW' };
  }
  if (/\b(today|tonight|aaj)\b/.test(lower)) {
    return { isoDate: clock.todayIso, relativeTag: 'TODAY' };
  }

  const isoMatch = lower.match(/\b(202\d)-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return { isoDate: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`, relativeTag: 'EXPLICIT' };
  }

  const slashMatch = lower.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](202\d)\b/);
  if (slashMatch) {
    const dd = String(parseInt(slashMatch[1], 10)).padStart(2, '0');
    const mm = String(parseInt(slashMatch[2], 10)).padStart(2, '0');
    return { isoDate: `${slashMatch[3]}-${mm}-${dd}`, relativeTag: 'EXPLICIT' };
  }

  const monthRegex =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(202\d))?\b/i;
  const revMonthRegex =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(202\d))?\b/i;

  let dayNum = 0;
  let monNum = 0;
  let yrNum = 0;

  const m1 = lower.match(monthRegex);
  const m2 = !m1 ? lower.match(revMonthRegex) : null;
  if (m1) {
    dayNum = parseInt(m1[1], 10);
    monNum = MONTH_NAME_TO_NUM[m1[2].toLowerCase()] || 0;
    yrNum = m1[3] ? parseInt(m1[3], 10) : 0;
  } else if (m2) {
    monNum = MONTH_NAME_TO_NUM[m2[1].toLowerCase()] || 0;
    dayNum = parseInt(m2[2], 10);
    yrNum = m2[3] ? parseInt(m2[3], 10) : 0;
  }

  if (dayNum >= 1 && dayNum <= 31 && monNum >= 1 && monNum <= 12) {
    const year = yrNum || clock.year;
    const pad = (n) => String(n).padStart(2, '0');
    let candidateIso = `${year}-${pad(monNum)}-${pad(dayNum)}`;
    if (!yrNum && candidateIso < clock.todayIso) {
      candidateIso = `${year + 1}-${pad(monNum)}-${pad(dayNum)}`;
    }
    return { isoDate: candidateIso, relativeTag: 'EXPLICIT' };
  }

  return { isoDate: '', relativeTag: '' };
}

function extractLocalPassengers(rawText, matchedStationCodes, hasKnownRoute) {
  const raw = String(rawText || '').trim();
  if (!raw) return [];
  if (/\b(nick\s*name|alias|shortcut|save\s+.+\s+as|remember\s+.+\s+as)\b/i.test(raw)) {
    return [];
  }
  if (/\b(does|what|when|why|how|which|where|kab|kya)\b/i.test(raw)) {
    return [];
  }

  const found = [];
  const seenNames = new Set();
  const pushPassenger = (rawCandidate, age = '', gender = '', berth = '') => {
    const alias = typeof resolveNickname === 'function' ? resolveNickname(rawCandidate) : null;
    const finalName = String(alias ? alias.masterName : rawCandidate).trim().toUpperCase();
    if (finalName && finalName.length >= 2 && !seenNames.has(finalName)) {
      seenNames.add(finalName);
      found.push({ name: finalName, age, gender, berth });
    }
  };

  // 1. Check saved Family Nicknames first
  if (typeof familyAliases !== 'undefined' && Array.isArray(familyAliases)) {
    for (const entry of familyAliases) {
      const nick = String((entry && entry.nickname) || '').trim();
      if (!nick) continue;
      const esc = nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${esc}\\b`, 'i').test(raw)) {
        pushPassenger(entry.masterName || nick);
      }
    }
  }

  if (!hasKnownRoute && !/\bfor\s+[a-z]{2,}/i.test(raw)) {
    return found;
  }

  let s = raw.toLowerCase();
  s = s.replace(/\b202\d-\d{2}-\d{2}\b/g, ' ');
  s = s.replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]202\d\b/g, ' ');
  s = s.replace(
    /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+202\d)?\b/gi,
    ' '
  );
  s = s.replace(
    /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+202\d)?\b/gi,
    ' '
  );
  // Strip 5-digit train numbers & class tokens like 3ac/2ac/1ac/2s/3e/3a/2a/1a while preserving 1-2 digit passenger ages!
  s = s.replace(/\b\d{4,6}\b/g, ' ');
  s = s.replace(/\b[123]\s*(?:ac|a|e)\b/gi, ' ');
  s = s.replace(/\b2s\b/gi, ' ');

  for (const cityKey of FAST_CITY_KEYS_DESC) {
    const esc = cityKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ' ');
  }
  for (const code of matchedStationCodes || []) {
    const esc = String(code).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (esc) s = s.replace(new RegExp(`\\b${esc}\\b`, 'gi'), ' ');
  }

  const segments = s.split(/[,&+]|\band\b|\baur\b/i);
  for (const seg of segments) {
    const ageMatch = seg.match(/\b([1-9]\d?|1[01]\d)\b/);
    const segAge = ageMatch ? ageMatch[1] : '';
    let segGender = '';
    if (/\b(female|woman|girl)\b/i.test(seg) || (segAge && /\bf\b/i.test(seg))) segGender = 'Female';
    else if (/\b(male|man|boy)\b/i.test(seg) || (segAge && /\bm\b/i.test(seg))) segGender = 'Male';

    let segBerth = '';
    if (/\b(side\s*lower)\b/i.test(seg)) segBerth = 'Side Lower';
    else if (/\b(side\s*upper|\bsu\b)\b/i.test(seg)) segBerth = 'Side Upper';
    else if (/\b(lower\s*berth|\blb\b)\b/i.test(seg)) segBerth = 'Lower';
    else if (/\b(upper\s*berth|\bub\b)\b/i.test(seg)) segBerth = 'Upper';
    else if (/\b(middle\s*berth|\bmb\b)\b/i.test(seg)) segBerth = 'Middle';

    const words = (seg.replace(/\b\d+\b/g, ' ').match(/[a-z]+/g) || []).filter(
      (w) => w.length >= 2 && !NON_PASSENGER_WORDS.has(w)
    );
    if (words.length >= 1 && words.length <= 4) {
      pushPassenger(words.join(' '), segAge, segGender, segBerth);
    }
  }

  return found;
}

function parseLocalRailwayIntent(promptText, clock = getIstClockContext()) {
  const raw = String(promptText || '').trim();
  const lower = raw.toLowerCase();
  if (!raw) {
    return {
      fromCodes: [],
      toCodes: [],
      fromLabel: '',
      toLabel: '',
      isoDate: '',
      relativeTag: '',
      explicitQuota: '',
      explicitClass: '',
      explicitTrainNo: '',
      passengers: [],
      hasTrainNo: false,
      wantsConnecting: false,
      isPureTimingQuestion: false
    };
  }

  const trainMatch = raw.match(/\b(\d{5})\b/);
  const explicitTrainNo = trainMatch ? trainMatch[1] : '';
  const hasTrainNo = Boolean(explicitTrainNo);
  const wantsConnecting = /\b(connecting|1[\s-]*stop|split\s+journey|break\s+journey)\b/i.test(raw);
  const isPureTimingQuestion =
    /\b(when\s+does|when\s+will|when\s+can|what\s+time|kab\s+khulega|opening\s+date)\b/i.test(raw) &&
    !/\b(book|set|switch|change|select)\b/i.test(raw);

  let explicitQuota = '';
  if (!isPureTimingQuestion) {
    if (/\bpremium\s*tatkal\b/i.test(raw)) explicitQuota = 'PREMIUM TATKAL';
    else if (/\btatkal\b/i.test(raw)) explicitQuota = 'TATKAL';
    else if (/\bladies(?:\s+quota)?\b/i.test(raw)) explicitQuota = 'LADIES';
    else if (/\b(senior\s*citizen|sr\.?\s*citizen|lower\s*berth\s*quota)\b/i.test(raw)) {
      explicitQuota = 'LOWER BERTH/SR.CITIZEN';
    } else if (/\b(general\s+quota|switch\s+to\s+general|in\s+general\s+quota)\b/i.test(raw)) {
      explicitQuota = 'GENERAL';
    }
  }

  let explicitClass = '';
  if (/\b(3e|3\s*ac\s*economy|ac\s*3\s*economy)\b/i.test(raw)) explicitClass = '3E';
  else if (/\b(3a|3ac|3rd\s*ac|third\s*ac)\b/i.test(raw)) explicitClass = '3A';
  else if (/\b(2a|2ac|2nd\s*ac|second\s*ac)\b/i.test(raw)) explicitClass = '2A';
  else if (/\b(1a|1ac|1st\s*ac|first\s*ac)\b/i.test(raw)) explicitClass = '1A';
  else if (/\b(ec|exec(?:utive)?\s*chair|executive\s*class)\b/i.test(raw)) explicitClass = 'EC';
  else if (/\b(cc|chair\s*car|ac\s*chair)\b/i.test(raw)) explicitClass = 'CC';
  else if (/\b(sl|sleeper)\b/i.test(raw)) explicitClass = 'SL';
  else if (/\b(2s|second\s*sitting|2nd\s*sitting)\b/i.test(raw)) explicitClass = '2S';

  const { isoDate, relativeTag } = parseLocalDateFromText(raw, clock);

  let fromRes = { codes: [], label: '' };
  let toRes = { codes: [], label: '' };

  const toFromMatch = lower.match(
    /\bto\s+([a-z]{2,18}(?:\s+[a-z]{2,18})?)\s+from\s+([a-z]{2,18}(?:\s+[a-z]{2,18})?)\b/i
  );
  if (toFromMatch) {
    toRes = resolveStationPhraseToCodes(toFromMatch[1], true);
    fromRes = resolveStationPhraseToCodes(toFromMatch[2], true);
  }

  if (fromRes.codes.length === 0 || toRes.codes.length === 0) {
    const explicitFromTo = lower.match(
      /\bfrom\s+([a-z]{2,18}(?:\s+[a-z]{2,18})?)\s+(?:to|se|->|→)\s+([a-z]{2,18}(?:\s+[a-z]{2,18})?)\b/i
    );
    if (explicitFromTo) {
      fromRes = resolveStationPhraseToCodes(explicitFromTo[1], true);
      toRes = resolveStationPhraseToCodes(explicitFromTo[2], true);
    }
  }

  if (fromRes.codes.length === 0 || toRes.codes.length === 0) {
    const generalPair = lower.match(
      /(?:^|\s)([a-z]{2,18}(?:\s+[a-z]{2,18})?)\s+(?:to|se|->|→)\s+([a-z]{2,18}(?:\s+[a-z]{2,18})?)(?=\s|$)/i
    );
    if (generalPair) {
      const lhsWords = generalPair[1].trim().split(/\s+/);
      const rhsWords = generalPair[2].trim().split(/\s+/);
      const fTwo = resolveStationPhraseToCodes(lhsWords.slice(-2).join(' '), false);
      const fTry = fTwo.codes.length > 0 ? fTwo : resolveStationPhraseToCodes(lhsWords[lhsWords.length - 1], true);
      const tTwo = resolveStationPhraseToCodes(rhsWords.slice(0, 2).join(' '), false);
      const tTry = tTwo.codes.length > 0 ? tTwo : resolveStationPhraseToCodes(rhsWords[0], true);
      if (fTry.codes.length > 0 && tTry.codes.length > 0) {
        fromRes = fTry;
        toRes = tTry;
      }
    }
  }

  // Fallback when "to"/"se" is omitted (e.g., "kota vadodra tatkal sleeper palash")
  if (fromRes.codes.length === 0 || toRes.codes.length === 0) {
    const cityHits = [];
    for (const cityKey of FAST_CITY_KEYS_DESC) {
      const esc = cityKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = new RegExp(`\\b${esc}\\b`, 'i').exec(lower);
      if (m) {
        const start = m.index;
        const end = start + m[0].length;
        const overlaps = cityHits.some((h) => start < h.end && end > h.start);
        if (!overlaps) {
          cityHits.push({ start, end, key: cityKey, codes: [...FAST_CITY_MAP[cityKey]] });
        }
      }
    }
    cityHits.sort((a, b) => a.start - b.start);
    if (cityHits.length >= 2 && cityHits[0].codes[0] !== cityHits[1].codes[0]) {
      fromRes = { codes: cityHits[0].codes, label: cityHits[0].key.toUpperCase() };
      toRes = { codes: cityHits[1].codes, label: cityHits[1].key.toUpperCase() };
    }
  }

  const fromCodes = prioritizePrimaryTerminals(sanitizeCodeList(fromRes.codes));
  const toCodes = prioritizePrimaryTerminals(sanitizeCodeList(toRes.codes));
  const hasKnownRoute = fromCodes.length > 0 && toCodes.length > 0;
  const passengers = extractLocalPassengers(raw, [...fromCodes, ...toCodes], hasKnownRoute);

  return {
    fromCodes,
    toCodes,
    fromLabel: fromRes.label || (fromCodes[0] || ''),
    toLabel: toRes.label || (toCodes[0] || ''),
    isoDate,
    relativeTag,
    explicitQuota,
    explicitClass,
    explicitTrainNo,
    passengers,
    hasTrainNo,
    wantsConnecting,
    isPureTimingQuestion
  };
}

function buildLocalFallbackParsedPayload(localIntent, clock) {
  const fromCodes = localIntent.fromCodes.length > 0 ? localIntent.fromCodes : lastFromCodes;
  const toCodes = localIntent.toCodes.length > 0 ? localIntent.toCodes : lastToCodes;
  if (
    fromCodes.length === 0 &&
    toCodes.length === 0 &&
    !localIntent.isoDate &&
    !localIntent.explicitQuota &&
    !localIntent.explicitClass &&
    localIntent.passengers.length === 0
  ) {
    return null;
  }

  const planUpdates = {};
  if (fromCodes.length === 1) planUpdates.fromStation = fromCodes[0];
  if (toCodes.length === 1) planUpdates.toStation = toCodes[0];
  if (localIntent.isoDate) planUpdates.travelDate = isoToDdMmYyyy(localIntent.isoDate);
  if (localIntent.explicitClass) planUpdates.travelClass = localIntent.explicitClass;
  if (localIntent.explicitQuota) planUpdates.quota = localIntent.explicitQuota;
  if (localIntent.passengers.length > 0) planUpdates.passengers = localIntent.passengers;

  const routeStr =
    fromCodes.length > 0 && toCodes.length > 0
      ? `${localIntent.fromLabel || fromCodes.join('/')} → ${localIntent.toLabel || toCodes.join('/')}`
      : 'your trip';
  const dateStr = localIntent.isoDate ? ` on ${isoToDdMmYyyy(localIntent.isoDate)}` : '';
  const clsStr = localIntent.explicitClass ? ` in ${localIntent.explicitClass}` : '';
  const quotaStr = localIntent.explicitQuota ? ` (${localIntent.explicitQuota} Quota)` : '';
  const psgnStr =
    localIntent.passengers.length > 0
      ? ` for ${localIntent.passengers.map((p) => p.name).join(', ')}`
      : '';

  let tomorrowHint = '';
  if (localIntent.isoDate === clock.tomorrowIso && !localIntent.explicitQuota) {
    tomorrowHint =
      ' Checked live Tatkal status for tomorrow across all trains below (form kept on GENERAL — tap Switch Quota to TATKAL if needed).';
  }

  return {
    transcript: '',
    reply: `Set up ${routeStr}${dateStr}${clsStr}${quotaStr}${psgnStr}.${tomorrowHint}`,
    advisorTip:
      fromCodes.length > 1
        ? `Checked major departure terminals [${fromCodes.join(', ')}] in parallel.`
        : '',
    recommendedTrainNumber: '',
    analystVerdict: '',
    clarifyingQuestion: '',
    suggestedReplies: [],
    isNewTrip: localIntent.fromCodes.length > 0 && localIntent.toCodes.length > 0,
    applyToForm: true,
    searchTrains: fromCodes.length > 0 && toCodes.length > 0 && !localIntent.hasTrainNo,
    wantConnecting: Boolean(localIntent.wantsConnecting),
    fromStationCodes: fromCodes,
    toStationCodes: toCodes,
    suggestedHubs: [],
    planUpdates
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
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
    });
  } else {
    const params = new URLSearchParams({ src, dst });
    if (isoDate) params.set('date', isoDate);
    if (byCity) params.set('byCity', 'true');
    resp = await fetch(`/api/railradar?${params.toString()}`, {
      method: 'GET',
      headers: { 'x-family-passcode': getFamilyPasscode(), Accept: 'application/json' }
    });
  }

  const remMonth = resp.headers.get('X-RateLimit-Remaining-Month');
  if (remMonth !== null) renderRailRadarQuotaBadge(remMonth);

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

async function queryBatchedTerminalsHosted(fromCodes, toCodes, isoDate) {
  const params = new URLSearchParams({
    srcs: fromCodes.slice(0, 16).join(','),
    dsts: toCodes.slice(0, 16).join(',')
  });
  if (isoDate) params.set('date', isoDate);

  const resp = await fetch(`/api/railradar?${params.toString()}`, {
    method: 'GET',
    headers: { 'x-family-passcode': getFamilyPasscode(), Accept: 'application/json' }
  });

  const remMonth = resp.headers.get('X-RateLimit-Remaining-Month');
  if (remMonth !== null) renderRailRadarQuotaBadge(remMonth);

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 401) {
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

  const collected = [];
  if (data && data.batched && Array.isArray(data.results)) {
    for (const entry of data.results) {
      const list = extractTrainArrayFromPayload(entry.payload);
      for (const rawItem of list) {
        const norm = normalizeRailRadarTrain(rawItem, entry.src, entry.dst);
        if (norm) collected.push(norm);
      }
    }
  } else {
    const list = extractTrainArrayFromPayload(data);
    for (const rawItem of list) {
      const norm = normalizeRailRadarTrain(rawItem, fromCodes[0], toCodes[0]);
      if (norm) collected.push(norm);
    }
  }
  return collected;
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
    let collected = [];

    if (!IS_LOCAL_DEV) {
      collected = await queryBatchedTerminalsHosted(fromCodes, toCodes, isoDate);
    } else {
      const allPairs = [];
      for (const s of fromCodes) {
        for (const d of toCodes) {
          if (s !== d) allPairs.push([s, d]);
        }
      }
      const pairsToRun = allPairs.slice(0, 8);
      const settled = await Promise.allSettled(
        pairsToRun.map(([s, d]) => queryBetweenPair(s, d, isoDate, false, apiKey))
      );
      for (const res of settled) {
        if (res.status === 'fulfilled') collected.push(...res.value);
        else if (res.reason && [401, 403, 429].includes(res.reason.status)) throw res.reason;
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

// --- Deterministic Tool Execution Implementations ---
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
  for (const trNo of Array.from(new Set(matches)).slice(0, 2)) {
    fetchAndCacheTrainSchedule(trNo).catch(() => {});
  }
}

async function runToolInspectTrainSchedule(args) {
  const trainNo = String(args.trainNumber || '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
  const fromCode = String(args.fromStation || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const toCode = String(args.toStation || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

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
          message: `REVERSED DIRECTION: Train ${trainNo} (${schedule.trainName}) runs ${originStop.code} -> ${finalStop.code}, halting at ${toCode} first (dep ${revFrom.dep}, Day ${revFrom.day}) and reaching ${fromCode} later (arr ${revTo.arr}, Day ${revTo.day}).`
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
    trace: { label: `Route Check: ${trainNo}${routeSuffix}`, warn: isWarn },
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

  turnSearchCache.directSearch = { rr, fromCodes, toCodes, isoDate };

  return {
    trace: { label: `Train Search: ${routeLabel} (${rr.trains.length})`, warn: rr.trains.length === 0 },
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

function runToolSaveFamilyNickname(args) {
  const nickname = String(args.nickname || '').trim().slice(0, 24);
  const masterName = String(args.masterName || '').trim().toUpperCase().slice(0, 80);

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
    result: { ok: true, nickname, masterName, totalNicknames: familyAliases.length }
  };
}

async function executeAgentTool(toolName, args, onStatus) {
  try {
    if (toolName === 'inspect_train_schedule') {
      if (onStatus) onStatus(`🔧 Verifying Train ${args.trainNumber || ''}...`);
      return await runToolInspectTrainSchedule(args);
    }
    if (toolName === 'search_direct_trains') {
      if (onStatus) onStatus('🔧 Searching live trains...');
      return await runToolSearchDirectTrains(args);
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

// --- Deterministic Per-Train Tatkal / ARP / Departure Readiness Engine ---
function evaluateVariantBookingWindow(variant, trainClasses, isoDate, requestedClass, clock) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;

  const dayNum = Math.max(1, Number((variant && variant.boardingDayNumber) || 1));
  const depMins =
    typeof (variant && variant.depMins) === 'number'
      ? variant.depMins
      : hhmmToMinutes((variant && variant.depTime) || '');

  const originDateIso = addDaysToIsoString(isoDate, -(dayNum - 1));
  const tatkalDateIso = addDaysToIsoString(originDateIso, -1);
  const arpDateIso = addDaysToIsoString(originDateIso, -60);

  const cls = String(requestedClass || '').trim().toUpperCase();
  const classesArr = Array.isArray(trainClasses) ? trainClasses : [];
  const hasAcTatkalClass =
    classesArr.length === 0 || classesArr.some((c) => AC_TATKAL_CLASSES.includes(c));
  const hasNonAcTatkalClass =
    classesArr.length === 0 || classesArr.some((c) => NON_AC_TATKAL_CLASSES.includes(c));
  const onlyExcludedClasses =
    classesArr.length > 0 && classesArr.every((c) => TATKAL_EXCLUDED_CLASSES.has(c));

  let tatkalOpenMins = 600;
  let openTimeLabel = '10:00 AM';
  if (cls) {
    if (NON_AC_TATKAL_CLASSES.includes(cls)) {
      tatkalOpenMins = 660;
      openTimeLabel = '11:00 AM';
    } else {
      tatkalOpenMins = 600;
      openTimeLabel = '10:00 AM';
    }
  } else if (!hasAcTatkalClass && hasNonAcTatkalClass) {
    tatkalOpenMins = 660;
    openTimeLabel = '11:00 AM';
  }

  const departedToday = isoDate === clock.todayIso && depMins < 9999 && depMins <= clock.nowMins + 5;
  const outsideArp =
    arpDateIso > clock.todayIso || (arpDateIso === clock.todayIso && clock.nowMins < 480);

  let tatkalState = 'FUTURE';
  let badge = null;

  if (departedToday) {
    tatkalState = 'DEPARTED';
    badge = { text: 'Departed Today', tone: 'departed', title: 'Scheduled departure time has passed today' };
  } else if (outsideArp) {
    tatkalState = 'OUTSIDE_ARP';
    const shortArp = isoToDdMmYyyy(arpDateIso).slice(0, 5);
    badge = {
      text: `ARP Opens ${shortArp} 8 AM`,
      tone: 'upcoming',
      title: `60-day Advance Reservation opens on ${isoToDdMmYyyy(arpDateIso)} at 08:00 AM IST`
    };
  } else if (onlyExcludedClasses || (cls && TATKAL_EXCLUDED_CLASSES.has(cls))) {
    tatkalState = 'CLASS_EXCLUDED';
  } else if (tatkalDateIso === clock.todayIso) {
    if (!cls && hasAcTatkalClass && hasNonAcTatkalClass && clock.nowMins >= 600 && clock.nowMins < 660) {
      tatkalState = 'OPEN_NOW';
      badge = {
        text: '⚡ AC Tatkal Open · SL 11 AM',
        tone: 'open',
        title: 'AC Tatkal opened at 10:00 AM IST; Sleeper/2S opens at 11:00 AM IST today'
      };
    } else if (clock.nowMins >= tatkalOpenMins) {
      tatkalState = 'OPEN_NOW';
      badge = {
        text: '⚡ Tatkal Open Now',
        tone: 'open',
        title: `Originates ${isoToDdMmYyyy(originDateIso)} — Tatkal opened today at ${openTimeLabel} IST`
      };
    } else {
      tatkalState = 'OPENS_TODAY';
      badge = {
        text: `⏰ Tatkal Today ${openTimeLabel}`,
        tone: 'upcoming',
        title: `Originates ${isoToDdMmYyyy(originDateIso)} — Tatkal opens today at ${openTimeLabel} IST`
      };
    }
  } else if (tatkalDateIso < clock.todayIso) {
    tatkalState = 'OPENED_EARLIER';
    if (isoDate === clock.tomorrowIso && dayNum > 1) {
      badge = {
        text: dayNum === 2 ? 'Tatkal Opened Yesterday' : `Tatkal Opened ${dayNum}d Ago`,
        tone: 'muted',
        title: `Train started on ${isoToDdMmYyyy(originDateIso)} (Day-${dayNum} at your boarding halt)`
      };
    }
  }

  return {
    dayNum,
    originDateIso,
    tatkalDateIso,
    arpDateIso,
    tatkalOpenMins,
    openTimeLabel,
    tatkalState,
    departedToday,
    outsideArp,
    badge
  };
}

function scoreAndPickBestTrain(trains, userText, isoDate, activeQuota, requestedClass, clock) {
  if (!Array.isArray(trains) || trains.length === 0) return { bestTrain: null, runnerUp: null };

  const lowerReq = String(userText || '').toLowerCase();
  const wantMorning = /\b(morning|subah|early)\b/.test(lowerReq);
  const wantEvening = /\b(evening|shaam|afternoon)\b/.test(lowerReq);
  const wantNight = /\b(night|overnight|raat|late)\b/.test(lowerReq);
  const wantFastest = /\b(fast|fastest|quick|shortest|vande\s*bharat|rajdhani|shatabdi)\b/.test(lowerReq);
  const wantCls = String(requestedClass || '').trim().toUpperCase();
  const isTatkalFocus =
    String(activeQuota || '').includes('TATKAL') || isoDate === clock.tomorrowIso;

  const scored = trains.map((t) => {
    let score = 0;
    const win = evaluateVariantBookingWindow(t, t.classes, isoDate, wantCls, clock);

    if (win && win.departedToday) score -= 500;
    if (!t.isSpecial) score += 42;

    if (wantCls && Array.isArray(t.classes) && t.classes.length > 0) {
      score += t.classes.includes(wantCls) ? 45 : -45;
    }

    if (isTatkalFocus && win) {
      if (win.tatkalState === 'OPEN_NOW' || win.tatkalState === 'OPENS_TODAY') score += 48;
      else if (win.tatkalState === 'OPENED_EARLIER' && t.boardingDayNumber > 1) score -= 22;
    }

    if (/\b(vande\s*bharat|rajdhani|shatabdi|duronto|tejas)\b/i.test(t.trainName)) {
      score += wantFastest ? 32 : 14;
    }

    if (wantMorning && t.depMins >= 300 && t.depMins <= 720) score += 35;
    else if (wantEvening && t.depMins >= 900 && t.depMins <= 1230) score += 35;
    else if (wantNight && (t.depMins >= 1140 || t.depMins <= 120)) score += 35;
    else if (t.depMins >= 360 && t.depMins <= 1365) score += 16;

    if (t.durationMins > 0) {
      score -= t.durationMins / (wantFastest ? 14 : 28);
    }

    return { train: t, win, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return {
    bestTrain: scored[0] ? scored[0].train : null,
    bestWin: scored[0] ? scored[0].win : null,
    runnerUp: scored[1] ? scored[1].train : null
  };
}

function buildProactiveAgentBriefing(userText, latestPlan, isoDate, explicitClass, trains, baseAdvisor, localIntent) {
  const clock = getIstClockContext();
  const activeQuota = String(latestPlan.quota || 'GENERAL').toUpperCase();
  const activeClass = String(explicitClass || latestPlan.travelClass || '').toUpperCase();
  const effectiveCheckClass = explicitClass ? activeClass : '';

  const quickActions = [];
  const alertLines = [];

  const windows = (trains || []).map((t) => ({
    train: t,
    win: evaluateVariantBookingWindow(t, t.classes, isoDate, effectiveCheckClass, clock)
  }));

  const openNowTrains = windows.filter((x) => x.win && x.win.tatkalState === 'OPEN_NOW').map((x) => x.train);
  const opensTodayTrains = windows.filter((x) => x.win && x.win.tatkalState === 'OPENS_TODAY').map((x) => x.train);
  const shiftedEarlierTrains = windows
    .filter((x) => x.win && x.win.tatkalState === 'OPENED_EARLIER' && x.win.dayNum > 1)
    .map((x) => x.train);
  const outsideArpEntries = windows.filter((x) => x.win && x.win.outsideArp);
  const upcomingTodayTrains = windows.filter((x) => x.win && !x.win.departedToday).map((x) => x.train);

  const fmtNos = (arr, limit = 4) =>
    arr
      .slice(0, limit)
      .map((t) => `#${t.trainNumber}`)
      .join(', ') + (arr.length > limit ? ` +${arr.length - limit} more` : '');

  if (activeQuota === 'TATKAL' || activeQuota === 'PREMIUM TATKAL') {
    const checkClsForRule = activeClass || latestPlan.travelClass || '';
    if (TATKAL_EXCLUDED_CLASSES.has(checkClsForRule)) {
      const fallbackCls = checkClsForRule === 'EC' ? 'CC' : '2A';
      alertLines.push(
        `⚠️ IRCTC does not offer ${activeQuota} in ${checkClsForRule}. Switch class to ${fallbackCls} or 3A before arming.`
      );
      quickActions.push({
        id: 'fix-tatkal-class',
        label: `⚡ Switch Class to ${fallbackCls}`,
        onClick: (btn) => {
          const cur = readFormAsPlan();
          fillFormFromPlan({ ...cur, travelClass: fallbackCls });
          sessionRequestedClass = fallbackCls;
          queueDraftSave();
          btn.classList.add('active');
          btn.textContent = `✓ Class Set to ${fallbackCls}`;
          showToast(`Switched Class to ${fallbackCls} for Tatkal!`);
        }
      });
    }

    const psgnCount = Array.isArray(latestPlan.passengers) ? latestPlan.passengers.length : 0;
    if (psgnCount > 4) {
      alertLines.push(
        `⚠️ IRCTC limits Tatkal bookings to 4 passengers per PNR (you currently have ${psgnCount}). Split into two PNRs or use General quota.`
      );
    }

    if (localIntent && localIntent.autoDefaultedTomorrowForTatkal) {
      alertLines.push(
        `📅 Quota set to ${activeQuota} and Journey Date set to tomorrow (${latestPlan.travelDate}).`
      );
    }

    if (trains && trains.length > 0 && isoDate) {
      if (openNowTrains.length > 0) {
        alertLines.push(
          `⚡ Tatkal Booking OPEN NOW (${clock.time12h}): ${openNowTrains.length} train(s) (${fmtNos(openNowTrains)}) have active Tatkal booking for ${latestPlan.travelDate}.`
        );
      } else if (opensTodayTrains.length > 0) {
        alertLines.push(
          `⏰ Tatkal Opens TODAY: ${opensTodayTrains.length} train(s) (${fmtNos(opensTodayTrains)}) open today at 10:00 AM IST (AC) / 11:00 AM IST (Non-AC).`
        );
      } else if (isoDate > clock.tomorrowIso) {
        const sampleWin = windows[0] && windows[0].win;
        const openDateStr = sampleWin ? isoToDdMmYyyy(sampleWin.tatkalDateIso) : '';
        alertLines.push(
          `ℹ️ Tatkal for ${latestPlan.travelDate} is not open yet — it opens ${openDateStr ? `on ${openDateStr} ` : '1 day before train origin '}at 10:00 AM IST (AC) / 11:00 AM IST (Non-AC). Check General Quota for currently open seats.`
        );
        quickActions.push({
          id: 'switch-general',
          label: 'Switch Quota to GENERAL',
          onClick: (btn) => {
            const cur = readFormAsPlan();
            const toggled = cur.quota === 'GENERAL' ? activeQuota : 'GENERAL';
            fillFormFromPlan({ ...cur, quota: toggled });
            sessionRequestedQuota = toggled;
            queueDraftSave();
            btn.classList.toggle('active', toggled === 'GENERAL');
            btn.textContent =
              toggled === 'GENERAL'
                ? `✓ Quota: GENERAL (Tap for ${activeQuota})`
                : 'Switch Quota to GENERAL';
            showToast(`Switched Quota to ${toggled}`);
          }
        });
      }
    }
  } else if (isoDate === clock.tomorrowIso && trains && trains.length > 0) {
    if (openNowTrains.length > 0) {
      const shiftNote =
        shiftedEarlierTrains.length > 0
          ? ` (${shiftedEarlierTrains.length} passing Day-2+ train(s) opened Tatkal earlier.)`
          : '';
      alertLines.push(
        `⚡ Tomorrow Tatkal Update (${clock.time12h}): ${openNowTrains.length} train(s) (${fmtNos(openNowTrains)}) have Tatkal booking OPEN right now for ${latestPlan.travelDate}.${shiftNote} Form Quota is GENERAL — tap below to switch to Tatkal.`
      );
    } else if (opensTodayTrains.length > 0) {
      alertLines.push(
        `⏰ Tomorrow Tatkal Update (${clock.time12h}): ${opensTodayTrains.length} train(s) (${fmtNos(opensTodayTrains)}) have Tatkal opening TODAY at 10:00 AM IST (AC) / 11:00 AM IST (Non-AC). Tap below if you want to arm Tatkal Quota.`
      );
    }

    if (openNowTrains.length > 0 || opensTodayTrains.length > 0) {
      quickActions.push({
        id: 'switch-tatkal-opt-b',
        label: '⚡ Switch Quota to TATKAL',
        onClick: (btn) => {
          const cur = readFormAsPlan();
          const nextQ = cur.quota === 'TATKAL' ? 'GENERAL' : 'TATKAL';
          fillFormFromPlan({ ...cur, quota: nextQ });
          sessionRequestedQuota = nextQ;
          queueDraftSave();
          btn.classList.toggle('active', nextQ === 'TATKAL');
          btn.textContent =
            nextQ === 'TATKAL'
              ? '✓ Quota: TATKAL (Tap for GENERAL)'
              : '⚡ Switch Quota to TATKAL';
          showToast(`Quota switched to ${nextQ}!`);
        }
      });
    }
  } else if (isoDate === clock.todayIso && trains && trains.length > 0) {
    const departedCount = trains.length - upcomingTodayTrains.length;
    if (upcomingTodayTrains.length > 0) {
      alertLines.push(
        `🕒 Same-Day Travel (${clock.time12h}): ${upcomingTodayTrains.length} train(s) still depart later today${
          departedCount > 0 ? ` (${departedCount} earlier train(s) already departed)` : ''
        }. Tatkal is closed for today's origin departures — check General or post-chart Current Availability (CURR_AVBL).`
      );
    } else {
      alertLines.push(
        `⚠️ All ${trains.length} listed direct train(s) for today (${latestPlan.travelDate}) appear to have departed before ${clock.time12h}. Consider searching for tomorrow.`
      );
    }
  } else if (outsideArpEntries.length > 0 && trains && trains.length > 0) {
    const earliestArpIso = outsideArpEntries.map((x) => x.win.arpDateIso).sort()[0];
    alertLines.push(
      `🔔 Outside 60-Day ARP Window: Booking for ${latestPlan.travelDate} opens on ${isoToDdMmYyyy(earliestArpIso)} at 08:00 AM IST (shifted earlier for Day-2/Day-3 trains). Click 🔔 on your preferred train card to arm a Cloud Watchdog email reminder.`
    );
  }

  let topTrainNo = (baseAdvisor && baseAdvisor.topTrainNo) || '';
  let verdict = (baseAdvisor && baseAdvisor.verdict) || '';

  if (trains && trains.length > 0) {
    const picked = scoreAndPickBestTrain(
      trains,
      userText,
      isoDate,
      activeQuota,
      effectiveCheckClass,
      clock
    );
    const best = picked.bestTrain;
    const runner = picked.runnerUp;

    if (best && (!topTrainNo || !trains.some((t) => t.trainNumber === topTrainNo))) {
      topTrainNo = best.trainNumber;
    }

    if (best && !verdict) {
      const clsInfo =
        effectiveCheckClass && best.classes && best.classes.includes(effectiveCheckClass)
          ? ` with ${effectiveCheckClass}`
          : best.classes && best.classes.length > 0
          ? ` (${best.classes.slice(0, 4).join('/')})`
          : '';
      const durInfo = best.duration ? ` in ${best.duration}` : '';
      const s1 = `Top pick: #${best.trainNumber} ${best.trainName} (${best.fromStation} ${best.depTime} → ${best.toStation} ${best.arrTime}${durInfo})${clsInfo}.`;

      let s2 = '';
      if (best.boardingDayNumber > 1) {
        s2 = `Note: Day-${best.boardingDayNumber} boarding halt — its ARP and Tatkal windows open ${
          best.boardingDayNumber - 1
        } day(s) earlier than Day-1 trains.`;
      } else if (runner) {
        const altDur = runner.duration ? ` (${runner.duration})` : '';
        s2 = `Strong backup: #${runner.trainNumber} ${runner.trainName} departing ${runner.fromStation} at ${runner.depTime}${altDur}.`;
      }
      verdict = `${s1}${s2 ? ` ${s2}` : ''}`;
    }
  }

  const baseReplies = (baseAdvisor && Array.isArray(baseAdvisor.suggestedReplies) && baseAdvisor.suggestedReplies) || [];
  let suggestedReplies = [...baseReplies];
  if (suggestedReplies.length === 0 && trains && trains.length > 1) {
    suggestedReplies = ['Show fastest morning train', 'Check 3A class options', 'Show 1-stop connecting trains'];
  }

  const tip = (baseAdvisor && baseAdvisor.tip) || '';
  const clarifyingQuestion = (baseAdvisor && baseAdvisor.clarifyingQuestion) || '';
  const agentAlert = alertLines.join(' ');

  if (
    !agentAlert &&
    !tip &&
    !verdict &&
    !topTrainNo &&
    !clarifyingQuestion &&
    suggestedReplies.length === 0 &&
    quickActions.length === 0
  ) {
    return null;
  }

  return {
    agentAlert,
    tip,
    verdict,
    topTrainNo,
    clarifyingQuestion,
    suggestedReplies: suggestedReplies.slice(0, 4),
    quickActions
  };
}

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
  return { tip, clarifyingQuestion, suggestedReplies, topTrainNo, verdict };
}

function applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, listWrap, advisor) {
  if (!advisorHost || !clarifyHost || !chipsHost) return;

  advisorHost.replaceChildren();
  clarifyHost.replaceChildren();
  chipsHost.replaceChildren();

  const agentAlert = (advisor && advisor.agentAlert) || '';
  const tip = (advisor && advisor.tip) || '';
  const verdict = (advisor && advisor.verdict) || '';
  const topTrainNo = String((advisor && advisor.topTrainNo) || '').trim();
  const question = (advisor && advisor.clarifyingQuestion) || '';
  const replies = (advisor && Array.isArray(advisor.suggestedReplies) && advisor.suggestedReplies) || [];
  const quickActions = (advisor && Array.isArray(advisor.quickActions) && advisor.quickActions) || [];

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

  if (agentAlert || tip || verdict || quickActions.length > 0 || (matchedCard && topTrainNo)) {
    const box = document.createElement('div');
    box.className = 'ai-advisor-box';

    const head = document.createElement('div');
    head.className = 'ai-advisor-head';

    const kicker = document.createElement('span');
    kicker.className = 'ai-advisor-kicker';
    kicker.textContent =
      verdict || topTrainNo || agentAlert ? '✨ AI Train & Quota Advisor' : '✨ AI Rail Advisor';
    head.appendChild(kicker);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'ai-advisor-head-actions';

    for (const act of quickActions) {
      if (!act || typeof act.onClick !== 'function') continue;
      const actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.className = 'ai-advisor-action-btn';
      actBtn.textContent = act.label;
      actBtn.addEventListener('click', () => act.onClick(actBtn));
      actionsWrap.appendChild(actBtn);
    }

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
      actionsWrap.appendChild(pickBtn);
    }

    if (actionsWrap.children.length > 0) head.appendChild(actionsWrap);
    box.appendChild(head);

    if (agentAlert) {
      const alertEl = document.createElement('div');
      alertEl.className = 'ai-advisor-alert';
      alertEl.textContent = agentAlert;
      box.appendChild(alertEl);
    }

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

// --- Chat Rendering: Tool Traces, Live Window Badges, Direct Trains & 1-Stop Cards ---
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
  const renderClock = getIstClockContext();
  let directListWrap = null;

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
                depMins: tr.depMins,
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

      const windowBadge = document.createElement('span');
      windowBadge.className = 'train-window-badge hidden';
      titleRow.appendChild(windowBadge);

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

        const winInfo = evaluateVariantBookingWindow(
          activeVariant,
          tr.classes,
          trainPayload.isoDate,
          requestedClass,
          renderClock
        );
        if (winInfo && winInfo.badge) {
          windowBadge.className = `train-window-badge ${winInfo.badge.tone}`;
          windowBadge.textContent = winInfo.badge.text;
          windowBadge.title = winInfo.badge.title || '';
        } else {
          windowBadge.className = 'train-window-badge hidden';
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
        const sameDest = variants.every((v) => v.toStation === variants[0].toStation);

        variants.forEach((v, idx) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = `stop-chip ${idx === 0 ? 'active' : ''}`.trim();
          chip.textContent = sameOrigin
            ? v.toStation
            : sameDest
            ? v.fromStation
            : `${v.fromStation}→${v.toStation}`;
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
          if (ok) showToast(`Cloud Watchdog armed for both legs via ${conn.hub}!`);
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
      applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, directListWrap, trainPayload.advisor);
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

  const updateAdvisor = (nextAdvisor) => {
    applyAdvisorUiState(advisorHost, clarifyHost, chipsHost, directListWrap, nextAdvisor);
    if (sessionEntry) {
      sessionEntry.trainPayload = { ...(sessionEntry.trainPayload || {}), advisor: nextAdvisor };
      saveChatSession();
    }
  };

  return { div, textNode, sessionEntry, updateAdvisor };
}

function buildSystemInstruction(hasActiveTools = false) {
  const clock = getIstClockContext();
  const currentPlan = readFormAsPlan();
  const isFirstTurn = chatHistory.length === 0;

  const activeChatContext = {
    originCodes: lastFromCodes,
    destinationCodes: lastToCodes,
    classInChat: sessionRequestedClass || null,
    quotaInChat: sessionRequestedQuota || null,
    dateInChat: isFirstTurn ? null : currentPlan.travelDate || null
  };

  const compactSavedTrips = (savedTrips || []).slice(0, 10).map((t) => ({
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
- Call "inspect_train_schedule" when a 5-digit train number is mentioned to verify halts, travel direction, and Day-2/Day-3 shift. If WRONG_DIRECTION or NO_HALT, do NOT put that trainNumber in planUpdates; warn clearly and call "search_direct_trains" if both stations are known.
- Call "save_family_nickname" when asked to save/remember a family nickname.`
    : `Speed Note: Do NOT invent train numbers. Set "searchTrains": true whenever both origin and destination are known and no specific 5-digit trainNumber was selected, or "wantConnecting": true if 1-stop connecting trains are requested.`;

  return `You are Vande Sisters 3.1, a proactive, fast Indian Railways IRCTC AI Agent.
Live IST Clock: Today=${clock.todayIst} | Current Time=${clock.time12h} (${clock.time24h}) | Tomorrow=${clock.tomorrowIst} | Day-After=${clock.dayAfterIst} | 60-Day ARP Opening Cutoff=${clock.arp60DayIst}
Active Chat State: ${JSON.stringify(activeChatContext)}
Saved Family Nicknames: ${JSON.stringify(familyAliases || [])}
Saved Trips: ${JSON.stringify(compactSavedTrips)}
${formContextBlock}

${toolGuidance}

Agent Rules:
1. Understand English, Hindi, Hinglish, voice audio (put verbatim speech in "transcript", else ""), or ticket/timetable images. Keep "reply" concise, crisp, and agentic.
2. IRCTC Booking Window Intelligence (calculated from Train Origin Date = Boarding Date minus (Day - 1)):
   - 60-Day ARP opens at 08:00 AM IST, 60 days prior to train origin date.
   - Tatkal opens 1 day prior to train origin date: 10:00 AM IST for AC (2A, 3A, 3E, CC) and 11:00 AM IST for Non-AC (SL, 2S). Tatkal is NOT offered in 1A or EC, and max 4 passengers are allowed per Tatkal PNR.
   - OPTION B FOR TOMORROW: If the user books for tomorrow (${clock.tomorrowIst}) WITHOUT mentioning Tatkal, keep quota as "GENERAL" (do NOT force TATKAL), and mention in "reply" whether Tatkal is already open right now (after 10/11 AM IST) or opening today at 10/11 AM IST so they can switch if needed.
   - EXPLICIT TATKAL: If the user says "tatkal" (or "premium tatkal"), you MUST set "quota": "TATKAL" (or "PREMIUM TATKAL") in "planUpdates". If no date was given for a Tatkal booking, set "travelDate" to tomorrow ("${isoToDdMmYyyy(clock.tomorrowIso)}").
3. NEVER guess unstated stations or classes:
   - Missing origin -> "fromStationCodes": [], "fromStation": "", "searchTrains": false; ask in "clarifyingQuestion".
   - Missing destination -> "toStationCodes": [], "toStation": "", "searchTrains": false; ask in "clarifyingQuestion".
   - Only set "travelClass" in "planUpdates" if explicitly requested; otherwise "".
   - Set "isNewTrip": true for a brand-new trip request.
4. Multi-terminal cities — include primary express terminals and leave "fromStation"/"toStation" as "" in "planUpdates":
   - Mumbai: ["CSMT","MMCT","LTT","BDTS","DR","DDR","BVI","ADH","TNA","KYN","PNVL","BSR"]
   - Delhi: ["NDLS","NZM","ANVT","DEE","DLI"]
   - Kolkata: ["HWH","SDAH","KOAA"]
   - Bengaluru: ["SBC","YPR","SMVB"]
   - Chennai: ["MAS","MS"]
   - Hyderabad: ["SC","HYB","KCG"]
   - Single-station city/named terminal (e.g. Jaipur -> ["JP"], Pune -> ["PUNE"], Dhaulpur -> ["DHO"]): pass 1-element array and set that code in "planUpdates".
5. When both stations are known, include 2-3 intermediate junction codes in "suggestedHubs".
6. If user selects a train from lastShownTrains (or verified train), set "trainNumber", single "fromStation", single "toStation" in "planUpdates" and "searchTrains": false.
7. Allowed "planUpdates" fields (include ONLY changed/stated fields):
   mode ("NORMAL"|"ARP"), quota ("GENERAL"|"TATKAL"|"PREMIUM TATKAL"|"LADIES"|"LOWER BERTH/SR.CITIZEN"), travelDate ("DD/MM/YYYY"), fromStation, toStation, trainNumber, travelClass ("SL"|"3E"|"3A"|"2A"|"1A"|"CC"|"EC"|"2S"|""), backupClass, paymentMethod ("QR_SCAN"|"CREDIT_CARD"|"NETBANKING"|"E_WALLET"), netbankingBank, foodPreference ("WANT_FOOD"|"NO_FOOD"), reservationChoice ("", "Book, only if all berths are allotted in same coach.", "Book, only if at least 1 lower berth is allotted.", "Book, only if 2 lower berths are allotted."), passengers ([{ "name": "UPPERCASE NAME", "age": "", "gender": "", "berth": "" }]).

Return ONLY valid JSON:
{"transcript":"","reply":"","advisorTip":"","recommendedTrainNumber":"","analystVerdict":"","clarifyingQuestion":"","suggestedReplies":[],"isNewTrip":false,"applyToForm":true,"searchTrains":false,"wantConnecting":false,"fromStationCodes":[],"toStationCodes":[],"suggestedHubs":[],"planUpdates":{}}`;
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

  return { transcript: '', reply: cleanReply, applyToForm: false, searchTrains: false };
}

function enforceDeterministicAgentRules(updates, localIntent, treatAsNewTrip, isFirstChatTurn) {
  const next = updates && typeof updates === 'object' ? { ...updates } : {};
  const clock = getIstClockContext();
  const currentForm = readFormAsPlan();

  if (localIntent && localIntent.explicitQuota) {
    next.quota = localIntent.explicitQuota;
  } else if (
    localIntent &&
    localIntent.relativeTag === 'TOMORROW' &&
    !localIntent.explicitQuota &&
    (treatAsNewTrip || !sessionRequestedQuota)
  ) {
    next.quota = 'GENERAL';
  }

  if (localIntent && localIntent.isoDate && (!next.travelDate || !String(next.travelDate).trim())) {
    next.travelDate = isoToDdMmYyyy(localIntent.isoDate);
  }

  if (localIntent && localIntent.explicitClass && (!next.travelClass || !String(next.travelClass).trim())) {
    next.travelClass = localIntent.explicitClass;
  }

  if (
    localIntent &&
    Array.isArray(localIntent.passengers) &&
    localIntent.passengers.length > 0 &&
    (!Array.isArray(next.passengers) || next.passengers.length === 0)
  ) {
    next.passengers = localIntent.passengers;
  }

  const targetQuota = String(
    next.quota || (treatAsNewTrip ? 'GENERAL' : sessionRequestedQuota || currentForm.quota || 'GENERAL')
  ).toUpperCase();
  const existingDateStr =
    (next.travelDate && String(next.travelDate).trim()) ||
    (!treatAsNewTrip && !isFirstChatTurn ? currentForm.travelDate : '');

  if (
    (targetQuota === 'TATKAL' || targetQuota === 'PREMIUM TATKAL') &&
    !existingDateStr &&
    localIntent &&
    !localIntent.isPureTimingQuestion
  ) {
    next.travelDate = isoToDdMmYyyy(clock.tomorrowIso);
    localIntent.autoDefaultedTomorrowForTatkal = true;
  }

  const resolvedIso = anyDateToIso(next.travelDate || existingDateStr || '');
  if (targetQuota === 'TATKAL' || targetQuota === 'PREMIUM TATKAL') {
    next.mode = 'NORMAL';
  } else if (resolvedIso && resolvedIso === clock.arp60DayIso) {
    next.mode = clock.nowMins < 480 ? 'ARP' : 'NORMAL';
  } else if (resolvedIso && resolvedIso < clock.arp60DayIso && !next.mode) {
    next.mode = 'NORMAL';
  }

  return next;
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
    sessionRequestedQuota = '';
  }

  if (safeUpdates.mode && VALID_MODES.has(String(safeUpdates.mode).toUpperCase())) {
    merged.mode = String(safeUpdates.mode).toUpperCase();
  }
  if (safeUpdates.quota && VALID_QUOTAS.has(String(safeUpdates.quota).toUpperCase())) {
    const q = String(safeUpdates.quota).toUpperCase();
    merged.quota = q;
    sessionRequestedQuota = q;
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

// --- Hedged-Server-Compatible Gemini Caller ---
function getOrderedModelsList() {
  const now = Date.now();
  const healthy = [];
  const cooling = [];
  const total = FREE_GEMINI_MODELS.length;

  for (let offset = 0; offset < total; offset++) {
    const idx = (preferredModelIdx + offset) % total;
    const model = FREE_GEMINI_MODELS[idx];
    if ((modelCooldownUntil.get(model) || 0) > now) cooling.push(model);
    else healthy.push(model);
  }
  return [...healthy, ...cooling];
}

function markModelUsed(modelName) {
  const idx = FREE_GEMINI_MODELS.indexOf(modelName);
  if (idx !== -1) preferredModelIdx = idx;
  if (modelName) {
    modelCooldownUntil.delete(modelName);
    if (activeModelBadge) activeModelBadge.textContent = modelName;
  }
}

function getThinkingLevelForModel(modelName) {
  if (localModelThinkingMode.has(modelName)) {
    return localModelThinkingMode.get(modelName);
  }
  const m = String(modelName || '').toLowerCase();
  if (m.startsWith('gemini-4') || m.startsWith('gemini-3.8')) return 'LOW';
  return 'MINIMAL';
}

async function callGeminiRaw(apiKey, modelName, contents, options = {}) {
  const {
    systemInstructionText = buildSystemInstruction(false),
    tools = null,
    toolMode = 'AUTO',
    jsonMode = true,
    maxOutputTokens = 680,
    timeoutMs = TEXT_CALL_TIMEOUT_MS,
    modelsList = null
  } = options;

  const generationConfig = {
    temperature: 0.1,
    maxOutputTokens
  };

  if (jsonMode && (!tools || tools.length === 0)) {
    generationConfig.responseMimeType = 'application/json';
  }

  const tMode = getThinkingLevelForModel(modelName);
  if (tMode === 'MINIMAL' || tMode === 'LOW') {
    generationConfig.thinkingConfig = { thinkingLevel: tMode };
  }

  const payload = {
    systemInstruction: { parts: [{ text: systemInstructionText }] },
    contents,
    generationConfig
  };

  if (Array.isArray(tools) && tools.length > 0) {
    payload.tools = tools;
    payload.toolConfig = { functionCallingConfig: { mode: toolMode } };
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
        body: JSON.stringify({
          model: modelName,
          models: Array.isArray(modelsList) ? modelsList : getOrderedModelsList(),
          ...payload
        }),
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

    if (
      IS_LOCAL_DEV &&
      resp.status === 400 &&
      tMode !== 'NONE' &&
      /thinking|level|budget|unknown name|invalid value/i.test(msg)
    ) {
      const nextMode = tMode === 'MINIMAL' ? 'LOW' : 'NONE';
      localModelThinkingMode.set(modelName, nextMode);
      return callGeminiRaw(apiKey, modelName, contents, options);
    }

    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }

  const serverUsedModel =
    (data && data._activeModel) || resp.headers.get('X-Active-Gemini-Model') || modelName;
  markModelUsed(serverUsedModel);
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

async function callGeminiWithFallback(
  apiKey,
  contents,
  customSystemInstruction = null,
  quietRetry = false,
  extraOpts = {}
) {
  const ordered = getOrderedModelsList();

  if (!IS_LOCAL_DEV) {
    const data = await callGeminiRaw(apiKey, ordered[0], contents, {
      systemInstructionText: customSystemInstruction || buildSystemInstruction(false),
      tools: null,
      jsonMode: true,
      modelsList: ordered,
      ...extraOpts
    });
    return extractTextFromCandidateData(data);
  }

  let lastErr = null;
  for (let i = 0; i < ordered.length; i++) {
    const model = ordered[i];
    try {
      if (i > 0 && !quietRetry) {
        aiSendBtn.textContent = `Switching model (${i + 1}/${ordered.length})...`;
        updateThinkingBubble('⚡ Switching to fastest available AI model...');
      }
      const data = await callGeminiRaw(apiKey, model, contents, {
        systemInstructionText: customSystemInstruction || buildSystemInstruction(false),
        tools: null,
        jsonMode: true,
        timeoutMs: 4800,
        ...extraOpts
      });
      return extractTextFromCandidateData(data);
    } catch (err) {
      lastErr = err;
      if (err.status === 401 || err.status === 403) throw err;
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
    }
  }
  throw lastErr || new Error('All free Gemini models are temporarily busy.');
}

async function runAgentLoop(apiKey, initialContents, activeTools, timeoutMs, onStatus) {
  const workingContents = [...initialContents];
  const toolTraces = [];
  const sysText = buildSystemInstruction(true);
  const ordered = getOrderedModelsList();

  for (let step = 0; step <= MAX_AGENT_TOOL_STEPS; step++) {
    const forceFinalAnswer = step === MAX_AGENT_TOOL_STEPS;
    const data = await callGeminiRaw(apiKey, ordered[0], workingContents, {
      systemInstructionText: sysText,
      tools: forceFinalAnswer ? null : activeTools,
      toolMode: forceFinalAnswer ? 'NONE' : 'AUTO',
      jsonMode: forceFinalAnswer,
      modelsList: ordered,
      timeoutMs
    });

    const candidateContent =
      data && data.candidates && data.candidates[0] && data.candidates[0].content;
    const parts = Array.isArray(candidateContent && candidateContent.parts)
      ? candidateContent.parts
      : [];
    const fnCallParts = parts.filter((p) => p && p.functionCall && p.functionCall.name);

    if (fnCallParts.length === 0 || forceFinalAnswer) {
      return { rawText: extractTextFromCandidateData(data), toolTraces };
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

    workingContents.push({ role: 'user', parts: responseParts });
    if (onStatus) onStatus('Finalizing answer...');
  }

  return { rawText: '', toolTraces };
}

async function callGeminiSmart(apiKey, contents, activeTools, hasMedia, onStatus) {
  const timeoutMs = hasMedia ? MEDIA_CALL_TIMEOUT_MS : TEXT_CALL_TIMEOUT_MS;

  if (!activeTools || activeTools.length === 0) {
    const rawText = await callGeminiWithFallback(apiKey, contents, buildSystemInstruction(false), false, {
      timeoutMs,
      maxOutputTokens: 650
    });
    return { rawText, toolTraces: [] };
  }

  try {
    return await runAgentLoop(apiKey, contents, activeTools, timeoutMs, onStatus);
  } catch (err) {
    if (err.status === 401 || err.status === 403) throw err;
    const fallbackRaw = await callGeminiWithFallback(apiKey, contents, buildSystemInstruction(false), false, {
      timeoutMs
    });
    return { rawText: fallbackRaw, toolTraces: [] };
  }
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

function buildCompactHistorySnapshot(parsed, toolTraces, compactTrains = null) {
  const compact = {
    reply: parsed.reply || '',
    fromStationCodes: parsed.fromStationCodes || [],
    toStationCodes: parsed.toStationCodes || [],
    planUpdates: parsed.planUpdates || {}
  };
  if (parsed.recommendedTrainNumber) compact.recommendedTrainNumber = parsed.recommendedTrainNumber;
  if (toolTraces && toolTraces.length > 0) compact.toolsUsed = toolTraces.map((t) => t.label);
  if (compactTrains) compact.lastShownTrains = compactTrains;
  return compact;
}

function attachSearchContextToLastModelTurn(compactTrains, advisor = null) {
  for (let i = chatHistory.length - 1; i >= 0; i--) {
    if (chatHistory[i].role === 'model' && chatHistory[i].parts && chatHistory[i].parts[0]) {
      try {
        const obj = JSON.parse(chatHistory[i].parts[0].text || '{}');
        obj.lastShownTrains = compactTrains;
        if (advisor) {
          obj.analystPick = advisor.topTrainNo || '';
          obj.analystVerdict = advisor.verdict || '';
        }
        chatHistory[i].parts[0].text = JSON.stringify(obj);
        saveChatSession();
      } catch (_) {}
      break;
    }
  }
}

// --- Instant Optimistic Form Sync + Parallel Fast-Cutover Execution ---
async function runGeminiAndHandleResponse(
  userParts,
  displayMsg,
  isVoice = false,
  rawPromptText = '',
  hasImage = false
) {
  const geminiKey = IS_LOCAL_DEV ? getGeminiKey() : '';
  const isFirstChatTurn = chatHistory.length === 0;
  const prevRouteWasIncomplete = lastFromCodes.length === 0 || lastToCodes.length === 0;
  const clock = getIstClockContext();

  turnSearchCache = { directSearch: null, connectingSearch: null };

  if (rawPromptText) {
    warmTrainSchedulesInBackground(rawPromptText);
  }

  const localIntent =
    !isVoice && !hasImage && rawPromptText
      ? parseLocalRailwayIntent(rawPromptText, clock)
      : {
          fromCodes: [],
          toCodes: [],
          fromLabel: '',
          toLabel: '',
          isoDate: '',
          relativeTag: '',
          explicitQuota: '',
          explicitClass: '',
          explicitTrainNo: '',
          passengers: [],
          hasTrainNo: false,
          wantsConnecting: false,
          isPureTimingQuestion: false
        };

  let specFrom = localIntent.fromCodes;
  let specTo = localIntent.toCodes;
  if (specFrom.length === 0 && !isFirstChatTurn && lastFromCodes.length > 0 && specTo.length > 0) {
    specFrom = lastFromCodes;
  }
  if (specTo.length === 0 && !isFirstChatTurn && lastToCodes.length > 0 && specFrom.length > 0) {
    specTo = lastToCodes;
  }

  const currentFormBefore = readFormAsPlan();
  const specIsoDate =
    localIntent.isoDate ||
    (localIntent.explicitQuota === 'TATKAL' || localIntent.explicitQuota === 'PREMIUM TATKAL'
      ? !isFirstChatTurn && currentFormBefore.travelDate
        ? anyDateToIso(currentFormBefore.travelDate)
        : clock.tomorrowIso
      : !isFirstChatTurn && currentFormBefore.travelDate
      ? anyDateToIso(currentFormBefore.travelDate)
      : '');

  // 0ms Instant Form Sync: update right-hand panel immediately before network calls finish
  const hasOptimisticFormSignal =
    !localIntent.isPureTimingQuestion &&
    !localIntent.hasTrainNo &&
    (specFrom.length > 0 ||
      specTo.length > 0 ||
      Boolean(localIntent.isoDate) ||
      Boolean(localIntent.explicitQuota) ||
      Boolean(localIntent.explicitClass) ||
      localIntent.passengers.length > 0);

  if (hasOptimisticFormSignal) {
    const optimisticNewTrip =
      (isFirstChatTurn && (specFrom.length > 0 || specTo.length > 0 || Boolean(localIntent.isoDate))) ||
      (localIntent.fromCodes.length > 0 && localIntent.toCodes.length > 0);
    const previewUpdates = enforceDeterministicAgentRules(
      {},
      localIntent,
      optimisticNewTrip,
      isFirstChatTurn
    );
    mergeAndApplyAiUpdates(previewUpdates, specFrom, specTo, true, optimisticNewTrip);
  }

  let speculativeRailPromise = null;
  let speculativeKey = '';
  if (
    specFrom.length > 0 &&
    specTo.length > 0 &&
    !localIntent.hasTrainNo &&
    !localIntent.wantsConnecting &&
    !localIntent.isPureTimingQuestion
  ) {
    speculativeKey = `${[...specFrom].sort().join(',')}|${[...specTo].sort().join(',')}|${specIsoDate || 'ANY'}`;
    speculativeRailPromise = fetchSortedTrains(specFrom, specTo, specIsoDate).catch(() => null);
  }

  const activeTools = selectToolsForTurn(rawPromptText, hasImage, isVoice);
  const hasMedia = Boolean(isVoice || hasImage);

  const userBubble = addChatBubble('user', displayMsg);
  showThinkingBubble(
    isVoice
      ? '🎤 Transcribing & planning...'
      : speculativeRailPromise
      ? '⚡ Loading trains & Tatkal/ARP windows...'
      : '✨ Thinking...'
  );

  const nextContents = [...chatHistory.slice(-6), { role: 'user', parts: userParts }];
  ++activeAnalysisSeq;

  aiSendBtn.disabled = true;
  aiMicBtn.disabled = true;
  aiSendBtn.textContent = isVoice ? 'Listening...' : 'Thinking...';

  try {
    let agentOut = null;
    let usedLocalFastCutover = false;

    const geminiPromise = callGeminiSmart(geminiKey, nextContents, activeTools, hasMedia, (statusText) => {
      aiSendBtn.textContent = statusText;
      updateThinkingBubble(statusText);
    });

    // If RailRadar already has live trains for a direct search, don't let a stalled LLM block the UI past 2.6s
    if (speculativeRailPromise && (!activeTools || activeTools.length === 0) && !hasMedia) {
      const preRail = await speculativeRailPromise;
      if (preRail && preRail.ok && preRail.trains.length > 0) {
        const raceOut = await Promise.race([
          geminiPromise.then((res) => ({ kind: 'gemini', res })).catch((err) => ({ kind: 'err', err })),
          new Promise((r) => setTimeout(() => r({ kind: 'cutover' }), FAST_SEARCH_LLM_GRACE_MS))
        ]);
        if (raceOut.kind === 'gemini') {
          agentOut = raceOut.res;
        } else {
          if (raceOut.kind === 'err' && raceOut.err && (raceOut.err.status === 401 || raceOut.err.status === 403)) {
            throw raceOut.err;
          }
          usedLocalFastCutover = true;
          geminiPromise.catch(() => {}); // Prevent unhandled rejection if slow call finishes later
        }
      }
    }

    if (!agentOut && !usedLocalFastCutover) {
      try {
        agentOut = await geminiPromise;
      } catch (gemErr) {
        if (gemErr && (gemErr.status === 401 || gemErr.status === 403)) {
          throw gemErr;
        }
        const canRecoverLocally = !isVoice && !hasImage && buildLocalFallbackParsedPayload(localIntent, clock);
        if (canRecoverLocally) {
          usedLocalFastCutover = true;
        } else {
          throw gemErr;
        }
      }
    }

    let parsed = null;
    let toolTraces = [];

    if (usedLocalFastCutover) {
      parsed = buildLocalFallbackParsedPayload(localIntent, clock);
      if (activeModelBadge) activeModelBadge.textContent = 'Instant Rail Engine';
    } else {
      const rawJsonText = (agentOut && agentOut.rawText) || '';
      toolTraces = Array.isArray(agentOut && agentOut.toolTraces) ? agentOut.toolTraces : [];
      parsed = extractJsonObject(rawJsonText);

      if (!parsed && rawJsonText && rawJsonText.trim()) {
        const salvaged = salvageBrokenJsonPayload(rawJsonText);
        if (salvaged) {
          parsed = buildLocalFallbackParsedPayload(localIntent, clock) || salvaged;
        } else {
          parsed = {
            transcript: '',
            reply: rawJsonText.trim(),
            applyToForm: false,
            searchTrains: false
          };
        }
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
    let activeLocalIntent = localIntent;
    if (isVoice) {
      const spoken = String(parsed.transcript || '').trim();
      const label = spoken ? `🎤 "${spoken}"` : '🎤 Voice request';
      if (userBubble && userBubble.textNode) userBubble.textNode.textContent = label;
      if (userBubble && userBubble.sessionEntry) userBubble.sessionEntry.text = label;
      if (spoken) {
        promptHistory.push(spoken);
        promptNavIndex = promptHistory.length;
        effectiveUserText = spoken;
        activeLocalIntent = parseLocalRailwayIntent(spoken, clock);
      }
    }

    const baseAdvisor = extractAdvisorFromParsed(parsed);
    const rawUpdates = parsed.planUpdates || {};
    let fromCodes = sanitizeCodeList(parsed.fromStationCodes, rawUpdates.fromStation);
    let toCodes = sanitizeCodeList(parsed.toStationCodes, rawUpdates.toStation);
    const suggestedHubs = sanitizeCodeList(parsed.suggestedHubs);
    const wantConnecting = Boolean(parsed.wantConnecting || activeLocalIntent.wantsConnecting);

    if (fromCodes.length === 0 && turnSearchCache.directSearch) {
      fromCodes = turnSearchCache.directSearch.fromCodes;
    } else if (fromCodes.length === 0 && activeLocalIntent.fromCodes.length > 0) {
      fromCodes = activeLocalIntent.fromCodes;
    }

    if (toCodes.length === 0 && turnSearchCache.directSearch) {
      toCodes = turnSearchCache.directSearch.toCodes;
    } else if (toCodes.length === 0 && activeLocalIntent.toCodes.length > 0) {
      toCodes = activeLocalIntent.toCodes;
    }

    const hasAnyRouteOrDateInput =
      fromCodes.length > 0 ||
      toCodes.length > 0 ||
      Boolean(rawUpdates.travelDate && String(rawUpdates.travelDate).trim()) ||
      Boolean(activeLocalIntent.isoDate) ||
      Boolean(rawUpdates.trainNumber && String(rawUpdates.trainNumber).trim());

    const treatAsNewTrip =
      (isFirstChatTurn && hasAnyRouteOrDateInput) ||
      (Boolean(parsed.isNewTrip) && !prevRouteWasIncomplete && hasAnyRouteOrDateInput);

    if (treatAsNewTrip) {
      lastFromCodes = [];
      lastToCodes = [];
    }

    const enforcedUpdates = enforceDeterministicAgentRules(
      rawUpdates,
      activeLocalIntent,
      treatAsNewTrip,
      isFirstChatTurn
    );
    parsed.planUpdates = enforcedUpdates;

    const historySnapshot = buildCompactHistorySnapshot(parsed, toolTraces);
    chatHistory.push({ role: 'user', parts: [{ text: effectiveUserText }] });
    chatHistory.push({ role: 'model', parts: [{ text: JSON.stringify(historySnapshot) }] });

    let latestPlan = readFormAsPlan();
    const shouldApplyForm =
      parsed.applyToForm !== false || Boolean(activeLocalIntent.explicitQuota || activeLocalIntent.isoDate);
    if (shouldApplyForm && !activeLocalIntent.isPureTimingQuestion) {
      latestPlan = mergeAndApplyAiUpdates(
        enforcedUpdates,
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
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
        );
        return;
      }
      if (connRes.connections.length === 0) {
        addChatBubble(
          'bot',
          `${parsed.reply || ''} Checked hubs [${connRes.hubsChecked.join(', ')}] for ${fromCodes[0]} → ${toCodes[0]} on ${latestPlan.travelDate}, with no 90m–6h transfers found.`,
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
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
          advisor: baseAdvisor,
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
      !activeLocalIntent.isPureTimingQuestion &&
      (Boolean(parsed.searchTrains) ||
        completedPendingRoute ||
        Boolean(
          (activeLocalIntent.fromCodes.length > 0 || activeLocalIntent.explicitQuota || activeLocalIntent.isoDate) &&
            !enforcedUpdates.trainNumber &&
            !latestPlan.trainNumber
        ) ||
        Boolean(turnSearchCache.directSearch && !latestPlan.trainNumber));

    if (!shouldFetchTrains) {
      const noSearchAdvisor = buildProactiveAgentBriefing(
        effectiveUserText,
        latestPlan,
        isoDate,
        sessionRequestedClass,
        [],
        baseAdvisor,
        activeLocalIntent
      );
      addChatBubble(
        'bot',
        parsed.reply || 'Updated your trip details.',
        noSearchAdvisor || toolTraces.length > 0 ? { advisor: noSearchAdvisor, toolTraces } : null
      );
      showToast('Processed request!');
      return;
    }

    aiSendBtn.textContent = 'Finding trains...';
    updateThinkingBubble('🚄 Loading live direct trains...');

    try {
      const normFrom = prioritizePrimaryTerminals(sanitizeCodeList(fromCodes));
      const normTo = prioritizePrimaryTerminals(sanitizeCodeList(toCodes));
      const finalKey = `${[...normFrom].sort().join(',')}|${[...normTo].sort().join(',')}|${isoDate || 'ANY'}`;

      let rr = null;
      if (turnSearchCache.directSearch && turnSearchCache.directSearch.rr && turnSearchCache.directSearch.rr.ok) {
        rr = turnSearchCache.directSearch.rr;
      } else if (speculativeRailPromise && speculativeKey === finalKey) {
        rr = await speculativeRailPromise;
      }
      if (!rr) {
        rr = await fetchSortedTrains(normFrom, normTo, isoDate);
      }

      if (!rr.ok) {
        if (rr.missingKey && IS_LOCAL_DEV) apiKeyPanel.classList.remove('hidden');
        addChatBubble(
          'bot',
          `${parsed.reply || 'Details filled on the right.'}\n\nNote: ${rr.error}`,
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
        );
        return;
      }

      if (rr.trains.length === 0) {
        if (isoDate && !IS_LOCAL_DEV) {
          aiSendBtn.textContent = 'Checking 1-stop hubs...';
          updateThinkingBubble('🔀 No direct trains — checking 1-stop junctions...');
          const connRes = await fetchConnectingJourneys(normFrom[0], normTo[0], isoDate, suggestedHubs);
          if (connRes.ok && connRes.connections.length > 0) {
            addChatBubble(
              'bot',
              `No direct trains found between [${rr.checkedFromCodes.join(', ')}] and [${rr.checkedToCodes.join(', ')}] on ${latestPlan.travelDate}. Here are the best 1-stop connecting routes:`,
              {
                connections: connRes.connections,
                hubsChecked: connRes.hubsChecked,
                requestedClass: sessionRequestedClass,
                advisor: baseAdvisor,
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
          baseAdvisor || toolTraces.length > 0 ? { advisor: baseAdvisor, toolTraces } : null
        );
        return;
      }

      const fullAdvisor = buildProactiveAgentBriefing(
        effectiveUserText,
        latestPlan,
        isoDate,
        sessionRequestedClass,
        rr.trains,
        baseAdvisor,
        activeLocalIntent
      );

      attachSearchContextToLastModelTurn(summarizeTrainsForContext(rr.trains), fullAdvisor);

      addChatBubble(
        'bot',
        parsed.reply || 'Details filled! Click Seats ↗, 🔔 Watch, or Select to load a train:',
        {
          trains: rr.trains,
          requestedClass: sessionRequestedClass,
          fromCodes: rr.checkedFromCodes,
          toCodes: rr.checkedToCodes,
          isoDate,
          suggestedHubs,
          advisor: fullAdvisor,
          toolTraces
        }
      );
      showToast(
        `Found ${rr.trains.length} train(s) across [${rr.checkedToCodes.join(', ')}] — click Seats ↗, 🔔, or Select!`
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

  if (
    !hadImage &&
    promptText &&
    typeof window.__vandeTryConversationalPlanner === 'function' &&
    window.__vandeTryConversationalPlanner(promptText)
  ) {
    await window.__vandeRunConversationalPlanner(promptText);
    return;
  }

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
  sessionRequestedQuota = '';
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

// === ADDITIVE CONVERSATIONAL TRIP-PLANNING AGENT & MULTI-LEG ITINERARY ENGINE ===
(function initVandeConversationalTripPlanner() {
  const PLANNER_SESSION_KEY = 'vande_planner_session_v32';
  const ACTION_OPEN_TAG = '<<<VANDE_PLAN_JSON>>>';
  const ACTION_CLOSE_TAG = '<<<END_VANDE_PLAN_JSON>>>';

  let activeTripItinerary = null;
  let restoringSession = false;

  // 1. Register non-station tourist railheads & ensure full 12-halt Mumbai MMR map
  const RAILHEAD_GUIDE_MAP = {
    nainital: { codes: ['KGM', 'HDW'], note: 'Nainital has no railway station — nearest railhead is Kathgodam (KGM), ~35 km / 1–1.5 hrs by taxi.' },
    bhimtal: { codes: ['KGM'], note: 'Nearest railhead for Bhimtal is Kathgodam (KGM), ~22 km / 45 mins by road.' },
    'jim corbett': { codes: ['RMR', 'KGM'], note: 'Nearest railhead for Jim Corbett is Ramnagar (RMR), ~12 km from park gates.' },
    corbett: { codes: ['RMR', 'KGM'], note: 'Nearest railhead for Jim Corbett is Ramnagar (RMR).' },
    manali: { codes: ['CDG', 'UMB'], note: 'Manali has no broad-gauge station — travel by train to Chandigarh (CDG), then ~6.5–7.5 hrs by cab/Volvo.' },
    kasol: { codes: ['CDG', 'UMB'], note: 'Nearest major railhead for Kasol/Parvati Valley is Chandigarh (CDG), ~6.5 hrs by road.' },
    shimla: { codes: ['KLK', 'CDG'], note: 'Broad-gauge trains run to Kalka (KLK) — connect via the Kalka–Shimla Toy Train or a ~2.5–3 hr cab.' },
    mussoorie: { codes: ['DDN', 'HW'], note: 'Nearest railhead for Mussoorie is Dehradun (DDN), ~35 km / 1.5 hrs uphill by taxi.' },
    rishikesh: { codes: ['YNRK', 'HW'], note: 'Nearest railheads are Yog Nagari Rishikesh (YNRK) and Haridwar (HW, ~25 km / 45 mins).' },
    kedarnath: { codes: ['YNRK', 'HW'], note: 'Nearest railheads for Kedarnath are Yog Nagari Rishikesh (YNRK) & Haridwar (HW), followed by road travel to Sonprayag/Gaurikund.' },
    badrinath: { codes: ['YNRK', 'HW'], note: 'Nearest railheads for Badrinath are Yog Nagari Rishikesh (YNRK) & Haridwar (HW).' },
    darjeeling: { codes: ['NJP'], note: 'Nearest major railhead for Darjeeling is New Jalpaiguri (NJP), ~70 km / 3 hrs by taxi or Toy Train.' },
    gangtok: { codes: ['NJP'], note: 'Sikkim has no railway station yet — take a train to New Jalpaiguri (NJP), ~120 km / 4–4.5 hrs by cab.' },
    ooty: { codes: ['MTP', 'CBE'], note: 'Mainline trains go to Coimbatore (CBE) or Mettupalayam (MTP, Nilgiri Mountain Railway / 1.5–2.5 hr cab).' },
    coonoor: { codes: ['MTP', 'CBE'], note: 'Nearest mainline railheads are Mettupalayam (MTP) and Coimbatore (CBE).' },
    munnar: { codes: ['AWY', 'ERS'], note: 'Munnar has no station — nearest railheads are Aluva (AWY) & Ernakulam (ERS), ~110–125 km / 3.5–4 hrs by road.' },
    coorg: { codes: ['MYS'], note: 'Coorg (Madikeri) has no station — nearest railhead is Mysuru (MYS), ~115 km / 2.5–3 hrs by cab.' },
    kodaikanal: { codes: ['KQN', 'MDU'], note: 'Nearest railheads are Kodai Road (KQN, ~80 km / 2 hrs) and Madurai (MDU, ~115 km / 3 hrs).' },
    'mount abu': { codes: ['ABR'], note: 'Nearest railhead for Mount Abu is Abu Road (ABR), ~28 km / 45–60 mins uphill.' },
    ranthambore: { codes: ['SWM'], note: 'Nearest railhead for Ranthambore National Park is Sawai Madhopur (SWM), ~11 km from safari zones.' },
    shirdi: { codes: ['SNSI', 'KPG', 'MMR'], note: 'Direct station is Sainagar Shirdi (SNSI), with frequent mainline halts at Kopargaon (KPG, 16 km) & Manmad (MMR, 58 km).' },
    mahabaleshwar: { codes: ['PUNE', 'STR'], note: 'Nearest major railhead is Pune (PUNE, ~120 km / 3 hrs) or Satara (STR, ~55 km).' },
    lonavala: { codes: ['LNL'], note: 'Direct railway station: Lonavala (LNL).' },
    'statue of unity': { codes: ['EKNR', 'BRC'], note: 'Direct station is Ekta Nagar (EKNR), or Vadodara (BRC, ~90 km / 1.5 hrs by road).' },
    kevadia: { codes: ['EKNR', 'BRC'], note: 'Direct station is Ekta Nagar (EKNR), or Vadodara (BRC).' },
    khajuraho: { codes: ['KURJ', 'JHS'], note: 'Direct station is Khajuraho (KURJ), or Virangana Lakshmibai Jhansi (JHS, ~175 km / 3.5 hrs).' },
    hampi: { codes: ['HPT'], note: 'Nearest railhead for Hampi is Hosapete (HPT), ~13 km / 25 mins away.' },
    pondicherry: { codes: ['PDY', 'VM', 'MS'], note: 'Direct station is Puducherry (PDY), with frequent connections via Villupuram (VM, 38 km) or Chennai.' },
    puducherry: { codes: ['PDY', 'VM', 'MS'], note: 'Direct station is Puducherry (PDY), or Villupuram (VM).' },
    tirupati: { codes: ['TPTY', 'RU'], note: 'Direct station is Tirupati (TPTY) and major junction Renigunta (RU, 10 km).' },
    somnath: { codes: ['VRL'], note: 'Nearest major station for Somnath is Veraval (VRL), ~7 km / 15 mins.' },
    dwarka: { codes: ['DWK'], note: 'Direct railway station: Dwarka (DWK).' },
    kashmir: { codes: ['SVDK', 'JAT'], note: 'Mainline express trains run to Shri Mata Vaishno Devi Katra (SVDK) & Jammu Tawi (JAT) for onward Kashmir Valley connections.' },
    srinagar: { codes: ['SVDK', 'JAT'], note: 'Mainline express railheads are Katra (SVDK) and Jammu Tawi (JAT).' },
    dharamshala: { codes: ['PTKC', 'PTK'], note: 'Nearest major broad-gauge railhead is Pathankot Cantt (PTKC), ~85 km / 2.5–3 hrs by taxi.' },
    mcleodganj: { codes: ['PTKC', 'PTK'], note: 'Nearest major broad-gauge railhead is Pathankot Cantt (PTKC), ~90 km / 3 hrs by road.' }
  };

  if (typeof FAST_CITY_MAP !== 'undefined') {
    for (const [place, info] of Object.entries(RAILHEAD_GUIDE_MAP)) {
      if (!FAST_CITY_MAP[place]) FAST_CITY_MAP[place] = info.codes;
    }
    if (typeof FAST_CITY_KEYS_DESC !== 'undefined' && Array.isArray(FAST_CITY_KEYS_DESC)) {
      FAST_CITY_KEYS_DESC.splice(
        0,
        FAST_CITY_KEYS_DESC.length,
        ...Object.keys(FAST_CITY_MAP).sort((a, b) => b.length - a.length)
      );
    }
  }

  try {
    if (!localStorage.getItem('vande_mumbai_cache_migrated_v6')) {
      localStorage.removeItem('vande_railradar_route_cache_v5');
      localStorage.setItem('vande_mumbai_cache_migrated_v6', '1');
    }
  } catch (_) {}

  // 2. Inject Rich Markdown & Multi-Leg Itinerary Styles
  if (!document.getElementById('vandePlannerStyles')) {
    const st = document.createElement('style');
    st.id = 'vandePlannerStyles';
    st.textContent = `
      .vande-md p { margin: 0 0 8px; line-height: 1.55; }
      .vande-md p:last-child { margin-bottom: 0; }
      .vande-md h3, .vande-md h4 {
        margin: 10px 0 5px;
        font-size: 13.2px;
        font-weight: 800;
        color: #fdba74;
        letter-spacing: 0.01em;
      }
      .vande-md h3:first-child, .vande-md h4:first-child { margin-top: 0; }
      .vande-md ul, .vande-md ol { margin: 5px 0 9px 18px; padding: 0; }
      .vande-md li { margin-bottom: 4px; line-height: 1.48; }
      .vande-md code {
        font-family: var(--font-mono, monospace);
        font-size: 11.2px;
        font-weight: 700;
        padding: 1px 5px;
        border-radius: 5px;
        background: rgba(30, 58, 138, 0.45);
        color: #bfdbfe;
        border: 1px solid rgba(96, 165, 250, 0.35);
      }
      .vande-md blockquote {
        margin: 7px 0;
        padding: 6px 10px;
        border-left: 3px solid #fb923c;
        background: rgba(249, 115, 22, 0.1);
        border-radius: 0 7px 7px 0;
        color: #ffedd5;
        font-size: 12px;
      }
      .vande-md-table-wrap { overflow-x: auto; margin: 8px 0; }
      .vande-md table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11.5px;
        background: rgba(15, 23, 42, 0.55);
        border-radius: 8px;
        overflow: hidden;
      }
      .vande-md th, .vande-md td {
        padding: 5px 8px;
        border: 1px solid rgba(148, 163, 184, 0.22);
        text-align: left;
      }
      .vande-md th { background: rgba(30, 58, 138, 0.42); color: #fed7aa; font-weight: 800; }
      .vande-itinerary-board {
        margin-top: 10px;
        padding: 11px 12px;
        border-radius: 12px;
        background: linear-gradient(155deg, rgba(15, 23, 42, 0.92) 0%, rgba(23, 37, 84, 0.68) 100%);
        border: 1px solid rgba(96, 165, 250, 0.45);
      }
      .vande-itin-title {
        font-size: 12px;
        font-weight: 800;
        color: #93c5fd;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 8px;
      }
      .vande-itin-leg {
        padding: 9px 10px;
        border-radius: 9px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.25);
        margin-bottom: 7px;
      }
      .vande-itin-leg:last-child { margin-bottom: 0; }
      .vande-itin-leg.loaded { border-color: rgba(52, 211, 153, 0.7); }
      .vande-itin-leg-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }
      .vande-itin-leg-name { font-size: 12.2px; font-weight: 800; color: #f8fafc; }
      .vande-itin-leg-meta { font-size: 11.4px; color: #cbd5e1; margin-top: 3px; }
      .vande-itin-leg-note { font-size: 11.2px; color: #fed7aa; margin-top: 4px; }
      .vande-itin-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
    `;
    document.head.appendChild(st);
  }

  // 3. Safe DOM-Only Rich Markdown Renderer (Zero raw innerHTML)
  function appendInlineMarkdown(parent, text) {
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
    let lastIdx = 0;
    let m;
    while ((m = tokenRe.exec(text)) !== null) {
      if (m.index > lastIdx) {
        parent.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
      }
      const tok = m[0];
      if (tok.startsWith('**') && tok.endsWith('**')) {
        const b = document.createElement('strong');
        b.textContent = tok.slice(2, -2);
        parent.appendChild(b);
      } else if (tok.startsWith('`') && tok.endsWith('`')) {
        const c = document.createElement('code');
        c.textContent = tok.slice(1, -1);
        parent.appendChild(c);
      } else if (tok.startsWith('*') && tok.endsWith('*')) {
        const em = document.createElement('em');
        em.textContent = tok.slice(1, -1);
        parent.appendChild(em);
      }
      lastIdx = tokenRe.lastIndex;
    }
    if (lastIdx < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  function renderSafeMarkdownInto(container, rawText) {
    if (!container) return;
    container.replaceChildren();
    container.classList.add('vande-md');

    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    let i = 0;

    while (i < lines.length) {
      const trimmed = lines[i].trim();
      if (!trimmed) {
        i++;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const h = document.createElement(hMatch[1].length <= 2 ? 'h3' : 'h4');
        appendInlineMarkdown(h, hMatch[2].trim());
        container.appendChild(h);
        i++;
        continue;
      }

      if (trimmed.startsWith('>')) {
        const bq = document.createElement('blockquote');
        const parts = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          parts.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        appendInlineMarkdown(bq, parts.join(' '));
        container.appendChild(bq);
        continue;
      }

      if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|\s*[-:]+/.test(lines[i + 1].trim())) {
        const parseRow = (r) =>
          r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
        const headers = parseRow(lines[i]);
        i += 2;
        const wrap = document.createElement('div');
        wrap.className = 'vande-md-table-wrap';
        const tbl = document.createElement('table');
        const thead = document.createElement('thead');
        const trH = document.createElement('tr');
        headers.forEach((hTxt) => {
          const th = document.createElement('th');
          appendInlineMarkdown(th, hTxt);
          trH.appendChild(th);
        });
        thead.appendChild(trH);
        tbl.appendChild(thead);

        const tbody = document.createElement('tbody');
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          const cells = parseRow(lines[i]);
          const tr = document.createElement('tr');
          cells.forEach((cTxt) => {
            const td = document.createElement('td');
            appendInlineMarkdown(td, cTxt);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
          i++;
        }
        tbl.appendChild(tbody);
        wrap.appendChild(tbl);
        container.appendChild(wrap);
        continue;
      }

      const isUl = /^[-*•]\s+/.test(trimmed);
      const isOl = /^\d+[.)]\s+/.test(trimmed);
      if (isUl || isOl) {
        const listEl = document.createElement(isOl ? 'ol' : 'ul');
        while (i < lines.length) {
          const cur = lines[i].trim();
          const mItem = isOl ? cur.match(/^\d+[.)]\s+(.+)$/) : cur.match(/^[-*•]\s+(.+)$/);
          if (!mItem) break;
          const li = document.createElement('li');
          appendInlineMarkdown(li, mItem[1]);
          listEl.appendChild(li);
          i++;
        }
        container.appendChild(listEl);
        continue;
      }

      const pLines = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (
          !cur ||
          /^#{1,4}\s+/.test(cur) ||
          cur.startsWith('>') ||
          cur.startsWith('|') ||
          /^[-*•]\s+/.test(cur) ||
          /^\d+[.)]\s+/.test(cur)
        ) {
          break;
        }
        pLines.push(cur);
        i++;
      }
      if (pLines.length > 0) {
        const p = document.createElement('p');
        appendInlineMarkdown(p, pLines.join(' '));
        container.appendChild(p);
      }
    }
  }

  // 4. Interactive Multi-Leg / Round-Trip Itinerary Card Renderer
  function computeLegWindowBadge(travelDateStr, travelClass, clock) {
    const iso = anyDateToIso(travelDateStr || '');
    if (!iso) return null;
    const arpIso = addDaysToIsoString(iso, -60);
    const tatkalIso = addDaysToIsoString(iso, -1);
    const isNonAc = ['SL', '2S'].includes(String(travelClass || '').toUpperCase());
    const tatkalOpenMins = isNonAc ? 660 : 600;
    const openLbl = isNonAc ? '11:00 AM' : '10:00 AM';

    if (arpIso > clock.todayIso || (arpIso === clock.todayIso && clock.nowMins < 480)) {
      return { text: `ARP Opens ${isoToDdMmYyyy(arpIso)} 8 AM`, tone: 'upcoming' };
    }
    if (tatkalIso === clock.todayIso) {
      return clock.nowMins >= tatkalOpenMins
        ? { text: '⚡ Tatkal Open Now', tone: 'open' }
        : { text: `⏰ Tatkal Today ${openLbl}`, tone: 'upcoming' };
    }
    if (iso >= clock.todayIso) {
      return { text: '✓ General Open Now', tone: 'open' };
    }
    return null;
  }

  function renderItineraryBoardInto(hostEl, itinerary) {
    if (!hostEl || !itinerary || !Array.isArray(itinerary.legs) || itinerary.legs.length === 0) return;
    hostEl.replaceChildren();

    const clock = getIstClockContext();
    const wrap = document.createElement('div');
    wrap.className = 'vande-itinerary-board';

    const title = document.createElement('div');
    title.className = 'vande-itin-title';
    title.textContent = `🗺️ ${itinerary.title || 'Staged Multi-Leg Trip Plan'}`;
    wrap.appendChild(title);

    itinerary.legs.forEach((leg, idx) => {
      const card = document.createElement('div');
      card.className = 'vande-itin-leg';

      const top = document.createElement('div');
      top.className = 'vande-itin-leg-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'vande-itin-leg-name';
      const fromLbl = leg.fromCity || (leg.fromStationCodes && leg.fromStationCodes[0]) || leg.fromStation || '?';
      const toLbl = leg.toCity || (leg.toStationCodes && leg.toStationCodes[0]) || leg.toStation || '?';
      nameEl.textContent = `${leg.legLabel || `Leg ${idx + 1}`}: ${fromLbl} → ${toLbl}`;
      top.appendChild(nameEl);

      const badgeInfo = computeLegWindowBadge(leg.travelDate, leg.travelClass, clock);
      if (badgeInfo) {
        const b = document.createElement('span');
        b.className = `train-window-badge ${badgeInfo.tone}`;
        b.textContent = badgeInfo.text;
        top.appendChild(b);
      }
      card.appendChild(top);

      const meta = document.createElement('div');
      meta.className = 'vande-itin-leg-meta';
      const metaBits = [
        leg.travelDate ? `📅 ${leg.travelDate}` : '📅 Date TBD',
        leg.travelClass ? `Class: ${leg.travelClass}` : '',
        leg.quota ? `Quota: ${leg.quota}` : '',
        leg.trainNumber ? `Train #${leg.trainNumber}` : ''
      ].filter(Boolean);
      meta.textContent = metaBits.join(' · ');
      card.appendChild(meta);

      if (leg.notes) {
        const noteEl = document.createElement('div');
        noteEl.className = 'vande-itin-leg-note';
        noteEl.textContent = `💡 ${leg.notes}`;
        card.appendChild(noteEl);
      }

      const actions = document.createElement('div');
      actions.className = 'vande-itin-actions';

      const fromCodes = sanitizeCodeList(leg.fromStationCodes, leg.fromStation);
      const toCodes = sanitizeCodeList(leg.toStationCodes, leg.toStation);

      if (fromCodes.length > 0 && toCodes.length > 0) {
        const showTrainsBtn = document.createElement('button');
        showTrainsBtn.type = 'button';
        showTrainsBtn.className = 'btn-sm btn-light';
        showTrainsBtn.textContent = '🚄 Show Live Trains';
        showTrainsBtn.addEventListener('click', async () => {
          showTrainsBtn.disabled = true;
          showTrainsBtn.textContent = 'Loading trains...';
          try {
            const iso = anyDateToIso(leg.travelDate || '');
            const rr = await fetchSortedTrains(fromCodes, toCodes, iso);
            if (!rr.ok || rr.trains.length === 0) {
              showToast(rr.error || `No direct trains found for ${fromLbl} → ${toLbl}.`, true);
              return;
            }
            lastFromCodes = rr.checkedFromCodes;
            lastToCodes = rr.checkedToCodes;
            if (leg.travelClass && VALID_CLASSES.has(leg.travelClass)) {
              sessionRequestedClass = leg.travelClass;
            }
            const legPlan = {
              ...readFormAsPlan(),
              travelDate: leg.travelDate || readFormAsPlan().travelDate,
              quota: leg.quota || 'GENERAL',
              travelClass: leg.travelClass || readFormAsPlan().travelClass
            };
            const legAdvisor = buildProactiveAgentBriefing(
              `${fromLbl} to ${toLbl}`,
              legPlan,
              iso,
              leg.travelClass || sessionRequestedClass,
              rr.trains,
              null,
              null
            );
            const headingMd = `Live direct trains for **${leg.legLabel || `Leg ${idx + 1}`} (${fromLbl} → ${toLbl})**${
              leg.travelDate ? ` on **${leg.travelDate}**` : ''
            }:`;
            const b = addChatBubble('bot', headingMd, {
              trains: rr.trains,
              requestedClass: leg.travelClass || sessionRequestedClass,
              fromCodes: rr.checkedFromCodes,
              toCodes: rr.checkedToCodes,
              isoDate: iso,
              advisor: legAdvisor
            });
            renderSafeMarkdownInto(b.textNode, headingMd);
            persistPlannerSession();
          } finally {
            showTrainsBtn.disabled = false;
            showTrainsBtn.textContent = '🚄 Show Live Trains';
          }
        });
        actions.appendChild(showTrainsBtn);
      }

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn-sm btn-blue';
      loadBtn.textContent = '📋 Load into IRCTC Form';
      loadBtn.addEventListener('click', () => {
        const cur = readFormAsPlan();
        const iso = anyDateToIso(leg.travelDate || '');
        const nextQuota =
          leg.quota && VALID_QUOTAS.has(String(leg.quota).toUpperCase())
            ? String(leg.quota).toUpperCase()
            : cur.quota || 'GENERAL';
        const nextMode = nextQuota.includes('TATKAL')
          ? 'NORMAL'
          : iso && iso === clock.arp60DayIso && clock.nowMins < 480
          ? 'ARP'
          : 'NORMAL';

        const nextPlan = {
          ...cur,
          mode: nextMode,
          quota: nextQuota,
          fromStation: leg.fromStation || (fromCodes.length === 1 ? fromCodes[0] : fromCodes[0] || cur.fromStation),
          toStation: leg.toStation || (toCodes.length === 1 ? toCodes[0] : toCodes[0] || cur.toStation),
          travelDate: iso ? isoToDdMmYyyy(iso) : cur.travelDate,
          trainNumber: leg.trainNumber || '',
          travelClass:
            leg.travelClass && VALID_CLASSES.has(String(leg.travelClass).toUpperCase())
              ? String(leg.travelClass).toUpperCase()
              : cur.travelClass
        };
        if (Array.isArray(itinerary.passengers) && itinerary.passengers.length > 0) {
          nextPlan.passengers = itinerary.passengers;
        }
        fillFormFromPlan(nextPlan);
        queueDraftSave();

        wrap.querySelectorAll('.vande-itin-leg').forEach((el) => el.classList.remove('loaded'));
        wrap.querySelectorAll('.btn-blue').forEach((b) => {
          b.textContent = '📋 Load into IRCTC Form';
        });
        card.classList.add('loaded');
        loadBtn.textContent = '✓ Loaded in Form';
        showToast(`Loaded ${leg.legLabel || `Leg ${idx + 1}`} (${nextPlan.fromStation} → ${nextPlan.toStation}) into form!`);
      });
      actions.appendChild(loadBtn);

      card.appendChild(actions);
      wrap.appendChild(card);
    });

    hostEl.appendChild(wrap);
  }

  // 5. Persistent Session Save & Restore Across Page Refreshes (Until Reset Is Clicked)
  function persistPlannerSession() {
    if (restoringSession) return;
    try {
      const stripActions = (msg) => {
        if (!msg) return msg;
        const copy = { ...msg };
        if (copy.trainPayload && copy.trainPayload.advisor) {
          const cleanAdv = { ...copy.trainPayload.advisor };
          delete cleanAdv.quickActions;
          copy.trainPayload = { ...copy.trainPayload, advisor: cleanAdv };
        }
        return copy;
      };
      localStorage.setItem(
        PLANNER_SESSION_KEY,
        JSON.stringify({
          messages: sessionMessages.slice(-28).map(stripActions),
          chatHistory: chatHistory.slice(-18),
          promptHistory: promptHistory.slice(-40),
          lastFromCodes,
          lastToCodes,
          sessionRequestedClass,
          sessionRequestedQuota,
          activeTripItinerary
        })
      );
    } catch (_) {}
  }

  function restorePlannerSession() {
    try {
      const raw = localStorage.getItem(PLANNER_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.messages) || saved.messages.length === 0) return;

      restoringSession = true;
      chatHistory = Array.isArray(saved.chatHistory) ? saved.chatHistory : [];
      promptHistory = Array.isArray(saved.promptHistory) ? saved.promptHistory : [];
      promptNavIndex = promptHistory.length;
      lastFromCodes = Array.isArray(saved.lastFromCodes) ? saved.lastFromCodes : [];
      lastToCodes = Array.isArray(saved.lastToCodes) ? saved.lastToCodes : [];
      sessionRequestedClass = saved.sessionRequestedClass || '';
      sessionRequestedQuota = saved.sessionRequestedQuota || '';
      activeTripItinerary = saved.activeTripItinerary || null;
      sessionMessages = [];

      aiChatLog.replaceChildren();
      addChatBubble('bot', WELCOME_MSG, null, { persist: false, scroll: false });

      for (const m of saved.messages) {
        if (!m || !m.role) continue;
        const b = addChatBubble(m.role, m.text || '', m.trainPayload || null, {
          persist: true,
          scroll: false
        });
        if (m.role === 'bot') {
          renderSafeMarkdownInto(b.textNode, m.text || '');
          if (m.trainPayload && m.trainPayload.itinerary) {
            const itinHost = document.createElement('div');
            b.textNode.insertAdjacentElement('afterend', itinHost);
            renderItineraryBoardInto(itinHost, m.trainPayload.itinerary);
          }
        }
      }
      aiChatLog.scrollTop = aiChatLog.scrollHeight;
    } catch (_) {
    } finally {
      restoringSession = false;
    }
  }

  if (resetChatBtn) {
    resetChatBtn.addEventListener('click', () => {
      activeTripItinerary = null;
      try {
        localStorage.removeItem(PLANNER_SESSION_KEY);
      } catch (_) {}
    });
  }

  // 6. Intent Classifier: Express Booking Command vs. Conversational Trip Planning
  function findMentionedRailheadNotes(text) {
    const lower = String(text || '').toLowerCase();
    const notes = [];
    for (const [place, info] of Object.entries(RAILHEAD_GUIDE_MAP)) {
      const esc = place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${esc}\\b`, 'i').test(lower)) {
        notes.push(info.note);
      }
    }
    return notes;
  }

  function classifyConversationalIntent(promptText, localIntent) {
    const raw = String(promptText || '').trim();
    const railheadNotes = findMentionedRailheadNotes(raw);

    const isRoundTrip =
      /\b(round\s*trip|return(?:ing)?|back\s+on|wapas|both\s+ways|onward\s+and|and\s+then\s+to|multi[\s-]*city)\b/i.test(
        raw
      );

    const hasConversationalCue =
      raw.includes('?') ||
      railheadNotes.length > 0 ||
      isRoundTrip ||
      Boolean(
        activeTripItinerary &&
          /\b(return|onward|leg\s*[123]|both\s+legs|shift|itinerary|day\s*\d|lock)\b/i.test(raw)
      ) ||
      /\b(where\s+should|where\s+can|suggest|recommend|plan\s+a|trip\s+plan|itinerary|places\s+to|holiday|vacation|weekend|for\s+\d+\s+days|\d+\s+days\s+trip|parents|elders|senior|weather|comfortable|compare|which\s+is\s+better|which\s+train|best\s+way|how\s+to\s+reach|how\s+do\s+we|what\s+if|waitlist|advice|help\s+me\s+plan|hello|hi\b|namaste|thanks|thank\s+you)\b/i.test(
        raw
      );

    const hasExplicitBookingVerb = /\b(load|fill\s+form|arm|lock\s+in|let'?s\s+book|book\s+this)\b/i.test(raw);
    const hasCompleteSingleRoute =
      localIntent.fromCodes.length > 0 && localIntent.toCodes.length > 0 && !isRoundTrip;

    const isBrainstormingOnly =
      hasConversationalCue && !hasExplicitBookingVerb && (!hasCompleteSingleRoute || raw.includes('?'));

    return {
      isConversational: hasConversationalCue,
      isRoundTrip,
      isBrainstormingOnly,
      railheadNotes
    };
  }

  function buildConversationalPlannerInstruction(railheadNotes) {
    const clock = getIstClockContext();
    const currentPlan = readFormAsPlan();
    const compactSavedTrips = (savedTrips || []).slice(0, 8).map((t) => ({
      name: t.name,
      from: t.plan && t.plan.fromStation,
      to: t.plan && t.plan.toStation,
      train: t.plan && t.plan.trainNumber,
      cls: t.plan && t.plan.travelClass
    }));

    return `You are Vande Sisters 3.1, a warm, sharp, conversational Indian Railways Trip-Planning Collaborator & IRCTC Concierge.
Live IST Clock: Today=${clock.todayIst} | Time=${clock.time12h} (${clock.time24h}) | Tomorrow=${clock.tomorrowIst} | Day-After=${clock.dayAfterIst} | 60-Day ARP Cutoff=${clock.arp60DayIst}
Active Route Context: origin=${JSON.stringify(lastFromCodes)}, destination=${JSON.stringify(lastToCodes)}, class=${sessionRequestedClass || 'unset'}, quota=${sessionRequestedQuota || 'GENERAL'}
Active Staged Itinerary: ${JSON.stringify(activeTripItinerary)}
Saved Family Nicknames: ${JSON.stringify(familyAliases || [])}
Saved Trips: ${JSON.stringify(compactSavedTrips)}
Current Right-Hand IRCTC Form: ${JSON.stringify(currentPlan)}
${railheadNotes.length > 0 ? `Relevant Railhead Notes:\n- ${railheadNotes.join('\n- ')}` : ''}

HOW TO RESPOND (TWO-PART STREAMING FORMAT):
1. FIRST, write a natural, helpful, well-structured Markdown response directly to the user — just like an experienced Indian travel advisor talking with family:
   - Use short paragraphs, **bold** highlights, bullet points, or a compact day-by-day / option comparison when brainstorming or planning.
   - For hill stations, temples, or towns without a direct broad-gauge station (e.g. Nainital -> Kathgodam \`KGM\`, Manali -> Chandigarh \`CDG\`, Shimla -> Kalka \`KLK\`, Rishikesh/Kedarnath -> \`YNRK\`/\`HW\`, Ooty -> \`MTP\`/\`CBE\`, Munnar -> \`AWY\`/\`ERS\`), explain the nearest railhead and road transfer time clearly.
   - Apply real IRCTC rules naturally: 60-day ARP opens at 08:00 AM IST based on Train Origin Date; Tatkal opens 1 day before train origin at 10:00 AM IST (AC: 2A/3A/3E/CC) and 11:00 AM IST (Non-AC: SL/2S); no Tatkal in 1A/EC; max 4 passengers per Tatkal PNR; Option B for tomorrow keeps quota GENERAL unless user explicitly asks for Tatkal.
   - End open-ended planning turns with a single specific follow-up question to help narrow down dates, pace, or route.
2. SECOND, at the very end of your message, output \`${ACTION_OPEN_TAG}\`, a single valid JSON object, and \`${ACTION_CLOSE_TAG}\`:
${ACTION_OPEN_TAG}
{"applyToForm":false,"isNewTrip":false,"searchTrains":false,"wantConnecting":false,"fromStationCodes":[],"toStationCodes":[],"suggestedHubs":[],"advisorTip":"","recommendedTrainNumber":"","clarifyingQuestion":"","suggestedReplies":["..."],"itineraryTitle":"","itineraryLegs":[],"planUpdates":{}}
${ACTION_CLOSE_TAG}

RULES FOR THE TRAILING JSON BLOCK:
- "applyToForm": Set FALSE when brainstorming destinations, answering questions, or proposing multi-leg options before the user confirms. Set TRUE only when the user clearly asks to set/book/update a specific trip or confirms a leg.
- "searchTrains": Set TRUE (with full city terminal arrays in "fromStationCodes" and "toStationCodes", e.g. Mumbai ["CSMT","MMCT","LTT","BDTS","DR","DDR","BVI","ADH","TNA","KYN","PNVL","BSR"], Delhi ["NDLS","NZM","ANVT","DEE","DLI"]) whenever a concrete single route is being explored so live train cards appear below your reply.
- "itineraryLegs": Populate whenever the user plans a Round Trip (Onward + Return) or Multi-City tour! Each item: {"legLabel":"Leg 1 · Onward","fromCity":"Delhi","toCity":"Udaipur","fromStationCodes":["NDLS","NZM","DEE","ANVT"],"toStationCodes":["UDZ"],"travelDate":"DD/MM/YYYY","travelClass":"2A","quota":"GENERAL","trainNumber":"","notes":"..."}.
- "suggestedReplies": 2 to 4 short clickable follow-up chips (max 55 chars each).
- "planUpdates": Include ONLY explicitly requested/changed form fields (mode, quota, travelDate "DD/MM/YYYY", fromStation, toStation, trainNumber, travelClass, backupClass, paymentMethod, netbankingBank, foodPreference, reservationChoice, passengers).`;
  }

  function splitStreamedBuffer(fullText) {
    const openIdx = fullText.indexOf(ACTION_OPEN_TAG);
    if (openIdx !== -1) {
      const visible = fullText.slice(0, openIdx).trim();
      const afterOpen = fullText.slice(openIdx + ACTION_OPEN_TAG.length);
      const closeIdx = afterOpen.indexOf(ACTION_CLOSE_TAG);
      const jsonPart = (closeIdx !== -1 ? afterOpen.slice(0, closeIdx) : afterOpen).trim();
      return { visible, jsonPart, hasDelimiter: true };
    }

    let safeVisible = fullText;
    for (let len = ACTION_OPEN_TAG.length - 1; len >= 1; len--) {
      const prefix = ACTION_OPEN_TAG.slice(0, len);
      if (fullText.endsWith(prefix)) {
        safeVisible = fullText.slice(0, fullText.length - len);
        break;
      }
    }
    return { visible: safeVisible.trim(), jsonPart: '', hasDelimiter: false };
  }

  async function streamConversationalGemini(contents, sysInstruction, onMarkdownChunk) {
    const ordered = getOrderedModelsList();
    const generationConfig = { temperature: 0.35, maxOutputTokens: 1650 };
    const tMode = getThinkingLevelForModel(ordered[0]);
    if (tMode === 'MINIMAL' || tMode === 'LOW') {
      generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16500);

    try {
      let resp;
      if (IS_LOCAL_DEV) {
        const apiKey = getGeminiKey();
        resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            ordered[0]
          )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysInstruction }] },
              contents,
              generationConfig
            }),
            signal: controller.signal
          }
        );
      } else {
        resp = await fetch('/api/gemini', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-family-passcode': getFamilyPasscode()
          },
          body: JSON.stringify({
            stream: true,
            model: ordered[0],
            models: ordered,
            systemInstruction: { parts: [{ text: sysInstruction }] },
            contents,
            generationConfig
          }),
          signal: controller.signal
        });
      }

      if (!resp.ok || !resp.body) {
        if (!IS_LOCAL_DEV && resp.status === 401) {
          clearFamilyPasscode();
          showPasscodeGate('Session locked. Please enter your family passcode.');
        }
        const errData = await resp.json().catch(() => ({}));
        throw new Error((errData && errData.error && errData.error.message) || `Stream HTTP ${resp.status}`);
      }

      const headerModel = resp.headers.get('X-Active-Gemini-Model');
      if (headerModel) markModelUsed(headerModel);

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let accumulatedText = '';

      const processLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const payloadStr = trimmed.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') return;
        try {
          const obj = JSON.parse(payloadStr);
          if (obj && obj.activeModel) {
            markModelUsed(obj.activeModel);
            return;
          }
          const parts =
            obj &&
            obj.candidates &&
            obj.candidates[0] &&
            obj.candidates[0].content &&
            obj.candidates[0].content.parts;
          if (Array.isArray(parts)) {
            for (const p of parts) {
              if (!p.thought && typeof p.text === 'string') {
                accumulatedText += p.text;
              }
            }
            const { visible } = splitStreamedBuffer(accumulatedText);
            if (visible) onMarkdownChunk(visible);
          }
        } catch (_) {}
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';
        for (const l of lines) processLine(l);
      }
      if (sseBuffer) processLine(sseBuffer);

      return accumulatedText;
    } finally {
      clearTimeout(timer);
    }
  }

  async function runConversationalPlannerTurn(promptText) {
    const clock = getIstClockContext();
    const localIntent = parseLocalRailwayIntent(promptText, clock);
    const modeInfo = classifyConversationalIntent(promptText, localIntent);
    const sysInstruction = buildConversationalPlannerInstruction(modeInfo.railheadNotes);

    const specFrom = localIntent.fromCodes.length > 0 ? localIntent.fromCodes : [];
    const specTo = localIntent.toCodes.length > 0 ? localIntent.toCodes : [];
    const specIso = localIntent.isoDate || anyDateToIso(readFormAsPlan().travelDate || '');
    const specRailPromise =
      specFrom.length > 0 && specTo.length > 0 && !modeInfo.isRoundTrip
        ? fetchSortedTrains(specFrom, specTo, specIso).catch(() => null)
        : null;

    addChatBubble('user', promptText);
    showThinkingBubble('✨ Planning your trip...');

    const nextContents = [...chatHistory.slice(-16), { role: 'user', parts: [{ text: promptText }] }];

    aiSendBtn.disabled = true;
    aiMicBtn.disabled = true;
    aiSendBtn.textContent = 'Planning...';

    let liveBotBubble = null;
    const ensureLiveBubble = (mdText) => {
      if (!liveBotBubble) {
        liveBotBubble = addChatBubble('bot', mdText, null, { persist: false });
      }
      renderSafeMarkdownInto(liveBotBubble.textNode, mdText);
      aiChatLog.scrollTop = aiChatLog.scrollHeight;
    };

    try {
      let fullStreamed = '';
      try {
        fullStreamed = await streamConversationalGemini(nextContents, sysInstruction, (mdChunk) => {
          ensureLiveBubble(mdChunk);
        });
      } catch (_) {
        const fallbackRaw = await callGeminiWithFallback(
          IS_LOCAL_DEV ? getGeminiKey() : '',
          nextContents,
          sysInstruction,
          true,
          { maxOutputTokens: 1500, timeoutMs: 14000 }
        );
        fullStreamed = fallbackRaw || '';
      }

      const { visible, jsonPart, hasDelimiter } = splitStreamedBuffer(fullStreamed);
      let parsed = hasDelimiter ? extractJsonObject(jsonPart) : extractJsonObject(fullStreamed);
      let finalMarkdown = visible;

      if (!hasDelimiter && parsed && typeof parsed.reply === 'string') {
        finalMarkdown = parsed.reply;
      }
      if (!finalMarkdown) {
        finalMarkdown = (parsed && parsed.reply) || 'Here are the trip details and route options:';
      }
      if (!parsed) {
        parsed = { applyToForm: false, searchTrains: false, suggestedReplies: [] };
      }

      if (liveBotBubble) {
        liveBotBubble.div.remove();
        liveBotBubble = null;
      }

      const rawUpdates = parsed.planUpdates || {};
      let fromCodes = sanitizeCodeList(parsed.fromStationCodes, rawUpdates.fromStation);
      let toCodes = sanitizeCodeList(parsed.toStationCodes, rawUpdates.toStation);
      if (fromCodes.length === 0 && localIntent.fromCodes.length > 0) fromCodes = localIntent.fromCodes;
      if (toCodes.length === 0 && localIntent.toCodes.length > 0) toCodes = localIntent.toCodes;

      let latestPlan = readFormAsPlan();
      if (parsed.applyToForm === true && !modeInfo.isBrainstormingOnly) {
        const enforced = enforceDeterministicAgentRules(
          rawUpdates,
          localIntent,
          Boolean(parsed.isNewTrip),
          chatHistory.length === 0
        );
        latestPlan = mergeAndApplyAiUpdates(
          enforced,
          fromCodes,
          toCodes,
          Boolean(parsed.searchTrains),
          Boolean(parsed.isNewTrip)
        );
      }

      if (fromCodes.length > 0) lastFromCodes = fromCodes;
      if (toCodes.length > 0) lastToCodes = toCodes;

      let turnItinerary = null;
      if (Array.isArray(parsed.itineraryLegs) && parsed.itineraryLegs.length > 0) {
        const psgns =
          Array.isArray(rawUpdates.passengers) && rawUpdates.passengers.length > 0
            ? rawUpdates.passengers
                .map((p) => (typeof p === 'string' ? parsePassengerLine(p) : p))
                .filter(Boolean)
            : localIntent.passengers.length > 0
            ? localIntent.passengers
            : latestPlan.passengers || [];

        turnItinerary = {
          title: String(parsed.itineraryTitle || 'Multi-Leg Rail Itinerary').trim(),
          passengers: psgns,
          legs: parsed.itineraryLegs.slice(0, 5).map((leg, i) => ({
            legLabel: String(leg.legLabel || `Leg ${i + 1}`).trim(),
            fromCity: String(leg.fromCity || '').trim(),
            toCity: String(leg.toCity || '').trim(),
            fromStation: String(leg.fromStation || '').trim().toUpperCase(),
            toStation: String(leg.toStation || '').trim().toUpperCase(),
            fromStationCodes: sanitizeCodeList(leg.fromStationCodes, leg.fromStation),
            toStationCodes: sanitizeCodeList(leg.toStationCodes, leg.toStation),
            travelDate:
              leg.travelDate && anyDateToIso(leg.travelDate)
                ? isoToDdMmYyyy(anyDateToIso(leg.travelDate))
                : '',
            travelClass: String(leg.travelClass || sessionRequestedClass || '').trim().toUpperCase(),
            quota: String(leg.quota || 'GENERAL').trim().toUpperCase(),
            trainNumber: String(leg.trainNumber || '').trim(),
            notes: String(leg.notes || '').trim()
          }))
        };
        activeTripItinerary = turnItinerary;
      }

      const baseAdvisor = extractAdvisorFromParsed(parsed);
      const isoDate =
        anyDateToIso((rawUpdates && rawUpdates.travelDate) || '') ||
        localIntent.isoDate ||
        anyDateToIso(latestPlan.travelDate || '');

      let trainPayload = {
        advisor: baseAdvisor,
        itinerary: turnItinerary
      };

      const wantLiveCards =
        Boolean(parsed.searchTrains) &&
        fromCodes.length > 0 &&
        toCodes.length > 0 &&
        (!turnItinerary || turnItinerary.legs.length <= 1);

      if (wantLiveCards) {
        updateThinkingBubble('🚄 Attaching live direct trains & city stops...');
        const rr =
          (specRailPromise && (await specRailPromise)) ||
          (await fetchSortedTrains(fromCodes, toCodes, isoDate));
        if (rr && rr.ok && rr.trains.length > 0) {
          const fullAdv = buildProactiveAgentBriefing(
            promptText,
            latestPlan,
            isoDate,
            sessionRequestedClass,
            rr.trains,
            baseAdvisor,
            localIntent
          );
          trainPayload = {
            trains: rr.trains,
            requestedClass: sessionRequestedClass,
            fromCodes: rr.checkedFromCodes,
            toCodes: rr.checkedToCodes,
            isoDate,
            suggestedHubs: sanitizeCodeList(parsed.suggestedHubs),
            advisor: fullAdv,
            itinerary: turnItinerary
          };
        }
      }

      chatHistory.push({ role: 'user', parts: [{ text: promptText }] });
      chatHistory.push({
        role: 'model',
        parts: [
          {
            text: JSON.stringify({
              reply: finalMarkdown.slice(0, 900),
              fromStationCodes: fromCodes,
              toStationCodes: toCodes,
              itineraryTitle: turnItinerary ? turnItinerary.title : '',
              itineraryLegsCount: turnItinerary ? turnItinerary.legs.length : 0,
              planUpdates: rawUpdates
            })
          }
        ]
      });

      const finalBubble = addChatBubble('bot', finalMarkdown, trainPayload);
      renderSafeMarkdownInto(finalBubble.textNode, finalMarkdown);
      if (turnItinerary) {
        const itinHost = document.createElement('div');
        finalBubble.textNode.insertAdjacentElement('afterend', itinHost);
        renderItineraryBoardInto(itinHost, turnItinerary);
      }
      persistPlannerSession();
    } catch (err) {
      if (liveBotBubble) liveBotBubble.div.remove();
      addChatBubble('err', `Planner Error: ${err.message}`);
    } finally {
      removeThinkingBubble();
      aiSendBtn.disabled = false;
      aiMicBtn.disabled = false;
      aiSendBtn.textContent = 'Ask AI';
    }
  }

  // Expose router hooks to handleUserPrompt() so Ask AI, Enter, and suggested reply chips all route seamlessly
  window.__vandeTryConversationalPlanner = function (promptText) {
    const has5DigitTrain = /\b\d{5}\b/.test(promptText);
    const asksSaveAlias =
      /\b(nick\s*name|alias|shortcut|save\s+.+\s+as|remember\s+.+\s+as|map\s+.+\s+to)\b/i.test(promptText);
    if (has5DigitTrain || asksSaveAlias) return false;

    const localIntent = parseLocalRailwayIntent(promptText, getIstClockContext());
    const modeInfo = classifyConversationalIntent(promptText, localIntent);
    return Boolean(modeInfo.isConversational);
  };

  window.__vandeRunConversationalPlanner = runConversationalPlannerTurn;

  restorePlannerSession();

  if (aiChatLog && typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => {
      persistPlannerSession();
    });
    obs.observe(aiChatLog, { childList: true });
  }
})();

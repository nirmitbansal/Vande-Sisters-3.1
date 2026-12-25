const fileProtocolWarn = document.getElementById('fileProtocolWarn');
const extConnBadge = document.getElementById('extConnBadge');
const agentStatusBadge = document.getElementById('agentStatusBadge');
const alertBanner = document.getElementById('alertBanner');
const scheduleBanner = document.getElementById('scheduleBanner');

const aliasNicknameInput = document.getElementById('aliasNicknameInput');
const aliasMasterNameInput = document.getElementById('aliasMasterNameInput');
const saveAliasBtn = document.getElementById('saveAliasBtn');
const aliasChipsBar = document.getElementById('aliasChipsBar');
const aliasManageList = document.getElementById('aliasManageList');

const savedTripsSelect = document.getElementById('savedTripsSelect');
const tripNameInput = document.getElementById('tripNameInput');
const saveTripBtn = document.getElementById('saveTripBtn');
const deleteTripBtn = document.getElementById('deleteTripBtn');

const modeSelect = document.getElementById('modeSelect');
const quotaSelect = document.getElementById('quotaSelect');
const fromInput = document.getElementById('fromInput');
const toInput = document.getElementById('toInput');
const dateInput = document.getElementById('dateInput');
const trainInput = document.getElementById('trainInput');
const classSelect = document.getElementById('classSelect');
const backupClassSelect = document.getElementById('backupClassSelect');
const backupHint = document.getElementById('backupHint');

const paymentMethodSelect = document.getElementById('paymentMethodSelect');
const foodPrefSelect = document.getElementById('foodPrefSelect');
const netbankingWrap = document.getElementById('netbankingWrap');
const netbankingBankSelect = document.getElementById('netbankingBankSelect');

const psgnCountLabel = document.getElementById('psgnCountLabel');
const addPsgnBtn = document.getElementById('addPsgnBtn');
const psgnList = document.getElementById('psgnList');
const reservationChoiceSelect = document.getElementById('reservationChoiceSelect');

const armBtn = document.getElementById('armBtn');
const armOpenIrctcBtn = document.getElementById('armOpenIrctcBtn');
const stopBtn = document.getElementById('stopBtn');
const statusToast = document.getElementById('statusToast');

const ALL_CLASSES = ['SL', '3E', '3A', '2A', '1A', 'CC', 'EC', '2S'];
const MAX_GENERAL = 6;
const MAX_TATKAL = 4;

const RESERVATION_CHOICES = {
  NONE: { value: '', label: 'None (No Preference)' },
  SAME_COACH: {
    value: 'Book, only if all berths are allotted in same coach.',
    label: 'Book, only if all berths are allotted in same coach.'
  },
  ONE_LOWER: {
    value: 'Book, only if at least 1 lower berth is allotted.',
    label: 'Book, only if at least 1 lower berth is allotted.'
  },
  TWO_LOWER: {
    value: 'Book, only if 2 lower berths are allotted.',
    label: 'Book, only if 2 lower berths are allotted.'
  }
};

const DEFAULT_PLAN = {
  mode: 'NORMAL',
  quota: 'GENERAL',
  fromStation: '',
  toStation: '',
  travelDate: '',
  trainNumber: '',
  travelClass: 'SL',
  backupClass: '',
  paymentMethod: 'QR_SCAN',
  netbankingBank: '',
  foodPreference: 'WANT_FOOD',
  reservationChoice: '',
  passengers: []
};

let extConnected = false;
let initialSyncDone = false;
let lastLocalEditAt = 0;
let saveDebounceTimer = null;
let toastTimer = null;

let savedTrips = [];
let familyAliases = [];
let currentArmed = false;
let currentWarmup = false;
let currentAlert = null;
let irctcCredStatus = { hasCredentials: false, maskedUser: '', updatedAt: 0 };
let irctcLoginDrawerEls = null;
let liveSeatBarEls = null;
let warmupActionBtn = null;
const pendingFormProbeResolvers = new Map();
const pendingFormScoutResolvers = new Map();

if (window.location.protocol === 'file:') {
  fileProtocolWarn.classList.add('open');
}

function showToast(msg, isError = false) {
  statusToast.textContent = msg;
  statusToast.className = isError ? 'toast err' : 'toast ok';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    statusToast.className = 'toast';
    statusToast.textContent = '';
  }, 3600);
}

function sendToExtension(payload) {
  if (window.location.protocol === 'file:') return;
  window.postMessage({ source: 'VANDE_WEB_31', ...payload }, window.location.origin);
}

function markExtensionConnected(version) {
  extConnected = true;
  extConnBadge.textContent = `Extension Connected (v${version || '3.1'})`;
  extConnBadge.className = 'pill ext-ok';
}

function isTatkalSelected() {
  return quotaSelect.value.toUpperCase().includes('TATKAL');
}

function getMaxPassengers() {
  return isTatkalSelected() ? MAX_TATKAL : MAX_GENERAL;
}

function isoToDdMmYyyy(iso) {
  const m = (iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

function anyDateToIso(dateStr) {
  const parts = (dateStr || '').trim().split(/[\/\-]/);
  if (parts.length !== 3) return '';
  let y, m, d;
  if (parts[0].length === 4) [y, m, d] = parts;
  else [d, m, y] = parts;
  const day = parseInt(d, 10);
  const mon = parseInt(m, 10);
  const yr = parseInt(y, 10);
  if (!day || !mon || !yr || day > 31 || mon > 12 || yr < 2020) return '';
  return `${yr}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function simpleEditDistanceLe1(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la === lb) {
    let diffs = 0;
    for (let i = 0; i < la; i++) {
      if (a[i] === b[i]) continue;
      if (i + 1 < la && a[i] === b[i + 1] && a[i + 1] === b[i]) {
        i++;
        diffs++;
      } else {
        diffs++;
      }
      if (diffs > 1) return false;
    }
    return diffs <= 1;
  }
  const shorter = la < lb ? a : b;
  const longer = la < lb ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i++;
      j++;
    } else if (!skipped) {
      skipped = true;
      j++;
    } else {
      return false;
    }
  }
  return true;
}

function resolveNickname(rawName) {
  const clean = (rawName || '').trim().toLowerCase();
  if (!clean) return null;
  const exact = familyAliases.find((a) => a.nickname.toLowerCase() === clean);
  if (exact) return exact;

  // Forgiving 1-character typo recovery on saved Family Nicknames (4+ letters, matching first letter)
  if (clean.length >= 4) {
    const fuzzyAlias = familyAliases.find((a) => {
      const nick = String((a && a.nickname) || '').trim().toLowerCase();
      if (nick.length < 4 || nick[0] !== clean[0]) return false;
      if (simpleEditDistanceLe1(clean, nick)) return true;
      if (window.VandeFuzzyRail && typeof window.VandeFuzzyRail.fuzzySimilarity === 'function') {
        return window.VandeFuzzyRail.fuzzySimilarity(clean, nick) >= 0.82;
      }
      return false;
    });
    if (fuzzyAlias) return fuzzyAlias;
  }
  return null;
}

const PASSENGER_NOISE_WORDS = new Set([
  'non', 'non-ac', 'nonac', 'ac', 'sleeper', 'sleepr', 'slepper', 'slper',
  'tatkal', 'tatkl', 'tatkaal', 'taktal', 'general', 'premium', 'ladies',
  '3a', '3ac', '3e', '2a', '2ac', '1a', '1ac', 'cc', 'ec', '2s',
  'berth', 'seat', 'class', 'coach', 'quota', 'without', 'food', 'bina'
]);

function scrubPassengerNameNoise(rawName) {
  const cleaned = String(rawName || '')
    .replace(/\b(?:non[\s\-]*ac|without\s+ac|bina\s+ac|no\s+ac|without\s+food|no\s+food)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const kept = cleaned
    .split(' ')
    .filter((w) => w && !PASSENGER_NOISE_WORDS.has(w.toLowerCase()));
  return kept.join(' ').trim();
}

function parsePassengerLine(raw) {
  const cleanRaw = (raw || '').trim();
  if (!cleanRaw) return null;

  if (cleanRaw.includes(',')) {
    const parts = cleanRaw.split(',').map((s) => s.trim());
    const cleanFirst = scrubPassengerNameNoise(parts[0]);
    if (!cleanFirst) return null;
    const alias = resolveNickname(cleanFirst);
    return {
      name: alias ? alias.masterName : cleanFirst,
      age: parts[1] || '',
      gender: parts[2] || '',
      berth: parts[3] || ''
    };
  }

  // Also support space-separated entries like "PALASH 24 M LB", "NIRMIT LOWER", or "NIRMIT BANSAL"
  const preScrubbed = cleanRaw
    .replace(/\b(?:non[\s\-]*ac|without\s+ac|bina\s+ac|no\s+ac|without\s+food|no\s+food)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!preScrubbed) return null;

  const tokens = preScrubbed.split(' ');
  const nameTokens = [];
  let age = '';
  let gender = '';
  let berth = '';

  const genderMap = { m: 'Male', male: 'Male', f: 'Female', female: 'Female', t: 'Transgender', transgender: 'Transgender' };
  const berthMap = {
    lb: 'Lower', lower: 'Lower',
    mb: 'Middle', middle: 'Middle',
    ub: 'Upper', upper: 'Upper',
    sl: 'Side Lower', su: 'Side Upper',
    ws: 'Window Side', window: 'Window Side',
    np: 'No Preference'
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const low = tok.toLowerCase();
    const nextLow = (tokens[i + 1] || '').toLowerCase();

    if (PASSENGER_NOISE_WORDS.has(low)) {
      continue;
    }
    if (!age && /^\d{1,3}$/.test(tok) && parseInt(tok, 10) >= 1 && parseInt(tok, 10) <= 125) {
      age = tok;
      continue;
    }
    if ((age || nameTokens.length > 0) && !gender && genderMap[low]) {
      // Only treat single-letter 'm'/'f' as gender when age is present or after at least 1 name word & near end
      if (low.length > 1 || age || i >= tokens.length - 2) {
        gender = genderMap[low];
        continue;
      }
    }
    if (nameTokens.length > 0 && !berth && low === 'side' && (nextLow === 'lower' || nextLow === 'upper')) {
      berth = nextLow === 'lower' ? 'Side Lower' : 'Side Upper';
      i++;
      continue;
    }
    if (nameTokens.length > 0 && !berth && (low === 'lower' || low === 'middle' || low === 'upper' || low === 'window') && (nextLow === 'berth' || nextLow === 'side' || nextLow === 'seat')) {
      berth = berthMap[low];
      i++;
      continue;
    }
    if (nameTokens.length > 0 && !berth && berthMap[low] && (age || gender || i === tokens.length - 1)) {
      // If user wrote "NIRMIT SL" without age/gender, only treat trailing "sl" as Side Lower when age/gender present (else strip as Sleeper class noise)
      if (low === 'sl' && !age && !gender) {
        continue;
      }
      berth = berthMap[low];
      continue;
    }
    nameTokens.push(tok);
  }

  const rawName = scrubPassengerNameNoise(nameTokens.join(' '));
  if (!rawName) return null;
  const alias = resolveNickname(rawName);
  return {
    name: alias ? alias.masterName : rawName,
    age,
    gender,
    berth
  };
}

function formatPassengerInput(p) {
  if (!p) return '';
  if (typeof p === 'string') return p;
  if (p.berth && !p.age && !p.gender) {
    return `${p.name || ''}, , , ${p.berth}`;
  }
  return [p.name, p.age, p.gender, p.berth].filter(Boolean).join(', ');
}

// The form and all programmatic plan changes share the same UI sync path.
const renderTripPreview = (() => {
  const from = document.getElementById('previewFrom');
  const to = document.getElementById('previewTo');
  const train = document.getElementById('previewTrain');
  const date = document.getElementById('previewDate');
  const travelClass = document.getElementById('previewClass');
  const quota = document.getElementById('previewQuota');
  const warning = document.getElementById('previewWarning');
  const clock = document.getElementById('istClockBadge');
  const calendar = { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' };
  const journeyFormat = new Intl.DateTimeFormat('en-IN', { ...calendar, timeZone: 'UTC' });
  const istDate = new Intl.DateTimeFormat('en-IN', { ...calendar, timeZone: 'Asia/Kolkata' });
  const istTime = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
  const istOffsetMs = (5 * 60 + 30) * 60_000;
  const dayMs = 24 * 60 * 60_000;
  let lastJourneyDate;
  let today;

  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function render() {
    const origin = fromInput.value.trim().toUpperCase();
    const destination = toInput.value.trim().toUpperCase();
    const number = trainInput.value.trim();
    setText(from, origin || '---');
    setText(to, destination || '---');
    setText(train, `TRAIN ${number || '-----'}`);
    setText(travelClass, classSelect.value || 'SL');
    setText(quota, quotaSelect.value || 'GENERAL');
    if (dateInput.value !== lastJourneyDate) {
      lastJourneyDate = dateInput.value;
      setText(date, lastJourneyDate ? journeyFormat.format(dateInput.valueAsNumber) : 'Select a journey date');
    }

    const issues = [];
    if (origin && origin === destination) issues.push('Choose different departure and arrival stations.');
    if (lastJourneyDate && dateInput.valueAsNumber < today) issues.push('The journey date is in the past (IST).');
    setText(warning, issues.join(' '));
  }

  // Recheck the date at midnight using the existing clock, even if the form stays open.
  function tick() {
    const now = new Date();
    setText(clock, `${istDate.format(now)} · ${istTime.format(now)} IST`);
    // A date input represents the selected calendar day at UTC midnight.
    const istDay = Math.floor((now.getTime() + istOffsetMs) / dayMs) * dayMs;
    if (istDay !== today) {
      today = istDay;
      render();
    }
  }

  tick();
  setInterval(tick, 1000);
  window.addEventListener('pageshow', render);
  classSelect.addEventListener('input', render);
  quotaSelect.addEventListener('input', render);
  return render;
})();

function syncScheduleAndPaymentUI() {
  renderTripPreview();
  const quota = quotaSelect.value.toUpperCase();
  const mode = modeSelect.value.toUpperCase();
  const cls = classSelect.value.toUpperCase();

  if (quota.includes('TATKAL')) {
    const isNonAc = cls === 'SL' || cls === '2S' || cls === 'FC';
    scheduleBanner.textContent = isNonAc
      ? 'Tatkal 11:00 AM — Non-AC (Device Clock)'
      : 'Tatkal 10:00 AM — AC (Device Clock)';
    scheduleBanner.className = 'schedule-bar tatkal';
    modeSelect.disabled = true;
  } else {
    modeSelect.disabled = false;
    if (mode === 'ARP') {
      scheduleBanner.textContent = 'ARP 08:00 AM — All Classes (Device Clock)';
      scheduleBanner.className = 'schedule-bar arp';
    } else {
      scheduleBanner.textContent = 'NORMAL — Immediate Booking';
      scheduleBanner.className = 'schedule-bar';
    }
  }

  netbankingWrap.classList.toggle('hidden', paymentMethodSelect.value !== 'NETBANKING');
}

function syncBackupClassOptions(preferredBackup = null) {
  const mainCls = classSelect.value.toUpperCase();
  const prev = (preferredBackup !== null ? preferredBackup : backupClassSelect.value || '').toUpperCase();
  backupClassSelect.replaceChildren();

  if (isTatkalSelected()) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Disabled in Tatkal';
    backupClassSelect.appendChild(opt);
    backupClassSelect.disabled = true;
    backupHint.textContent = 'Backup class is disabled in Tatkal (AC opens 10 AM, Non-AC 11 AM).';
    return;
  }

  backupClassSelect.disabled = false;
  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = 'None';
  backupClassSelect.appendChild(noneOpt);

  const allowed = ALL_CLASSES.filter((c) => c !== mainCls);
  for (const c of allowed) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    backupClassSelect.appendChild(opt);
  }
  backupClassSelect.value = allowed.includes(prev) ? prev : '';
  backupHint.textContent = 'Tried automatically if Main Class hits REGRET / Not Available.';
}

function syncReservationChoices(preferredVal = null) {
  const filledCount = Array.from(psgnList.querySelectorAll('input'))
    .map((inp) => parsePassengerLine(inp.value))
    .filter(Boolean).length;

  const prev = preferredVal !== null ? preferredVal : reservationChoiceSelect.value;
  const options =
    filledCount > 1
      ? [
          RESERVATION_CHOICES.NONE,
          RESERVATION_CHOICES.SAME_COACH,
          RESERVATION_CHOICES.ONE_LOWER,
          RESERVATION_CHOICES.TWO_LOWER
        ]
      : [RESERVATION_CHOICES.NONE, RESERVATION_CHOICES.ONE_LOWER];

  reservationChoiceSelect.replaceChildren();
  for (const item of options) {
    const opt = document.createElement('option');
    opt.value = item.value;
    opt.textContent = item.label;
    reservationChoiceSelect.appendChild(opt);
  }
  reservationChoiceSelect.value = options.some((o) => o.value === prev) ? prev : '';
}

function refreshPassengerLabels() {
  const max = getMaxPassengers();
  const inputs = Array.from(psgnList.querySelectorAll('input'));
  inputs.forEach((inp, idx) => {
    inp.placeholder = `Passenger ${idx + 1} exact Master List name (or Name, Age, Gender, Berth)`;
  });
  psgnCountLabel.textContent = `Passengers (${inputs.length}/${max})`;
}

function enforcePassengerMax() {
  const max = getMaxPassengers();
  while (psgnList.children.length > max) {
    psgnList.lastElementChild.remove();
  }
  refreshPassengerLabels();
  syncReservationChoices();
}

function addPassengerRow(value = '', skipSync = false) {
  const max = getMaxPassengers();
  if (psgnList.children.length >= max) {
    if (!skipSync) showToast(`Maximum ${max} passengers allowed for this quota.`, true);
    return;
  }

  const row = document.createElement('div');
  row.className = 'psgn-row';

  const inp = document.createElement('input');
  inp.type = 'text';
  inp.value = value;
  inp.addEventListener('input', () => {
    syncReservationChoices();
    queueDraftSave();
  });

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'btn-sm btn-light';
  delBtn.textContent = '×';
  delBtn.addEventListener('click', () => {
    if (psgnList.children.length > 1) row.remove();
    else inp.value = '';
    refreshPassengerLabels();
    syncReservationChoices();
    queueDraftSave();
  });

  row.append(inp, delBtn);
  psgnList.appendChild(row);
  refreshPassengerLabels();
  if (!skipSync) syncReservationChoices();
}

function readFormAsPlan() {
  const max = getMaxPassengers();
  const passengers = Array.from(psgnList.querySelectorAll('input'))
    .map((inp) => parsePassengerLine(inp.value))
    .filter(Boolean)
    .slice(0, max);

  const mainCls = classSelect.value.toUpperCase();
  const rawBackup = isTatkalSelected() ? '' : (backupClassSelect.value || '').toUpperCase();

  return {
    mode: modeSelect.value === 'ARP' ? 'ARP' : 'NORMAL',
    quota: quotaSelect.value.toUpperCase(),
    fromStation: fromInput.value.trim().toUpperCase(),
    toStation: toInput.value.trim().toUpperCase(),
    travelDate: isoToDdMmYyyy(dateInput.value),
    trainNumber: trainInput.value.trim(),
    travelClass: mainCls,
    backupClass: rawBackup && rawBackup !== mainCls ? rawBackup : '',
    paymentMethod: paymentMethodSelect.value,
    netbankingBank: paymentMethodSelect.value === 'NETBANKING' ? netbankingBankSelect.value : '',
    foodPreference: foodPrefSelect.value,
    reservationChoice: reservationChoiceSelect.value || '',
    passengers
  };
}

function fillFormFromPlan(plan) {
  if (!plan) return;
  modeSelect.value = plan.mode === 'ARP' ? 'ARP' : 'NORMAL';
  quotaSelect.value = plan.quota || 'GENERAL';
  fromInput.value = (plan.fromStation || '').toUpperCase();
  toInput.value = (plan.toStation || '').toUpperCase();
  dateInput.value = anyDateToIso(plan.travelDate);
  trainInput.value = plan.trainNumber || '';
  classSelect.value = plan.travelClass || 'SL';

  syncBackupClassOptions(plan.backupClass || '');

  paymentMethodSelect.value = plan.paymentMethod || 'QR_SCAN';
  foodPrefSelect.value = plan.foodPreference === 'NO_FOOD' ? 'NO_FOOD' : 'WANT_FOOD';
  netbankingBankSelect.value = plan.netbankingBank || '';
  syncScheduleAndPaymentUI();

  const max = getMaxPassengers();
  const list = Array.isArray(plan.passengers) && plan.passengers.length > 0 ? plan.passengers : [''];
  psgnList.replaceChildren();
  list.slice(0, max).forEach((p) => addPassengerRow(formatPassengerInput(p), true));

  syncReservationChoices(plan.reservationChoice || '');
  refreshPassengerLabels();
}

function resetFormToDefault() {
  aliasNicknameInput.value = '';
  aliasMasterNameInput.value = '';
  tripNameInput.value = '';
  savedTripsSelect.value = '';
  deleteTripBtn.disabled = true;
  fillFormFromPlan(DEFAULT_PLAN);

  if (window.VandeWatchdogUI && typeof window.VandeWatchdogUI.setSelectedTrainMeta === 'function') {
    window.VandeWatchdogUI.setSelectedTrainMeta({
      trainNumber: '',
      trainName: '',
      fromStation: '',
      toStation: '',
      depTime: '',
      boardingDayNumber: 1
    });
  }
}

function queueDraftSave() {
  lastLocalEditAt = Date.now();
  syncScheduleAndPaymentUI();
  if (currentArmed) return;
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    if (currentArmed) return;
    sendToExtension({
      action: 'SAVE_DATA',
      storagePatch: { bookingPlan: readFormAsPlan() }
    });
  }, 250);
}

function renderSavedTripsUI() {
  const prev = savedTripsSelect.value;
  savedTripsSelect.replaceChildren();

  const def = document.createElement('option');
  def.value = '';
  def.textContent = savedTrips.length > 0 ? '-- Select a saved trip --' : '-- No saved trips yet --';
  savedTripsSelect.appendChild(def);

  for (const t of savedTrips) {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = `${t.name} (${t.plan.fromStation} → ${t.plan.toStation} · ${t.plan.trainNumber})`;
    savedTripsSelect.appendChild(opt);
  }

  if (savedTrips.some((t) => t.id === prev)) savedTripsSelect.value = prev;
  deleteTripBtn.disabled = !savedTripsSelect.value;
}

// --- Persistent Family Memory Profiles (Semantic Traits + Implicit Episodic Learning) ---
let editingAliasId = '';
let lastShownSystem2HealAt = 0;
let memoryDrawerEls = null;

const VALID_BERTH_PREFS = ['', 'Lower', 'Side Lower', 'Middle', 'Upper', 'Side Upper', 'Window Side', 'No Preference'];

function normalizeBerthPreferenceLabel(rawBerth) {
  const s = String(rawBerth || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'lb' || s === 'lower' || s === 'lower berth') return 'Lower';
  if (s === 'sl' || s === 'side lower' || s === 'side lower berth') return 'Side Lower';
  if (s === 'mb' || s === 'middle' || s === 'middle berth') return 'Middle';
  if (s === 'ub' || s === 'upper' || s === 'upper berth') return 'Upper';
  if (s === 'su' || s === 'side upper' || s === 'side upper berth') return 'Side Upper';
  if (s === 'ws' || s === 'window' || s === 'window side') return 'Window Side';
  if (s === 'np' || s === 'no preference') return 'No Preference';
  return VALID_BERTH_PREFS.find((b) => b.toLowerCase() === s) || '';
}

function normalizeFamilyProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const nickname = String(raw.nickname || '').trim().slice(0, 24);
  const masterName = String(raw.masterName || '').trim().toUpperCase().slice(0, 80);
  if (!nickname || !masterName) return null;

  const rawTerminals = Array.isArray(raw.preferredTerminals)
    ? raw.preferredTerminals
    : String(raw.preferredTerminals || '').split(/[\s,/]+/);
  const preferredTerminals = [];
  for (const code of rawTerminals) {
    const cleanCode = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode && cleanCode.length <= 6 && !preferredTerminals.includes(cleanCode)) {
      preferredTerminals.push(cleanCode);
    }
    if (preferredTerminals.length >= 5) break;
  }

  const cls = String(raw.preferredClass || '').trim().toUpperCase();
  const preferredClass = ALL_CLASSES.includes(cls) ? cls : '';

  const rawFood = String(raw.foodPreference || '').trim().toUpperCase();
  const foodPreference = rawFood === 'NO_FOOD' || rawFood === 'WANT_FOOD' ? rawFood : '';

  const rawStats = raw.learnedStats && typeof raw.learnedStats === 'object' ? raw.learnedStats : {};
  const learnedStats = {
    bookingsCount: Math.max(0, parseInt(rawStats.bookingsCount, 10) || 0),
    classCounts: rawStats.classCounts && typeof rawStats.classCounts === 'object' ? { ...rawStats.classCounts } : {},
    lastClass: ALL_CLASSES.includes(String(rawStats.lastClass || '').toUpperCase())
      ? String(rawStats.lastClass).toUpperCase()
      : '',
    lastPaymentMethod: String(rawStats.lastPaymentMethod || ''),
    lastRoute: String(rawStats.lastRoute || ''),
    updatedAt: Number(rawStats.updatedAt) || 0
  };

  return {
    id: raw.id || `alias_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nickname,
    masterName,
    defaultBerth: normalizeBerthPreferenceLabel(raw.defaultBerth),
    preferredClass,
    foodPreference,
    preferredTerminals,
    requireLowerBerthGuard: Boolean(raw.requireLowerBerthGuard),
    seniorOrElder: Boolean(raw.seniorOrElder),
    notes: String(raw.notes || '').trim().slice(0, 140),
    learnedStats
  };
}

function findFamilyProfileByAnyName(nameOrNick) {
  const clean = String(nameOrNick || '').trim().toLowerCase();
  if (!clean) return null;
  const byNick = resolveNickname(clean);
  if (byNick) return normalizeFamilyProfile(byNick);
  const byMaster = familyAliases.find((a) => String((a && a.masterName) || '').trim().toLowerCase() === clean);
  if (byMaster) return normalizeFamilyProfile(byMaster);
  // Also match first-name prefix if unique in familyAliases (e.g., "NIRMIT" -> "NIRMIT BANSAL")
  const prefixHits = familyAliases.filter((a) => {
    const m = String((a && a.masterName) || '').trim().toLowerCase();
    return m && m.split(/\s+/)[0] === clean;
  });
  return prefixHits.length === 1 ? normalizeFamilyProfile(prefixHits[0]) : null;
}

function formatProfileTraitSummary(prof) {
  if (!prof) return '';
  const bits = [];
  if (prof.preferredClass) bits.push(prof.preferredClass);
  else if (prof.learnedStats && prof.learnedStats.bookingsCount >= 2 && prof.learnedStats.lastClass) {
    bits.push(`~${prof.learnedStats.lastClass}`);
  }
  if (prof.defaultBerth && prof.defaultBerth !== 'No Preference') bits.push(prof.defaultBerth);
  if (prof.foodPreference === 'NO_FOOD') bits.push('No Food');
  else if (prof.foodPreference === 'WANT_FOOD') bits.push('Want Food');
  if (Array.isArray(prof.preferredTerminals) && prof.preferredTerminals.length > 0) {
    bits.push(prof.preferredTerminals.join('/'));
  }
  if (prof.requireLowerBerthGuard) bits.push('LB Guard');
  if (prof.seniorOrElder) bits.push('Comfort Hrs');
  if (prof.learnedStats && prof.learnedStats.bookingsCount > 0) {
    bits.push(`${prof.learnedStats.bookingsCount} trip${prof.learnedStats.bookingsCount > 1 ? 's' : ''}`);
  }
  return bits.join(' · ');
}

function upsertFamilyMemoryProfile(patch) {
  if (!patch || typeof patch !== 'object') return null;
  const rawNick = String(patch.nickname || '').trim();
  const rawMaster = String(patch.masterName || '').trim().toUpperCase();

  let idx = -1;
  if (patch.id) {
    idx = familyAliases.findIndex((a) => a && a.id === patch.id);
  }
  if (idx === -1 && rawNick) {
    idx = familyAliases.findIndex((a) => a && a.nickname.toLowerCase() === rawNick.toLowerCase());
  }
  if (idx === -1 && rawMaster) {
    idx = familyAliases.findIndex((a) => a && a.masterName.toLowerCase() === rawMaster.toLowerCase());
  }

  const prev = idx !== -1 ? normalizeFamilyProfile(familyAliases[idx]) : null;
  const merged = normalizeFamilyProfile({
    ...(prev || {}),
    id: (prev && prev.id) || patch.id || `alias_${Date.now()}`,
    nickname: rawNick || (prev && prev.nickname) || '',
    masterName: rawMaster || (prev && prev.masterName) || '',
    defaultBerth: patch.defaultBerth !== undefined ? patch.defaultBerth : prev ? prev.defaultBerth : '',
    preferredClass: patch.preferredClass !== undefined ? patch.preferredClass : prev ? prev.preferredClass : '',
    foodPreference: patch.foodPreference !== undefined ? patch.foodPreference : prev ? prev.foodPreference : '',
    preferredTerminals:
      patch.preferredTerminals !== undefined ? patch.preferredTerminals : prev ? prev.preferredTerminals : [],
    requireLowerBerthGuard:
      patch.requireLowerBerthGuard !== undefined
        ? Boolean(patch.requireLowerBerthGuard)
        : prev
        ? prev.requireLowerBerthGuard
        : false,
    seniorOrElder:
      patch.seniorOrElder !== undefined ? Boolean(patch.seniorOrElder) : prev ? prev.seniorOrElder : false,
    notes: patch.notes !== undefined ? patch.notes : prev ? prev.notes : '',
    learnedStats: (prev && prev.learnedStats) || undefined
  });

  if (!merged) return null;

  if (idx !== -1) familyAliases[idx] = merged;
  else familyAliases.push(merged);

  renderAliasesUI();
  sendToExtension({ action: 'SAVE_DATA', storagePatch: { familyAliases } });
  return merged;
}

function recordEpisodicBookingMemory(plan) {
  if (!plan || !Array.isArray(plan.passengers) || plan.passengers.length === 0) return;
  let updatedAny = false;

  for (const psgn of plan.passengers) {
    const pName = String((psgn && psgn.name) || '').trim();
    if (!pName) continue;
    const found = findFamilyProfileByAnyName(pName);
    if (!found) continue;
    const idx = familyAliases.findIndex((a) => a && a.id === found.id);
    if (idx === -1) continue;

    const prof = normalizeFamilyProfile(familyAliases[idx]);
    const stats = {
      ...(prof.learnedStats || {}),
      classCounts: { ...((prof.learnedStats && prof.learnedStats.classCounts) || {}) }
    };
    stats.bookingsCount = (Number(stats.bookingsCount) || 0) + 1;
    if (plan.travelClass && ALL_CLASSES.includes(plan.travelClass)) {
      stats.classCounts[plan.travelClass] = (Number(stats.classCounts[plan.travelClass]) || 0) + 1;
      const topCls = Object.entries(stats.classCounts).sort((a, b) => Number(b[1]) - Number(a[1]))[0];
      stats.lastClass = topCls ? topCls[0] : plan.travelClass;
    }
    if (plan.paymentMethod) stats.lastPaymentMethod = plan.paymentMethod;
    if (plan.fromStation && plan.toStation) stats.lastRoute = `${plan.fromStation}->${plan.toStation}`;
    stats.updatedAt = Date.now();

    // Gently adopt berth preference if none was explicitly saved yet and passenger used one
    const nextDefaultBerth =
      prof.defaultBerth || (psgn.berth ? normalizeBerthPreferenceLabel(psgn.berth) : '');

    familyAliases[idx] = {
      ...prof,
      defaultBerth: nextDefaultBerth,
      learnedStats: stats
    };
    updatedAny = true;
  }

  if (updatedAny) {
    renderAliasesUI();
    sendToExtension({ action: 'SAVE_DATA', storagePatch: { familyAliases } });
  }
}

window.VandeFamilyMemory = {
  normalizeProfile: normalizeFamilyProfile,
  findProfile: findFamilyProfileByAnyName,
  upsertProfile: upsertFamilyMemoryProfile,
  recordEpisodicBooking: recordEpisodicBookingMemory,
  formatSummary: formatProfileTraitSummary
};

function ensureFamilyMemoryDrawerUI() {
  if (memoryDrawerEls || !aliasManageList || !aliasManageList.parentElement) return memoryDrawerEls;

  if (!document.getElementById('vandeMemoryStyles')) {
    const st = document.createElement('style');
    st.id = 'vandeMemoryStyles';
    st.textContent = `
      .vande-mem-toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 7px;
      }
      .vande-mem-toggle-btn {
        height: 25px;
        padding: 0 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        background: rgba(37, 99, 235, 0.2);
        color: #bfdbfe;
        border: 1px solid rgba(96, 165, 250, 0.38);
        cursor: pointer;
      }
      .vande-mem-toggle-btn:hover {
        background: rgba(249, 115, 22, 0.25);
        color: #ffedd5;
        border-color: rgba(251, 146, 60, 0.55);
      }
      .vande-mem-drawer {
        margin-top: 8px;
        padding: 10px;
        border-radius: 10px;
        background: rgba(4, 11, 26, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.26);
      }
      .vande-mem-drawer.hidden { display: none !important; }
      .vande-mem-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .vande-mem-checks {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 8px;
        font-size: 11.5px;
        color: #e2e8f0;
      }
      .vande-mem-checks label {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        cursor: pointer;
        font-weight: 600;
      }
      .alias-row-main {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .alias-trait-badges {
        font-size: 10.5px;
        font-weight: 700;
        color: #fdba74;
      }
      .alias-row-actions {
        display: flex;
        gap: 5px;
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(st);
  }

  const toggleRow = document.createElement('div');
  toggleRow.className = 'vande-mem-toggle-row';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'vande-mem-toggle-btn';
  toggleBtn.textContent = '🧠 + Memory Preferences (Berth, Class, Stations)';

  const cancelEditBtn = document.createElement('button');
  cancelEditBtn.type = 'button';
  cancelEditBtn.className = 'btn-sm btn-light hidden';
  cancelEditBtn.textContent = 'Cancel Edit';

  toggleRow.append(toggleBtn, cancelEditBtn);

  const drawer = document.createElement('div');
  drawer.className = 'vande-mem-drawer hidden';
  drawer.innerHTML = `
    <div class="vande-mem-grid">
      <div class="field">
        <label for="aliasBerthPrefSelect">Default Berth</label>
        <select id="aliasBerthPrefSelect">
          <option value="">Any / Master List</option>
          <option value="Lower">Lower</option>
          <option value="Side Lower">Side Lower</option>
          <option value="Middle">Middle</option>
          <option value="Upper">Upper</option>
          <option value="Side Upper">Side Upper</option>
          <option value="Window Side">Window Side</option>
        </select>
      </div>
      <div class="field">
        <label for="aliasClassPrefSelect">Preferred Class</label>
        <select id="aliasClassPrefSelect">
          <option value="">Auto / Trip Default</option>
          <option value="SL">SL (Sleeper)</option>
          <option value="3E">3E (AC 3 Economy)</option>
          <option value="3A">3A (AC 3 Tier)</option>
          <option value="2A">2A (AC 2 Tier)</option>
          <option value="1A">1A (First AC)</option>
          <option value="CC">CC (Chair Car)</option>
          <option value="EC">EC (Exec Chair)</option>
          <option value="2S">2S (Second Sitting)</option>
        </select>
      </div>
      <div class="field">
        <label for="aliasFoodPrefSelect">Food Preference</label>
        <select id="aliasFoodPrefSelect">
          <option value="">No Default</option>
          <option value="NO_FOOD">No Food (Skip Pantry)</option>
          <option value="WANT_FOOD">Want Food</option>
        </select>
      </div>
      <div class="field">
        <label for="aliasTerminalsInput">Preferred Terminals</label>
        <input id="aliasTerminalsInput" class="upper" type="text" placeholder="e.g., BDTS, BVI or TNA" maxlength="32" />
      </div>
    </div>
    <div class="vande-mem-checks">
      <label><input id="aliasLbGuardChk" type="checkbox" /> Require Lower-Berth Allotment Guard</label>
      <label><input id="aliasSeniorComfortChk" type="checkbox" /> Avoid 1–5 AM Elder Arrivals</label>
    </div>
  `;

  aliasManageList.parentElement.insertBefore(toggleRow, aliasManageList);
  aliasManageList.parentElement.insertBefore(drawer, aliasManageList);

  memoryDrawerEls = {
    toggleBtn,
    cancelEditBtn,
    drawer,
    berthSel: drawer.querySelector('#aliasBerthPrefSelect'),
    classSel: drawer.querySelector('#aliasClassPrefSelect'),
    foodSel: drawer.querySelector('#aliasFoodPrefSelect'),
    terminalsInp: drawer.querySelector('#aliasTerminalsInput'),
    lbGuardChk: drawer.querySelector('#aliasLbGuardChk'),
    seniorChk: drawer.querySelector('#aliasSeniorComfortChk')
  };

  toggleBtn.addEventListener('click', () => {
    drawer.classList.toggle('hidden');
  });

  cancelEditBtn.addEventListener('click', () => {
    clearMemoryDrawerInputs();
  });

  return memoryDrawerEls;
}

function clearMemoryDrawerInputs() {
  editingAliasId = '';
  aliasNicknameInput.value = '';
  aliasMasterNameInput.value = '';
  saveAliasBtn.textContent = 'Save';
  if (!memoryDrawerEls) return;
  memoryDrawerEls.berthSel.value = '';
  memoryDrawerEls.classSel.value = '';
  memoryDrawerEls.foodSel.value = '';
  memoryDrawerEls.terminalsInp.value = '';
  memoryDrawerEls.lbGuardChk.checked = false;
  memoryDrawerEls.seniorChk.checked = false;
  memoryDrawerEls.cancelEditBtn.classList.add('hidden');
}

function loadProfileIntoMemoryEditor(profile) {
  const els = ensureFamilyMemoryDrawerUI();
  const norm = normalizeFamilyProfile(profile);
  if (!els || !norm) return;
  editingAliasId = norm.id;
  aliasNicknameInput.value = norm.nickname;
  aliasMasterNameInput.value = norm.masterName;
  els.berthSel.value = norm.defaultBerth && norm.defaultBerth !== 'No Preference' ? norm.defaultBerth : '';
  els.classSel.value = norm.preferredClass || '';
  els.foodSel.value = norm.foodPreference || '';
  els.terminalsInp.value = (norm.preferredTerminals || []).join(', ');
  els.lbGuardChk.checked = Boolean(norm.requireLowerBerthGuard);
  els.seniorChk.checked = Boolean(norm.seniorOrElder);
  els.drawer.classList.remove('hidden');
  els.cancelEditBtn.classList.remove('hidden');
  saveAliasBtn.textContent = 'Update';
  aliasNicknameInput.focus();
}

function formatPassengerWithMemory(prof) {
  if (!prof) return '';
  if (prof.defaultBerth && prof.defaultBerth !== 'No Preference') {
    return `${prof.masterName}, , , ${prof.defaultBerth}`;
  }
  return prof.masterName;
}

function applyProfileDefaultsToCurrentForm(prof) {
  if (!prof || currentArmed) return;
  if (prof.preferredClass && ALL_CLASSES.includes(prof.preferredClass)) {
    classSelect.value = prof.preferredClass;
    syncBackupClassOptions();
  }
  if (prof.foodPreference === 'NO_FOOD' || prof.foodPreference === 'WANT_FOOD') {
    foodPrefSelect.value = prof.foodPreference;
  }
  syncReservationChoices();
  if (prof.requireLowerBerthGuard) {
    const guardedCount = Array.from(psgnList.querySelectorAll('input'))
      .map((inp) => parsePassengerLine(inp.value))
      .filter(Boolean)
      .filter((p) => {
        const mProf = findFamilyProfileByAnyName(p.name);
        return mProf && mProf.requireLowerBerthGuard;
      }).length;
    const desiredChoice =
      guardedCount >= 2 ? RESERVATION_CHOICES.TWO_LOWER.value : RESERVATION_CHOICES.ONE_LOWER.value;
    syncReservationChoices(desiredChoice);
  }
}

function renderAliasesUI() {
  ensureFamilyMemoryDrawerUI();
  aliasChipsBar.replaceChildren();
  aliasManageList.replaceChildren();

  familyAliases = (familyAliases || []).map(normalizeFamilyProfile).filter(Boolean);

  if (familyAliases.length > 0) {
    aliasChipsBar.classList.remove('hidden');
    for (const item of familyAliases) {
      const traitSummary = formatProfileTraitSummary(item);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = `+ ${item.nickname}${item.defaultBerth ? ` (${item.defaultBerth})` : ''}`;
      chip.title = traitSummary
        ? `${item.nickname} → ${item.masterName} [${traitSummary}]`
        : `${item.nickname} → ${item.masterName}`;
      chip.addEventListener('click', () => {
        const inputs = Array.from(psgnList.querySelectorAll('input'));
        const alreadyIn = inputs.some((i) => {
          const parsed = parsePassengerLine(i.value);
          return parsed && parsed.name.toLowerCase() === item.masterName.toLowerCase();
        });
        if (alreadyIn) {
          showToast(`${item.nickname} is already in the passenger list.`);
          return;
        }
        const formatted = formatPassengerWithMemory(item);
        const empty = inputs.find((i) => !i.value.trim());
        if (empty) empty.value = formatted;
        else addPassengerRow(formatted, false);
        applyProfileDefaultsToCurrentForm(item);
        queueDraftSave();
        if (traitSummary) {
          showToast(`Added ${item.nickname} with saved memory (${traitSummary})`);
        }
      });
      aliasChipsBar.appendChild(chip);

      const row = document.createElement('div');
      row.className = 'alias-row';

      const mainCol = document.createElement('div');
      mainCol.className = 'alias-row-main';
      const label = document.createElement('span');
      label.textContent = `${item.nickname} → ${item.masterName}`;
      mainCol.appendChild(label);

      if (traitSummary) {
        const sub = document.createElement('span');
        sub.className = 'alias-trait-badges';
        sub.textContent = `🧠 ${traitSummary}`;
        mainCol.appendChild(sub);
      }

      const actionsCol = document.createElement('div');
      actionsCol.className = 'alias-row-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-sm btn-light';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => {
        loadProfileIntoMemoryEditor(item);
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-sm btn-danger-light';
      del.textContent = 'Remove';
      del.addEventListener('click', () => {
        familyAliases = familyAliases.filter((a) => a.id !== item.id);
        if (editingAliasId === item.id) clearMemoryDrawerInputs();
        renderAliasesUI();
        sendToExtension({ action: 'SAVE_DATA', storagePatch: { familyAliases } });
      });

      actionsCol.append(editBtn, del);
      row.append(mainCol, actionsCol);
      aliasManageList.appendChild(row);
    }
  } else {
    aliasChipsBar.classList.add('hidden');
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = 'Save family profiles (berth, class, preferred terminals, food) or teach them in chat.';
    aliasManageList.appendChild(hint);
  }
}

function ensureIrctcPortalExtensionsStyles() {
  if (document.getElementById('vandeIrctcLinkStyles')) return;
  const st = document.createElement('style');
  st.id = 'vandeIrctcLinkStyles';
  st.textContent = `
    .vande-login-vault-wrap {
      margin: 10px 0 12px;
      padding: 8px 11px;
      border-radius: 11px;
      background: rgba(8, 18, 40, 0.58);
      border: 1px solid rgba(148, 163, 184, 0.24);
    }
    .vande-login-vault-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .vande-login-toggle-btn {
      height: 27px;
      padding: 0 11px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(37, 99, 235, 0.22);
      color: #dbeafe;
      border: 1px solid rgba(96, 165, 250, 0.42);
      cursor: pointer;
    }
    .vande-login-toggle-btn:hover {
      background: rgba(249, 115, 22, 0.24);
      color: #ffedd5;
      border-color: rgba(251, 146, 60, 0.55);
    }
    .vande-login-status-pill {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.16);
      color: #cbd5e1;
      border: 1px solid rgba(148, 163, 184, 0.28);
    }
    .vande-login-status-pill.saved {
      background: rgba(22, 163, 74, 0.22);
      color: #bbf7d0;
      border-color: rgba(74, 222, 128, 0.44);
    }
    .vande-login-drawer {
      margin-top: 9px;
      padding-top: 9px;
      border-top: 1px solid rgba(148, 163, 184, 0.2);
    }
    .vande-login-drawer.hidden { display: none !important; }
    .vande-login-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    @media (max-width: 620px) {
      .vande-login-grid { grid-template-columns: 1fr; }
    }
    .vande-pass-row {
      display: flex;
      gap: 5px;
      align-items: center;
    }
    .vande-pass-row input { flex: 1; min-width: 0; }
    .vande-login-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 8px;
      flex-wrap: wrap;
    }
    .vande-login-btns {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .vande-login-note {
      font-size: 10.5px;
      color: #94a3b8;
      line-height: 1.35;
      margin-top: 6px;
    }
    .vande-live-probe-wrap {
      margin: 10px 0 10px;
      padding: 9px 11px;
      border-radius: 11px;
      background: rgba(8, 18, 40, 0.52);
      border: 1px solid rgba(96, 165, 250, 0.24);
    }
    .vande-live-probe-bar {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .vande-probe-btn {
      height: 29px;
      padding: 0 12px;
      border-radius: 8px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(37, 99, 235, 0.26);
      color: #e0f2fe;
      border: 1px solid rgba(96, 165, 250, 0.45);
      cursor: pointer;
    }
    .vande-probe-btn:hover:not(:disabled) {
      background: rgba(37, 99, 235, 0.42);
    }
    .vande-probe-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .vande-probe-hint {
      font-size: 10.5px;
      color: #94a3b8;
    }
    .vande-probe-results {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .vande-probe-results.hidden { display: none !important; }
    .vande-seat-chip {
      padding: 4px 9px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 700;
      border: 1px solid rgba(148, 163, 184, 0.32);
      background: rgba(15, 23, 42, 0.78);
      color: #e2e8f0;
      cursor: pointer;
    }
    .vande-seat-chip.avl {
      border-color: rgba(74, 222, 128, 0.5);
      background: rgba(20, 83, 45, 0.42);
      color: #bbf7d0;
    }
    .vande-seat-chip.rac {
      border-color: rgba(251, 191, 36, 0.5);
      background: rgba(120, 53, 15, 0.42);
      color: #fde68a;
    }
    .vande-seat-chip.unavl {
      border-color: rgba(248, 113, 113, 0.45);
      background: rgba(127, 29, 29, 0.38);
      color: #fecaca;
    }
    .vande-warmup-btn {
      background: rgba(234, 88, 12, 0.24) !important;
      color: #ffedd5 !important;
      border: 1px solid rgba(251, 146, 60, 0.5) !important;
    }
    .vande-warmup-btn:hover:not(:disabled) {
      background: rgba(234, 88, 12, 0.4) !important;
    }
  `;
  document.head.appendChild(st);
}

function renderIrctcCredStatusUI() {
  if (!irctcLoginDrawerEls) return;
  const { statusPill, clearBtn } = irctcLoginDrawerEls;
  if (irctcCredStatus && irctcCredStatus.hasCredentials) {
    statusPill.textContent = `Saved: ${irctcCredStatus.maskedUser} · Manual Captcha Focus`;
    statusPill.className = 'vande-login-status-pill saved';
    clearBtn.disabled = false;
  } else {
    statusPill.textContent = 'Not saved (Manual Login)';
    statusPill.className = 'vande-login-status-pill';
    clearBtn.disabled = true;
  }
}

function ensureIrctcLoginDrawerUI() {
  if (irctcLoginDrawerEls || !scheduleBanner || !scheduleBanner.parentElement) return irctcLoginDrawerEls;
  ensureIrctcPortalExtensionsStyles();

  const wrap = document.createElement('div');
  wrap.className = 'vande-login-vault-wrap';
  wrap.innerHTML = `
    <div class="vande-login-vault-bar">
      <button type="button" id="irctcVaultToggleBtn" class="vande-login-toggle-btn">🔐 IRCTC Auto-Login</button>
      <span id="irctcVaultStatusPill" class="vande-login-status-pill">Not saved (Manual Login)</span>
    </div>
    <div id="irctcVaultDrawer" class="vande-login-drawer hidden">
      <div class="vande-login-grid">
        <div class="field">
          <label for="irctcVaultUserInp">IRCTC User ID</label>
          <input id="irctcVaultUserInp" type="text" autocomplete="off" spellcheck="false" placeholder="Enter IRCTC User Name" maxlength="48" />
        </div>
        <div class="field">
          <label for="irctcVaultPassInp">IRCTC Password</label>
          <div class="vande-pass-row">
            <input id="irctcVaultPassInp" type="password" autocomplete="new-password" placeholder="Enter IRCTC Password" maxlength="64" />
            <button type="button" id="irctcVaultShowBtn" class="btn-sm btn-light">Show</button>
          </div>
        </div>
      </div>
      <div class="vande-login-actions">
        <div class="vande-login-btns">
          <button type="button" id="irctcVaultSaveBtn" class="btn-sm">Save to Extension</button>
          <button type="button" id="irctcVaultClearBtn" class="btn-sm btn-danger-light" disabled>Clear</button>
        </div>
      </div>
      <div class="vande-login-note">
        Stored locally inside Chrome extension storage on this computer only — never saved to web storage or servers. Auto-opens IRCTC Login, fills User ID &amp; Password, and focuses the Captcha box.
      </div>
    </div>
  `;

  scheduleBanner.parentElement.insertBefore(wrap, scheduleBanner.nextSibling);

  const toggleBtn = wrap.querySelector('#irctcVaultToggleBtn');
  const statusPill = wrap.querySelector('#irctcVaultStatusPill');
  const drawer = wrap.querySelector('#irctcVaultDrawer');
  const userInp = wrap.querySelector('#irctcVaultUserInp');
  const passInp = wrap.querySelector('#irctcVaultPassInp');
  const showBtn = wrap.querySelector('#irctcVaultShowBtn');
  const saveBtn = wrap.querySelector('#irctcVaultSaveBtn');
  const clearBtn = wrap.querySelector('#irctcVaultClearBtn');

  toggleBtn.addEventListener('click', () => {
    drawer.classList.toggle('hidden');
    if (!drawer.classList.contains('hidden')) {
      userInp.focus();
    }
  });

  showBtn.addEventListener('click', () => {
    const isHidden = passInp.type === 'password';
    passInp.type = isHidden ? 'text' : 'password';
    showBtn.textContent = isHidden ? 'Hide' : 'Show';
  });

  saveBtn.addEventListener('click', () => {
    if (!extConnected) {
      showToast('Connect the Chrome extension first before saving IRCTC credentials.', true);
      return;
    }
    const username = (userInp.value || '').trim();
    const password = passInp.value || '';
    if (!username || !password) {
      showToast('Enter both your IRCTC User ID and Password.', true);
      return;
    }
    sendToExtension({ action: 'SAVE_IRCTC_CREDENTIALS', username, password });
    passInp.value = '';
    passInp.type = 'password';
    showBtn.textContent = 'Show';
    userInp.value = '';
    drawer.classList.add('hidden');
    showToast('Saved IRCTC login to Chrome extension vault!');
  });

  clearBtn.addEventListener('click', () => {
    if (!extConnected) return;
    sendToExtension({ action: 'CLEAR_IRCTC_CREDENTIALS' });
    userInp.value = '';
    passInp.value = '';
    showToast('Cleared saved IRCTC login from extension.');
  });

  irctcLoginDrawerEls = { wrap, toggleBtn, statusPill, drawer, userInp, passInp, showBtn, saveBtn, clearBtn };
  renderIrctcCredStatusUI();
  return irctcLoginDrawerEls;
}

function classifySeatStatusTone(statusStr) {
  const s = String(statusStr || '').toUpperCase();
  if (/AVAILABLE|CURR_AVBL|AVBL|AVL/.test(s) && !/NOT\s*AVAILABLE/.test(s)) return 'avl';
  if (/\bRAC\b/.test(s)) return 'rac';
  if (/REGRET|NOT\s*AVAILABLE|WL|CANCEL|DEPARTED|OUTSIDE/.test(s)) return 'unavl';
  return '';
}

window.VandeRenderFormLiveSeats = function renderExternalSeatResultsOnForm(trainNumber, results) {
  const els = ensureLiveSeatCheckUI();
  if (!els || !Array.isArray(results) || results.length === 0) return;
  els.resultsBox.classList.remove('hidden');
  els.resultsBox.replaceChildren();
  for (const item of results) {
    const chip = document.createElement('button');
    chip.type = 'button';
    const tone = classifySeatStatusTone(item.status);
    chip.className = `vande-seat-chip${tone ? ` ${tone}` : ''}`;
    chip.textContent = `${item.travelClass}: ${item.status}${item.fare ? ` · ${item.fare}` : ''}`;
    chip.title = `Click to set Main Class to ${item.travelClass}`;
    chip.addEventListener('click', () => {
      if (currentArmed || currentWarmup) return;
      if (ALL_CLASSES.includes(item.travelClass)) {
        classSelect.value = item.travelClass;
        syncBackupClassOptions();
        queueDraftSave();
        showToast(`Selected class ${item.travelClass} for Train ${trainNumber}`);
      }
    });
    els.resultsBox.appendChild(chip);
  }
};

async function runDirectFormSeatCheck() {
  if (!extConnected) {
    showToast('Extension bridge not connected — enable Vande Sisters 3.1 in Chrome.', true);
    return;
  }
  if (currentArmed || currentWarmup) {
    showToast('Click Stop first before running a live seat check.', true);
    return;
  }
  const plan = readFormAsPlan();
  if (!plan.fromStation || !plan.toStation || !plan.travelDate || !plan.trainNumber) {
    showToast('Fill From, To, Journey Date, and Train No. (or click Find Trains on IRCTC).', true);
    return;
  }

  const els = ensureLiveSeatCheckUI();
  if (!els) return;

  const probeClasses = [plan.travelClass];
  if (plan.backupClass && !probeClasses.includes(plan.backupClass)) probeClasses.push(plan.backupClass);
  for (const c of ['3A', '2A', 'SL', '3E', 'CC', '1A']) {
    if (probeClasses.length >= 3) break;
    if (!probeClasses.includes(c)) probeClasses.push(c);
  }

  els.checkSeatsBtn.disabled = true;
  els.scoutTrainsBtn.disabled = true;
  els.checkSeatsBtn.textContent = 'Checking IRCTC...';
  els.resultsBox.classList.remove('hidden');
  els.resultsBox.innerHTML = '<span class="vande-probe-hint">Opening/querying background IRCTC tab for live seats &amp; fare...</span>';

  const requestId = `form_probe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const resp = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingFormProbeResolvers.delete(requestId);
      resolve({ ok: false, error: 'IRCTC seat check timed out.' });
    }, 34000);
    pendingFormProbeResolvers.set(requestId, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
    sendToExtension({
      action: 'PROBE_IRCTC_SEATS',
      requestId,
      probePayload: {
        trainNumber: plan.trainNumber,
        fromStation: plan.fromStation,
        toStation: plan.toStation,
        travelDate: plan.travelDate,
        quota: plan.quota || 'GENERAL',
        classesToProbe: probeClasses
      }
    });
  });

  els.checkSeatsBtn.disabled = currentArmed || currentWarmup;
  els.scoutTrainsBtn.disabled = currentArmed || currentWarmup;
  els.checkSeatsBtn.textContent = '🔎 Check Live Seats & Fare';
  els.resultsBox.replaceChildren();

  if (!resp || !resp.ok || !Array.isArray(resp.results) || resp.results.length === 0) {
    const errSpan = document.createElement('span');
    errSpan.className = 'vande-probe-hint';
    errSpan.style.color = '#fca5a5';
    errSpan.textContent = (resp && resp.error) || 'Could not fetch live seats from IRCTC.';
    els.resultsBox.appendChild(errSpan);
    showToast((resp && resp.error) || 'Live seat check failed.', true);
    return;
  }

  for (const item of resp.results) {
    const chip = document.createElement('button');
    chip.type = 'button';
    const tone = classifySeatStatusTone(item.status);
    chip.className = `vande-seat-chip${tone ? ` ${tone}` : ''}`;
    chip.textContent = `${item.travelClass}: ${item.status}${item.fare ? ` · ${item.fare}` : ''}`;
    chip.title = `Click to set Main Class to ${item.travelClass}`;
    chip.addEventListener('click', () => {
      if (currentArmed || currentWarmup) return;
      if (ALL_CLASSES.includes(item.travelClass)) {
        classSelect.value = item.travelClass;
        syncBackupClassOptions();
        queueDraftSave();
        showToast(`Selected class ${item.travelClass} for Train ${plan.trainNumber}`);
      }
    });
    els.resultsBox.appendChild(chip);
  }
  showToast(`Fetched live IRCTC availability for Train ${plan.trainNumber}!`);
}

async function runDirectFormTrainScout() {
  if (!extConnected) {
    showToast('Extension bridge not connected — enable Vande Sisters 3.1 in Chrome.', true);
    return;
  }
  if (currentArmed || currentWarmup) {
    showToast('Click Stop first before scouting trains.', true);
    return;
  }
  const plan = readFormAsPlan();
  if (!plan.fromStation || !plan.toStation || !plan.travelDate) {
    showToast('Fill From Station, To Station, and Journey Date first.', true);
    return;
  }

  const els = ensureLiveSeatCheckUI();
  if (!els) return;

  els.scoutTrainsBtn.disabled = true;
  els.checkSeatsBtn.disabled = true;
  els.scoutTrainsBtn.textContent = 'Finding Trains...';
  els.resultsBox.classList.remove('hidden');
  els.resultsBox.innerHTML = '<span class="vande-probe-hint">Searching trains on background IRCTC tab...</span>';

  const requestId = `form_scout_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const resp = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingFormScoutResolvers.delete(requestId);
      resolve({ ok: false, error: 'IRCTC train search timed out.' });
    }, 32000);
    pendingFormScoutResolvers.set(requestId, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
    sendToExtension({
      action: 'SCOUT_IRCTC_TRAINS',
      requestId,
      scoutPayload: {
        fromStation: plan.fromStation,
        toStation: plan.toStation,
        travelDate: plan.travelDate,
        quota: plan.quota || 'GENERAL'
      }
    });
  });

  els.scoutTrainsBtn.disabled = currentArmed || currentWarmup;
  els.checkSeatsBtn.disabled = currentArmed || currentWarmup;
  els.scoutTrainsBtn.textContent = '🧭 Find Trains on IRCTC';
  els.resultsBox.replaceChildren();

  if (!resp || !resp.ok || !Array.isArray(resp.trains) || resp.trains.length === 0) {
    const errSpan = document.createElement('span');
    errSpan.className = 'vande-probe-hint';
    errSpan.style.color = '#fca5a5';
    errSpan.textContent = (resp && resp.error) || 'No trains found on IRCTC for that route/date.';
    els.resultsBox.appendChild(errSpan);
    showToast((resp && resp.error) || 'No trains found.', true);
    return;
  }

  resp.trains.slice(0, 10).forEach((t) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'vande-seat-chip';
    const timeLabel = t.depTime && t.arrTime ? ` · ${t.depTime}→${t.arrTime}` : '';
    const clsLabel = Array.isArray(t.classes) && t.classes.length > 0 ? ` [${t.classes.join('/')}]` : '';
    chip.textContent = `${t.trainNumber} ${t.trainName}${timeLabel}${clsLabel}`;
    chip.title = `Click to select Train ${t.trainNumber}`;
    chip.addEventListener('click', () => {
      if (currentArmed || currentWarmup) return;
      trainInput.value = t.trainNumber;
      if (Array.isArray(t.classes) && t.classes.length > 0 && !t.classes.includes(classSelect.value)) {
        const matchCls = t.classes.find((c) => ALL_CLASSES.includes(c));
        if (matchCls) {
          classSelect.value = matchCls;
          syncBackupClassOptions();
        }
      }
      if (window.VandeWatchdogUI && typeof window.VandeWatchdogUI.setSelectedTrainMeta === 'function') {
        window.VandeWatchdogUI.setSelectedTrainMeta({
          trainNumber: t.trainNumber,
          trainName: t.trainName || '',
          fromStation: plan.fromStation,
          toStation: plan.toStation,
          depTime: t.depTime || '',
          boardingDayNumber: 1,
          forceAutoMode: true,
          silentAutoModeToast: true
        });
      }
      trainInput.dispatchEvent(new Event('input', { bubbles: true }));
      trainInput.dispatchEvent(new Event('change', { bubbles: true }));
      queueDraftSave();
      runDirectFormSeatCheck();
    });
    els.resultsBox.appendChild(chip);
  });
  showToast(`Found ${resp.trains.length} train(s) on IRCTC — click any train to select it!`);
}

function ensureLiveSeatCheckUI() {
  if (liveSeatBarEls || !armBtn || !armBtn.parentElement || !armBtn.parentElement.parentElement) {
    return liveSeatBarEls;
  }
  ensureIrctcPortalExtensionsStyles();

  const wrap = document.createElement('div');
  wrap.className = 'vande-live-probe-wrap';
  wrap.innerHTML = `
    <div class="vande-live-probe-bar">
      <button type="button" id="vandeCheckLiveSeatsBtn" class="vande-probe-btn">🔎 Check Live Seats &amp; Fare</button>
      <button type="button" id="vandeScoutTrainsBtn" class="vande-probe-btn">🧭 Find Trains on IRCTC</button>
      <span class="vande-probe-hint">Auto-opens a parked background IRCTC tab (no login needed)</span>
    </div>
    <div id="vandeLiveProbeResults" class="vande-probe-results hidden"></div>
  `;

  const actionRow = armBtn.parentElement;
  actionRow.parentElement.insertBefore(wrap, actionRow);

  const checkSeatsBtn = wrap.querySelector('#vandeCheckLiveSeatsBtn');
  const scoutTrainsBtn = wrap.querySelector('#vandeScoutTrainsBtn');
  const resultsBox = wrap.querySelector('#vandeLiveProbeResults');

  checkSeatsBtn.addEventListener('click', runDirectFormSeatCheck);
  scoutTrainsBtn.addEventListener('click', runDirectFormTrainScout);

  liveSeatBarEls = { wrap, checkSeatsBtn, scoutTrainsBtn, resultsBox };
  return liveSeatBarEls;
}

function warmupFromDashboard() {
  if (!extConnected) {
    showToast('Extension bridge not connected yet — make sure Vande Sisters 3.1 is enabled in Chrome.', true);
    return;
  }
  const plan = readFormAsPlan();
  sendToExtension({ action: 'WARMUP_IRCTC', plan });
  const hasRoute = Boolean(plan.fromStation && plan.toStation && plan.travelDate);
  showToast(
    hasRoute
      ? 'Opening IRCTC for Auto-Login & Train-List Warmup — type Captcha when focused!'
      : 'Opening IRCTC for Auto-Login — type Captcha when focused!'
  );
}

function ensureWarmupActionUI() {
  if (warmupActionBtn || !armOpenIrctcBtn || !armOpenIrctcBtn.parentElement) return warmupActionBtn;
  ensureIrctcPortalExtensionsStyles();

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'warmupIrctcBtn';
  btn.className = `${armBtn ? armBtn.className : ''} vande-warmup-btn`.trim();
  btn.textContent = '🔥 Warm Up & Login';
  btn.title = 'Open/focus IRCTC, auto-fill saved User ID & Password, focus Captcha, and pre-load Train List';
  btn.addEventListener('click', warmupFromDashboard);

  armOpenIrctcBtn.parentElement.insertBefore(btn, stopBtn || null);
  warmupActionBtn = btn;
  return warmupActionBtn;
}

function renderAgentStatusUI(armed, alertObj, warmupActive = false) {
  ensureIrctcLoginDrawerUI();
  ensureLiveSeatCheckUI();
  ensureWarmupActionUI();

  currentArmed = Boolean(armed);
  currentWarmup = Boolean(warmupActive) && !currentArmed;
  currentAlert = alertObj && alertObj.message ? alertObj : null;

  if (currentAlert) {
    alertBanner.textContent = currentAlert.message;
    alertBanner.classList.add('open');
  } else {
    alertBanner.textContent = '';
    alertBanner.classList.remove('open');
  }

  if (currentArmed) {
    agentStatusBadge.textContent = 'ARMED';
    agentStatusBadge.className = 'pill armed';
  } else if (currentWarmup) {
    agentStatusBadge.textContent = 'WARMING UP';
    agentStatusBadge.className = 'pill attention';
  } else if (currentAlert) {
    agentStatusBadge.textContent = 'CHECK DETAILS';
    agentStatusBadge.className = 'pill attention';
  } else {
    agentStatusBadge.textContent = 'STOPPED';
    agentStatusBadge.className = 'pill stopped';
  }

  armBtn.disabled = currentArmed;
  armOpenIrctcBtn.disabled = currentArmed;
  if (warmupActionBtn) warmupActionBtn.disabled = currentArmed || currentWarmup;
  stopBtn.disabled = !(currentArmed || currentWarmup);

  if (liveSeatBarEls) {
    liveSeatBarEls.checkSeatsBtn.disabled = currentArmed || currentWarmup;
    liveSeatBarEls.scoutTrainsBtn.disabled = currentArmed || currentWarmup;
  }

  // Lock checkout & journey fields while armed so background edits never mutate an active booking
  [
    quotaSelect,
    fromInput,
    toInput,
    dateInput,
    trainInput,
    classSelect,
    paymentMethodSelect,
    foodPrefSelect,
    netbankingBankSelect,
    reservationChoiceSelect,
    addPsgnBtn,
    savedTripsSelect
  ].forEach((el) => {
    if (el) el.disabled = currentArmed;
  });
  psgnList.querySelectorAll('input, button').forEach((el) => {
    el.disabled = currentArmed;
  });
  if (!currentArmed) {
    syncBackupClassOptions();
    syncScheduleAndPaymentUI();
    deleteTripBtn.disabled = !savedTripsSelect.value;
  } else {
    modeSelect.disabled = true;
    backupClassSelect.disabled = true;
    deleteTripBtn.disabled = true;
  }
}

function validatePlan(plan) {
  const missing = [];
  if (!plan.fromStation) missing.push('From Station');
  if (!plan.toStation) missing.push('To Station');
  if (plan.fromStation && plan.toStation && plan.fromStation === plan.toStation) {
    missing.push('different From & To stations');
  }
  if (!plan.travelDate) missing.push('Journey Date');
  if (!plan.trainNumber) missing.push('Train No.');
  if (plan.paymentMethod === 'NETBANKING' && !plan.netbankingBank) missing.push('Netbanking Bank');
  if (!plan.passengers || plan.passengers.length === 0) missing.push('at least 1 Passenger');
  return missing;
}

function armFromDashboard(openIrctcTab = false) {
  if (!extConnected) {
    showToast('Extension bridge not connected yet — make sure Vande Sisters 3.1 is enabled in Chrome.', true);
    return;
  }
  const plan = readFormAsPlan();
  const missing = validatePlan(plan);
  if (missing.length > 0) {
    showToast(`Please fill: ${missing.join(', ')}`, true);
    return;
  }
  const routeErr =
    window.VandeWatchdogUI && typeof window.VandeWatchdogUI.getRouteValidationError === 'function'
      ? window.VandeWatchdogUI.getRouteValidationError()
      : '';
  if (routeErr) {
    showToast(routeErr, true);
    return;
  }

  recordEpisodicBookingMemory(plan);
  sendToExtension({ action: 'ARM_AGENT', plan, openIrctcTab: Boolean(openIrctcTab) });
  showToast(
    openIrctcTab
      ? irctcCredStatus && irctcCredStatus.hasCredentials
        ? 'Agent ARMED — focusing IRCTC & auto-filling Login!'
        : 'Agent ARMED — opening/focusing IRCTC!'
      : 'Agent ARMED in Chrome!'
  );
}

// --- Listen for Live State Sync & Probe Results From bridge.js ---
window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;

  if (event.data.type === 'PROBE_IRCTC_SEATS_RESULT') {
    const reqId = String(event.data.requestId || '');
    const resolver = pendingFormProbeResolvers.get(reqId);
    if (resolver) {
      pendingFormProbeResolvers.delete(reqId);
      resolver(event.data.payload || { ok: false, error: 'Empty probe response.' });
    }
    return;
  }

  if (event.data.type === 'SCOUT_IRCTC_TRAINS_RESULT') {
    const reqId = String(event.data.requestId || '');
    const resolver = pendingFormScoutResolvers.get(reqId);
    if (resolver) {
      pendingFormScoutResolvers.delete(reqId);
      resolver(event.data.payload || { ok: false, error: 'Empty scout response.' });
    }
    return;
  }

  if (event.data.type !== 'STATE_SYNC') return;

  markExtensionConnected(event.data.version);
  const data = event.data.payload || {};

  if (data.irctcCredStatus && typeof data.irctcCredStatus === 'object') {
    irctcCredStatus = data.irctcCredStatus;
    ensureIrctcLoginDrawerUI();
    renderIrctcCredStatusUI();
  }

  savedTrips = Array.isArray(data.savedTrips) ? data.savedTrips : [];
  renderSavedTripsUI();

  familyAliases = Array.isArray(data.familyAliases) ? data.familyAliases : [];
  renderAliasesUI();

  if (
    data.lastSystem2Heal &&
    data.lastSystem2Heal.at &&
    data.lastSystem2Heal.at > lastShownSystem2HealAt &&
    Date.now() - data.lastSystem2Heal.at < 25000
  ) {
    lastShownSystem2HealAt = data.lastSystem2Heal.at;
    showToast(`🧠 System-2 Vision recovered IRCTC step: ${data.lastSystem2Heal.reason || data.lastSystem2Heal.stage}`);
  }

  renderAgentStatusUI(data.armed, data.agentAlert, data.warmupActive);

  if (!initialSyncDone) {
    initialSyncDone = true;
    if (data.armed && data.bookingPlan) {
      fillFormFromPlan(data.bookingPlan);
      renderAgentStatusUI(data.armed, data.agentAlert, data.warmupActive);
    } else if (lastLocalEditAt === 0) {
      resetFormToDefault();
      if (!data.armed) {
        sendToExtension({
          action: 'SAVE_DATA',
          storagePatch: { bookingPlan: readFormAsPlan() }
        });
      }
    }
  }
});

// Reset form if restored from browser back/forward cache
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    lastLocalEditAt = 0;
    resetFormToDefault();
  }
});

// --- UI Events ---
saveAliasBtn.addEventListener('click', () => {
  const nickname = aliasNicknameInput.value.trim();
  const masterName = aliasMasterNameInput.value.trim().toUpperCase();
  if (!nickname || !masterName) {
    showToast('Enter both a Nickname and exact IRCTC Master List name.', true);
    return;
  }
  const els = ensureFamilyMemoryDrawerUI();
  const saved = upsertFamilyMemoryProfile({
    id: editingAliasId || undefined,
    nickname,
    masterName,
    defaultBerth: els ? els.berthSel.value : '',
    preferredClass: els ? els.classSel.value : '',
    foodPreference: els ? els.foodSel.value : '',
    preferredTerminals: els ? els.terminalsInp.value : '',
    requireLowerBerthGuard: els ? els.lbGuardChk.checked : false,
    seniorOrElder: els ? els.seniorChk.checked : false
  });

  clearMemoryDrawerInputs();
  const summary = formatProfileTraitSummary(saved);
  showToast(summary ? `Saved ${nickname} (${summary})!` : `Saved profile "${nickname}"!`);
});

savedTripsSelect.addEventListener('change', () => {
  const id = savedTripsSelect.value;
  deleteTripBtn.disabled = !id;
  const found = savedTrips.find((t) => t.id === id);
  if (found) {
    fillFormFromPlan(found.plan);
    tripNameInput.value = found.name;
    queueDraftSave();
    showToast(`Loaded "${found.name}"!`);
  }
});

saveTripBtn.addEventListener('click', () => {
  const plan = readFormAsPlan();
  const name =
    tripNameInput.value.trim() ||
    (plan.fromStation && plan.toStation ? `${plan.fromStation} to ${plan.toStation}` : '');
  if (!name) {
    showToast('Enter a trip name first.', true);
    tripNameInput.focus();
    return;
  }
  const idx = savedTrips.findIndex((t) => t.name.toLowerCase() === name.toLowerCase());
  let id;
  if (idx !== -1) {
    id = savedTrips[idx].id;
    savedTrips[idx] = { id, name, plan };
  } else {
    id = `trip_${Date.now()}`;
    savedTrips.push({ id, name, plan });
  }
  renderSavedTripsUI();
  savedTripsSelect.value = id;
  deleteTripBtn.disabled = false;
  sendToExtension({ action: 'SAVE_DATA', storagePatch: { savedTrips, bookingPlan: plan } });
  showToast(`Saved trip "${name}"!`);
});

deleteTripBtn.addEventListener('click', () => {
  const id = savedTripsSelect.value;
  if (!id) return;
  savedTrips = savedTrips.filter((t) => t.id !== id);
  tripNameInput.value = '';
  renderSavedTripsUI();
  sendToExtension({ action: 'SAVE_DATA', storagePatch: { savedTrips } });
  showToast('Deleted saved trip.');
});

quotaSelect.addEventListener('change', () => {
  enforcePassengerMax();
  syncBackupClassOptions();
  queueDraftSave();
});

classSelect.addEventListener('change', () => {
  syncBackupClassOptions();
  queueDraftSave();
});

modeSelect.addEventListener('change', () => {
  syncBackupClassOptions();
  queueDraftSave();
});

paymentMethodSelect.addEventListener('change', queueDraftSave);
foodPrefSelect.addEventListener('change', queueDraftSave);

function autoResolveManualStationInput(inputEl, fieldLabel) {
  if (!inputEl || currentArmed) return;
  const rawVal = (inputEl.value || '').trim();
  if (!rawVal) return;
  if (window.VandeFuzzyRail && typeof window.VandeFuzzyRail.resolveManualStationBox === 'function') {
    const out = window.VandeFuzzyRail.resolveManualStationBox(rawVal);
    if (!out) return;
    if (out.singleCode && out.singleCode !== rawVal.toUpperCase()) {
      inputEl.value = out.singleCode;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      showToast(`${fieldLabel}: resolved "${rawVal}" → ${out.singleCode} (${out.cityLabel})`);
    } else if (out.multiCodes && out.multiCodes.length > 1) {
      showToast(
        `${out.cityLabel} has multiple terminals (${out.multiCodes.slice(0, 4).join(', ')}) — pick a train in chat or enter the exact code.`,
        false
      );
    }
  }
}

fromInput.addEventListener('blur', () => autoResolveManualStationInput(fromInput, 'From Station'));
toInput.addEventListener('blur', () => autoResolveManualStationInput(toInput, 'To Station'));

[fromInput, toInput, dateInput, trainInput, backupClassSelect, netbankingBankSelect, reservationChoiceSelect].forEach(
  (el) => {
    el.addEventListener('input', queueDraftSave);
    el.addEventListener('change', queueDraftSave);
  }
);

addPsgnBtn.addEventListener('click', () => addPassengerRow(''));
armBtn.addEventListener('click', () => armFromDashboard(false));
armOpenIrctcBtn.addEventListener('click', () => armFromDashboard(true));
stopBtn.addEventListener('click', () => {
  sendToExtension({ action: 'STOP_AGENT' });
  showToast('Agent STOPPED.');
});

// --- Clean Default Form Init + Bridge Handshake ---
ensureIrctcLoginDrawerUI();
ensureLiveSeatCheckUI();
ensureWarmupActionUI();
resetFormToDefault();
renderAliasesUI();

if (document.documentElement.dataset.vandeSisterExt) {
  markExtensionConnected(document.documentElement.dataset.vandeSisterExt);
}
sendToExtension({ action: 'GET_STATE' });
setTimeout(() => {
  if (!initialSyncDone) sendToExtension({ action: 'GET_STATE' });
}, 450);
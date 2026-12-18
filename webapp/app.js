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
let currentAlert = null;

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
  return [p.name, p.age, p.gender, p.berth].filter(Boolean).join(', ');
}

function syncScheduleAndPaymentUI() {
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

function renderAliasesUI() {
  aliasChipsBar.replaceChildren();
  aliasManageList.replaceChildren();

  if (familyAliases.length > 0) {
    aliasChipsBar.classList.remove('hidden');
    for (const item of familyAliases) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = `+ ${item.nickname}`;
      chip.title = `${item.nickname} → ${item.masterName}`;
      chip.addEventListener('click', () => {
        const inputs = Array.from(psgnList.querySelectorAll('input'));
        if (inputs.some((i) => i.value.trim().toLowerCase() === item.masterName.toLowerCase())) {
          showToast(`${item.nickname} is already in the passenger list.`);
          return;
        }
        const empty = inputs.find((i) => !i.value.trim());
        if (empty) empty.value = item.masterName;
        else addPassengerRow(item.masterName, false);
        syncReservationChoices();
        queueDraftSave();
      });
      aliasChipsBar.appendChild(chip);

      const row = document.createElement('div');
      row.className = 'alias-row';
      const label = document.createElement('span');
      label.textContent = `${item.nickname} → ${item.masterName}`;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-sm btn-danger-light';
      del.textContent = 'Remove';
      del.addEventListener('click', () => {
        familyAliases = familyAliases.filter((a) => a.id !== item.id);
        renderAliasesUI();
        sendToExtension({ action: 'SAVE_DATA', storagePatch: { familyAliases } });
      });

      row.append(label, del);
      aliasManageList.appendChild(row);
    }
  } else {
    aliasChipsBar.classList.add('hidden');
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = 'Save shortcuts like Mom or Dad so anyone can add passengers in 1 click.';
    aliasManageList.appendChild(hint);
  }
}

function renderAgentStatusUI(armed, alertObj) {
  currentArmed = Boolean(armed);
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
  } else if (currentAlert) {
    agentStatusBadge.textContent = 'CHECK DETAILS';
    agentStatusBadge.className = 'pill attention';
  } else {
    agentStatusBadge.textContent = 'STOPPED';
    agentStatusBadge.className = 'pill stopped';
  }

  armBtn.disabled = currentArmed;
  armOpenIrctcBtn.disabled = currentArmed;
  stopBtn.disabled = !currentArmed;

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

  sendToExtension({ action: 'ARM_AGENT', plan });
  showToast(openIrctcTab ? 'Agent ARMED — opening IRCTC!' : 'Agent ARMED in Chrome!');

  if (openIrctcTab) {
    window.open('https://www.irctc.co.in/nget/train-search', '_blank');
  }
}

// --- Listen for Live State Sync From bridge.js ---
window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;
  if (event.data.type !== 'STATE_SYNC') return;

  markExtensionConnected(event.data.version);
  const data = event.data.payload || {};

  savedTrips = Array.isArray(data.savedTrips) ? data.savedTrips : [];
  renderSavedTripsUI();

  familyAliases = Array.isArray(data.familyAliases) ? data.familyAliases : [];
  renderAliasesUI();

  renderAgentStatusUI(data.armed, data.agentAlert);

  if (!initialSyncDone) {
    initialSyncDone = true;
    if (data.armed && data.bookingPlan) {
      fillFormFromPlan(data.bookingPlan);
      renderAgentStatusUI(data.armed, data.agentAlert);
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
  const idx = familyAliases.findIndex((a) => a.nickname.toLowerCase() === nickname.toLowerCase());
  if (idx !== -1) familyAliases[idx] = { ...familyAliases[idx], nickname, masterName };
  else familyAliases.push({ id: `alias_${Date.now()}`, nickname, masterName });

  aliasNicknameInput.value = '';
  aliasMasterNameInput.value = '';
  renderAliasesUI();
  sendToExtension({ action: 'SAVE_DATA', storagePatch: { familyAliases } });
  showToast(`Saved nickname "${nickname}"!`);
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
resetFormToDefault();
renderAliasesUI();

if (document.documentElement.dataset.vandeSisterExt) {
  markExtensionConnected(document.documentElement.dataset.vandeSisterExt);
}
sendToExtension({ action: 'GET_STATE' });
setTimeout(() => {
  if (!initialSyncDone) sendToExtension({ action: 'GET_STATE' });
}, 450);
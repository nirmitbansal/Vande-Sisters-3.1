(function initVandeWatchdogUI() {
  const WATCHDOG_EMAIL_STORAGE = 'vande_watchdog_email_v31';
  const TRAIN_META_CACHE_STORAGE = 'vande_watchdog_train_meta_v31';
  const FAMILY_PASSCODE_STORAGE = 'vande_family_passcode_v31';
  const LOCAL_RAILRADAR_KEY_STORAGE = 'vande_railradar_api_key_v31';
  const LOCAL_RAILRADAR_QUOTA_STORAGE = 'vande_railradar_quota_v31';
  const RAILRADAR_BASE = 'https://api.railradar.in/v1';
  const AC_CLASSES = new Set(['1A', '2A', '3A', '3E', 'CC', 'EC', 'EV']);
  const IS_LOCAL_DEV =
    window.location.protocol === 'file:' ||
    ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

  let selectedTrainMeta = {
    trainNumber: '',
    trainName: '',
    fromStation: '',
    toStation: '',
    depTime: '',
    boardingDayNumber: 1
  };
  let activeCloudTrips = [];
  const trainRouteCache = new Map();
  let scheduleLookupTimer = null;
  let scheduleLookupSeq = 0;
  let lastAutoModeKey = '';
  let routeValidationState = {
    error: '',
    canSwap: false,
    trainNo: '',
    from: '',
    to: ''
  };

  function setBoardingDayLock(locked, unlockedNote = 'Manual Fallback') {
    const daySel = document.getElementById('wdBoardingDaySelect');
    const dayLbl = document.querySelector('label[for="wdBoardingDaySelect"]');
    if (!daySel) return;
    daySel.disabled = Boolean(locked);
    if (locked) {
      daySel.setAttribute('tabindex', '-1');
      daySel.title = 'Auto-updated from Train No. & From Station (locked)';
      if (dayLbl) dayLbl.textContent = 'Train Boarding Day (at From Station · Auto)';
    } else {
      daySel.removeAttribute('tabindex');
      daySel.title = 'Schedule unavailable — you can select the boarding day manually';
      if (dayLbl) dayLbl.textContent = `Train Boarding Day (at From Station · ${unlockedNote})`;
    }
  }

  function getLocalRailRadarKey() {
    return (localStorage.getItem(LOCAL_RAILRADAR_KEY_STORAGE) || '').trim();
  }

  function syncQuotaBadgeFromHeader(resp) {
    const rem = resp && resp.headers && resp.headers.get('X-RateLimit-Remaining-Month');
    if (rem !== null && rem !== undefined && String(rem).trim() !== '') {
      const clean = String(rem).trim();
      localStorage.setItem(LOCAL_RAILRADAR_QUOTA_STORAGE, clean);
      const isExtLinked = Boolean(
        document.documentElement &&
          document.documentElement.dataset &&
          document.documentElement.dataset.vandeSisterExt
      );
      const badge = document.getElementById('railQuotaBadge');
      if (badge) {
        badge.textContent = isExtLinked
          ? `IRCTC Direct (Backup: ${clean})`
          : `RailRadar Backup: ${clean} left`;
        badge.classList.remove('hidden');
      }
    }
  }

  async function fetchRailRadarSchedule(params) {
    if (IS_LOCAL_DEV) {
      const apiKey = getLocalRailRadarKey();
      if (!apiKey) return null;
      let url = '';
      if (params.trainNo) {
        url = `${RAILRADAR_BASE}/trains/${encodeURIComponent(params.trainNo)}?haltsOnly=true`;
      } else {
        const qs = new URLSearchParams();
        if (params.date) qs.set('date', params.date);
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        url = `${RAILRADAR_BASE}/trains/between/${encodeURIComponent(params.src)}/${encodeURIComponent(params.dst)}${suffix}`;
      }
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json'
        }
      });
      syncQuotaBadgeFromHeader(resp);
      return resp;
    }

    const passcode = getPasscode();
    if (!passcode) return null;
    const qs = new URLSearchParams(params);
    const resp = await fetch(`/api/railradar?${qs.toString()}`, {
      method: 'GET',
      headers: {
        'x-family-passcode': passcode,
        Accept: 'application/json'
      }
    });
    syncQuotaBadgeFromHeader(resp);
    return resp;
  }

  function getTodayIstIso() {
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

  function addDaysISO(iso, deltaDays) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return dt.toISOString().slice(0, 10);
  }

  function formatPrettyISO(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '--';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'UTC',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(dt);
  }

  function minutesToHHMM(mins) {
    if (typeof mins !== 'number' || !Number.isFinite(mins) || mins < 0) return '';
    const wrapped = Math.floor(mins) % 1440;
    const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const mm = String(wrapped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function normalize24HourTime(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    let hh = NaN;
    let mm = NaN;
    const colon = s.match(/^(\d{1,2}):(\d{1,2})$/);
    if (colon) {
      hh = parseInt(colon[1], 10);
      mm = parseInt(colon[2], 10);
    } else if (/^\d{3,4}$/.test(s)) {
      const padded = s.padStart(4, '0');
      hh = parseInt(padded.slice(0, 2), 10);
      mm = parseInt(padded.slice(2, 4), 10);
    }
    if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      return '';
    }
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  function extractTimeFromCandidate(val) {
    if (val === null || val === undefined || typeof val === 'boolean') return '';
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      return minutesToHHMM(val);
    }
    if (typeof val === 'string') {
      const s = val.trim();
      if (!s || /^(src|dst|source|dest|na|n\/a|--|-)$/i.test(s)) return '';
      const iso = s.match(/T(\d{2}:\d{2})/);
      if (iso) return normalize24HourTime(iso[1]);
      const hm = s.match(/(\d{1,2}):(\d{2})/);
      if (hm) return normalize24HourTime(`${hm[1]}:${hm[2]}`);
    }
    return '';
  }

  function extractDayFromStop(stop, rawDepMinutes) {
    if (stop && typeof stop === 'object') {
      for (const k of ['day', 'dayNumber', 'dayCount', 'day_number', 'departureDay', 'fromDay', 'boardingDay']) {
        const n = Number(stop[k]);
        if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
      }
    }
    if (typeof rawDepMinutes === 'number' && Number.isFinite(rawDepMinutes) && rawDepMinutes >= 1440) {
      return Math.min(6, Math.floor(rawDepMinutes / 1440) + 1);
    }
    return 1;
  }

  function getStopCode(stop) {
    return String(
      stop?.stationCode || stop?.station_code || stop?.code || stop?.stnCode || stop?.station?.code || ''
    )
      .trim()
      .toUpperCase();
  }

  function getStopOrderValue(stop) {
    for (const v of [stop?.sequence, stop?.seq, stop?.stopNumber, stop?.stop_number, stop?.serialNo]) {
      if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) {
        return Number(v);
      }
    }
    return null;
  }

  function extractRouteFromPayload(payload) {
    const inner = payload && payload.data !== undefined ? payload.data : payload;
    if (!inner || typeof inner !== 'object') return { trainName: '', stops: [] };
    const trainObj = inner.train && typeof inner.train === 'object' ? inner.train : inner;
    const trainName = String(
      trainObj.trainName || trainObj.train_name || trainObj.name || inner.trainName || ''
    ).trim();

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
    const stops = rawStops.slice();
    const orderVals = stops.map(getStopOrderValue);
    if (stops.length > 1 && orderVals.every((v) => v !== null)) {
      stops.sort((a, b) => getStopOrderValue(a) - getStopOrderValue(b));
    }
    return { trainName, stops };
  }

  function resolveStopFromRoute(routeData, fromStation, toStation) {
    if (!routeData || !Array.isArray(routeData.stops) || routeData.stops.length === 0) return null;
    const fromCode = String(fromStation || '').trim().toUpperCase();
    const toCode = String(toStation || '').trim().toUpperCase();
    const stops = routeData.stops;

    const fromIdx = fromCode ? stops.findIndex((s) => getStopCode(s) === fromCode) : 0;
    const toIdx = toCode ? stops.findIndex((s) => getStopCode(s) === toCode) : -1;

    if (fromCode && fromIdx === -1) {
      return {
        status: 'NO_HALT_FROM',
        error: `Train does not halt at ${fromCode}.`,
        placeholder: `No halt at ${fromCode}`
      };
    }

    if (toCode && toIdx === -1) {
      return {
        status: 'NO_HALT_TO',
        error: `Train does not halt at ${toCode}.`,
        placeholder: `No halt at ${toCode}`
      };
    }

    if (fromCode && toCode && fromIdx >= toIdx) {
      if (fromIdx === toIdx) {
        return {
          status: 'SAME_STATION',
          error: `From (${fromCode}) and To (${toCode}) cannot be the same station.`,
          placeholder: 'Same From & To station'
        };
      }
      return {
        status: 'WRONG_DIRECTION',
        canSwap: true,
        error: `Runs ${toCode} → ${fromCode}, never ${fromCode} → ${toCode}.`,
        placeholder: `Wrong direction (${toCode} → ${fromCode})`
      };
    }

    if (fromCode && fromIdx === stops.length - 1) {
      return {
        status: 'TERMINATES_AT_FROM',
        error: `Train terminates at ${fromCode} (cannot board here).`,
        placeholder: `Terminates at ${fromCode}`
      };
    }

    const stop = stops[fromIdx];
    const depCandidates = [
      stop.departureMinutes,
      stop.departure_minutes,
      stop.scheduledDepartureMinutes,
      stop.departureTime,
      stop.departure_time,
      stop.scheduledDeparture,
      stop.departure,
      stop.depTime
    ];

    let depTime = '';
    let rawDepMinutes = null;
    for (const c of depCandidates) {
      const t = extractTimeFromCandidate(c);
      if (t) {
        depTime = t;
        if (typeof c === 'number' && Number.isFinite(c)) rawDepMinutes = c;
        break;
      }
    }

    return {
      status: 'OK',
      trainName: routeData.trainName || '',
      fromStation: getStopCode(stop) || fromCode,
      toStation: toCode,
      depTime,
      boardingDayNumber: extractDayFromStop(stop, rawDepMinutes)
    };
  }

  function extractTrainArrayFromBetween(payload) {
    const inner = payload && payload.data !== undefined ? payload.data : payload;
    if (Array.isArray(inner)) return inner;
    if (!inner || typeof inner !== 'object') return [];
    const known = [
      inner.trains,
      inner.directTrains,
      inner.trainsBetween,
      inner.results,
      inner.items,
      inner.list
    ];
    return known.find((arr) => Array.isArray(arr)) || [];
  }

  function setRouteValidation(state) {
    routeValidationState = {
      error: (state && state.error) || '',
      canSwap: Boolean(state && state.canSwap),
      trainNo: (state && state.trainNo) || '',
      from: (state && state.from) || '',
      to: (state && state.to) || ''
    };
    renderRouteErrorBanner();
  }

  function renderRouteErrorBanner() {
    const trainEl = document.getElementById('trainInput');
    const hostBox = trainEl && trainEl.closest('.form-section-box');
    if (!hostBox) return;

    let banner = document.getElementById('wdRouteErrorBanner');
    if (!routeValidationState.error) {
      if (banner) banner.remove();
      return;
    }

    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'wdRouteErrorBanner';
      banner.className = 'wd-route-err';
      hostBox.appendChild(banner);
    }

    banner.replaceChildren();

    const msg = document.createElement('span');
    const trainLabel = routeValidationState.trainNo ? `Train ${routeValidationState.trainNo}: ` : '';
    msg.textContent = `⚠️ Route mismatch — ${trainLabel}${routeValidationState.error}`;
    banner.appendChild(msg);

    if (routeValidationState.canSwap && routeValidationState.from && routeValidationState.to) {
      const swapBtn = document.createElement('button');
      swapBtn.type = 'button';
      swapBtn.className = 'btn-sm wd-swap-btn';
      swapBtn.textContent = `⇄ Swap to ${routeValidationState.to} → ${routeValidationState.from}`;
      swapBtn.addEventListener('click', () => {
        const fromEl = document.getElementById('fromInput');
        const toEl = document.getElementById('toInput');
        if (!fromEl || !toEl) return;
        const oldFrom = fromEl.value;
        fromEl.value = toEl.value;
        toEl.value = oldFrom;
        fromEl.dispatchEvent(new Event('input', { bubbles: true }));
        fromEl.dispatchEvent(new Event('change', { bubbles: true }));
        toEl.dispatchEvent(new Event('input', { bubbles: true }));
        toEl.dispatchEvent(new Event('change', { bubbles: true }));
      });
      banner.appendChild(swapBtn);
    }
  }

  function getRouteValidationError() {
    if (!routeValidationState.error) return '';
    const prefix = routeValidationState.trainNo ? `Train ${routeValidationState.trainNo}: ` : '';
    return `${prefix}${routeValidationState.error}`;
  }

  function isOutsideArpWindow(arpDateIso) {
    if (!arpDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(arpDateIso)) return false;
    const arpOpenMs = Date.parse(`${arpDateIso}T08:00:00+05:30`);
    return Number.isFinite(arpOpenMs) && Date.now() < arpOpenMs;
  }

  function getTatkalAlertSlotLabel(tatkalTime) {
    return tatkalTime === '10:00' ? '09:00 & 09:30 IST' : '10:00 & 10:30 IST';
  }

  function computeDualDate(boardingIso, boardingDayNumber, travelClass) {
    const dayNum = Math.max(1, Number(boardingDayNumber) || 1);
    const originDate = addDaysISO(boardingIso, -(dayNum - 1));
    const cls = String(travelClass || '3A').toUpperCase();
    const isAC = AC_CLASSES.has(cls);
    const arpDate = addDaysISO(originDate, -60);
    const tatkalDate = addDaysISO(originDate, -1);
    const tatkalTime = isAC ? '10:00' : '11:00';
    const todayIst = getTodayIstIso();
    const tomorrowIst = addDaysISO(todayIst, 1);

    const outsideArp = isOutsideArpWindow(arpDate);
    const tatkalOpenMs = Date.parse(`${tatkalDate}T${tatkalTime}:00+05:30`);
    const isTatkalUpcoming =
      !outsideArp && Number.isFinite(tatkalOpenMs) && Date.now() < tatkalOpenMs + 15 * 60000;

    return {
      boardingDate: boardingIso,
      boardingDayNumber: dayNum,
      isShifted: dayNum > 1,
      originDate,
      arpDate,
      isOutsideArp: outsideArp,
      tatkalDate,
      tatkalTime,
      tatkalOpenMs,
      isTatkalUpcoming,
      isTatkalWindow: isTatkalUpcoming || originDate === tomorrowIst || tatkalDate === todayIst
    };
  }

  function isAgentCurrentlyArmed() {
    if (typeof currentArmed !== 'undefined' && currentArmed) return true;
    const badge = document.getElementById('agentStatusBadge');
    return Boolean(badge && badge.classList.contains('armed'));
  }

  function syncBookingModeForArp(options = {}) {
    const { force = false, silentToast = false } = options;
    const modeEl = document.getElementById('modeSelect');
    const quotaEl = document.getElementById('quotaSelect');
    const dateEl = document.getElementById('dateInput');
    const trainEl = document.getElementById('trainInput');
    const fromEl = document.getElementById('fromInput');
    const toEl = document.getElementById('toInput');
    const classEl = document.getElementById('classSelect');
    const dayEl = document.getElementById('wdBoardingDaySelect');

    if (!modeEl || !dateEl || !trainEl) return null;

    const trainNo = (trainEl.value || '').trim();
    const boardingIso = (dateEl.value || '').trim();
    const fromCode = ((fromEl && fromEl.value) || '').trim().toUpperCase();
    const toCode = ((toEl && toEl.value) || '').trim().toUpperCase();
    const travelClass = ((classEl && classEl.value) || '3A').toUpperCase();
    const dayNum = Number((dayEl && dayEl.value) || 1);

    if (!trainNo || !/^\d{4}-\d{2}-\d{2}$/.test(boardingIso)) {
      if (!trainNo) lastAutoModeKey = '';
      return null;
    }

    if (isAgentCurrentlyArmed()) return null;

    const quotaVal = ((quotaEl && quotaEl.value) || 'GENERAL').toUpperCase();
    if (quotaVal.includes('TATKAL')) return null;

    const contextKey = `${trainNo}|${fromCode}|${toCode}|${boardingIso}|${dayNum}`;
    if (!force && contextKey === lastAutoModeKey) return null;
    lastAutoModeKey = contextKey;

    const d = computeDualDate(boardingIso, dayNum, travelClass);
    const todayIst = getTodayIstIso();
    const opensToday = d.arpDate === todayIst;
    const arpOpenMs = Date.parse(`${d.arpDate}T08:00:00+05:30`);
    const isBefore8AmIst = Number.isFinite(arpOpenMs) && Date.now() < arpOpenMs;

    const desiredMode = opensToday && isBefore8AmIst ? 'ARP' : 'NORMAL';
    const prevMode = (modeEl.value || 'NORMAL').toUpperCase();
    const changed = prevMode !== desiredMode;

    if (changed) {
      modeEl.value = desiredMode;
      if (typeof syncBackupClassOptions === 'function') syncBackupClassOptions();
      if (typeof syncScheduleAndPaymentUI === 'function') syncScheduleAndPaymentUI();
      if (typeof queueDraftSave === 'function') queueDraftSave();
      renderDualDateCard();

      if (!silentToast && typeof showToast === 'function') {
        if (desiredMode === 'ARP') {
          showToast('ARP opens today at 8:00 AM IST — Booking Mode auto-switched to ARP.');
        } else if (opensToday) {
          showToast('Past 8:00 AM IST — Booking Mode auto-switched to NORMAL.');
        } else {
          showToast('Booking Mode auto-switched to NORMAL.');
        }
      }
    }

    return {
      changed,
      mode: desiredMode,
      opensToday,
      isBefore8AmIst,
      arpDate: d.arpDate
    };
  }

  function readTrainMetaCache() {
    try {
      const raw = localStorage.getItem(TRAIN_META_CACHE_STORAGE);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function writeTrainMetaCache(trainNumber, fromStation, toStation, meta) {
    const tr = String(trainNumber || '').trim();
    if (!tr) return;
    try {
      const map = readTrainMetaCache();
      const from = String(fromStation || '').trim().toUpperCase();
      const to = String(toStation || '').trim().toUpperCase();
      const entry = {
        trainNumber: tr,
        trainName: String(meta.trainName || ''),
        fromStation: from,
        toStation: to,
        depTime: normalize24HourTime(meta.depTime),
        boardingDayNumber: Math.max(1, Number(meta.boardingDayNumber) || 1),
        savedAt: Date.now()
      };
      if (from && to) {
        map[`${tr}|${from}|${to}`] = entry;
        map[`${tr}|${from}`] = entry;
      } else if (from) {
        map[`${tr}|${from}`] = entry;
      } else {
        map[tr] = entry;
      }
      const keys = Object.keys(map);
      if (keys.length > 80) {
        keys.sort((a, b) => (map[a].savedAt || 0) - (map[b].savedAt || 0));
        for (const k of keys.slice(0, keys.length - 80)) delete map[k];
      }
      localStorage.setItem(TRAIN_META_CACHE_STORAGE, JSON.stringify(map));
    } catch (_) {}
  }

  function lookupTrainMeta(trainNumber, fromStation, toStation) {
    const tr = String(trainNumber || '').trim();
    const from = String(fromStation || '').trim().toUpperCase();
    const to = String(toStation || '').trim().toUpperCase();
    if (!tr) return null;

    // 1. Full route in memory always wins (validates stop order & direction)
    if (trainRouteCache.has(tr)) {
      const resolved = resolveStopFromRoute(trainRouteCache.get(tr), from, to);
      if (resolved) {
        return { ...resolved, trainNumber: tr, fromStation: resolved.fromStation || from, toStation: to };
      }
    }

    // 2. Currently selected train in memory (preserves AI card selection across STATE_SYNC)
    if (
      selectedTrainMeta.trainNumber === tr &&
      selectedTrainMeta.depTime &&
      (!from || selectedTrainMeta.fromStation === from) &&
      (!to || (selectedTrainMeta.toStation && selectedTrainMeta.toStation === to))
    ) {
      return { status: 'OK', ...selectedTrainMeta };
    }

    // 3. Persistent localStorage cache (requires exact From+To match whenever To is filled)
    const map = readTrainMetaCache();
    if (to) {
      if (from && map[`${tr}|${from}|${to}`] && map[`${tr}|${from}|${to}`].depTime) {
        return { status: 'OK', ...map[`${tr}|${from}|${to}`] };
      }
    } else if (from) {
      if (map[`${tr}|${from}`] && map[`${tr}|${from}`].depTime) return { status: 'OK', ...map[`${tr}|${from}`] };
      if (map[tr] && map[tr].fromStation === from && map[tr].depTime) return { status: 'OK', ...map[tr] };
    } else if (map[tr] && map[tr].depTime) {
      return { status: 'OK', ...map[tr] };
    }

    // 4. Active Cloud Watchdog trips matching the exact route
    const cloudMatch = activeCloudTrips.find(
      (t) =>
        String(t.trainNo || '').trim() === tr &&
        (!from || String(t.from || '').trim().toUpperCase() === from) &&
        (!to || String(t.to || '').trim().toUpperCase() === to)
    );
    if (cloudMatch && normalize24HourTime(cloudMatch.boardingTime)) {
      return {
        status: 'OK',
        trainNumber: tr,
        trainName: cloudMatch.trainName || '',
        fromStation: String(cloudMatch.from || from).trim().toUpperCase(),
        toStation: String(cloudMatch.to || to).trim().toUpperCase(),
        depTime: normalize24HourTime(cloudMatch.boardingTime),
        boardingDayNumber: Math.max(1, Number(cloudMatch.boardingDayNumber) || 1)
      };
    }

    // 5. Trains already scouted directly from IRCTC or cached halts (0 external API calls)
    if (typeof window.VandeLookupKnownTrain === 'function') {
      const knownIrctc = window.VandeLookupKnownTrain(tr, from, to);
      if (knownIrctc && normalize24HourTime(knownIrctc.depTime)) {
        return {
          status: 'OK',
          trainNumber: tr,
          trainName: knownIrctc.trainName || '',
          fromStation: knownIrctc.fromStation || from,
          toStation: knownIrctc.toStation || to,
          depTime: normalize24HourTime(knownIrctc.depTime),
          boardingDayNumber: Math.max(1, Number(knownIrctc.boardingDayNumber) || 1)
        };
      }
    }

    return null;
  }

  function applyRouteValidationResult(trainNumber, fromStation, toStation, resolved) {
    const timeInp = document.getElementById('wdBoardingTimeInput');
    const daySel = document.getElementById('wdBoardingDaySelect');
    if (!timeInp || !daySel) return;

    if (resolved && resolved.status === 'OK' && resolved.depTime) {
      setRouteValidation({ error: '' });
      setSelectedTrainMeta({
        trainNumber,
        trainName: resolved.trainName || '',
        fromStation: resolved.fromStation || fromStation,
        toStation: resolved.toStation !== undefined ? resolved.toStation : toStation,
        depTime: resolved.depTime,
        boardingDayNumber: resolved.boardingDayNumber || 1
      });
      return;
    }

    selectedTrainMeta = {
      trainNumber,
      trainName: '',
      fromStation,
      toStation,
      depTime: '',
      boardingDayNumber: 1
    };
    timeInp.value = '';
    timeInp.placeholder = (resolved && resolved.placeholder) || 'Route mismatch';
    daySel.value = '1';
    setBoardingDayLock(true);
    setRouteValidation({
      error: (resolved && resolved.error) || `Does not run from ${fromStation} to ${toStation}.`,
      canSwap: Boolean(resolved && resolved.canSwap),
      trainNo: trainNumber,
      from: fromStation,
      to: toStation
    });
    renderDualDateCard();
  }

  async function fetchTrainDepTimeFromApi(trainNumber, fromStation, toStation, seq) {
    const timeInp = document.getElementById('wdBoardingTimeInput');
    const daySel = document.getElementById('wdBoardingDaySelect');
    if (!timeInp || !daySel) return;

    const hasAuth = IS_LOCAL_DEV ? Boolean(getLocalRailRadarKey()) : Boolean(getPasscode());
    if (!hasAuth) {
      timeInp.placeholder = IS_LOCAL_DEV
        ? 'Add RailRadar key in API Keys'
        : 'Auto-fills on live portal';
      if (IS_LOCAL_DEV) setBoardingDayLock(false, 'Local Manual');
      return;
    }

    timeInp.value = '';
    timeInp.placeholder = 'Checking route...';
    setBoardingDayLock(true);

    try {
      let routeData = trainRouteCache.get(trainNumber);
      if (!routeData) {
        const resp = await fetchRailRadarSchedule({ trainNo: trainNumber });
        if (seq !== scheduleLookupSeq) return;
        if (resp && resp.ok) {
          const payload = await resp.json().catch(() => ({}));
          const parsed = extractRouteFromPayload(payload);
          if (parsed.stops.length > 0) {
            routeData = parsed;
            trainRouteCache.set(trainNumber, routeData);
          }
        }
      }

      if (seq !== scheduleLookupSeq) return;

      if (routeData) {
        const resolved = resolveStopFromRoute(routeData, fromStation, toStation);
        if (resolved) {
          applyRouteValidationResult(trainNumber, fromStation, toStation, resolved);
          return;
        }
      }

      // Fallback: if /trains/{no} lacked stops and both From & To are present, check trains-between
      const dateIso = (document.getElementById('dateInput')?.value || '').trim();
      if (fromStation && toStation && fromStation !== toStation) {
        const fbParams = { src: fromStation, dst: toStation };
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) fbParams.date = dateIso;
        const fbResp = await fetchRailRadarSchedule(fbParams);
        if (seq !== scheduleLookupSeq) return;
        if (fbResp && fbResp.ok) {
          const fbPayload = await fbResp.json().catch(() => ({}));
          const list = extractTrainArrayFromBetween(fbPayload);
          const match = list.find((item) => {
            const nested = item?.train && typeof item.train === 'object' ? item.train : {};
            const num = String(
              nested.trainNumber || item?.trainNumber || item?.train_number || item?.number || ''
            ).trim();
            return num === trainNumber;
          });
          if (match) {
            const fromSched =
              match.fromStationSchedule ||
              match.from_station_schedule ||
              (typeof match.fromStation === 'object' ? match.fromStation : null) ||
              {};
            let depTime = '';
            let rawDepMins = null;
            for (const c of [
              fromSched.departureMinutes,
              fromSched.departure_minutes,
              fromSched.departureTime,
              fromSched.departure_time,
              fromSched.scheduledDeparture,
              fromSched.departure,
              match.departureMinutes,
              match.departureTime
            ]) {
              const t = extractTimeFromCandidate(c);
              if (t) {
                depTime = t;
                if (typeof c === 'number' && Number.isFinite(c)) rawDepMins = c;
                break;
              }
            }
            if (depTime) {
              const dayNum = extractDayFromStop(fromSched, rawDepMins);
              const tName = String(
                match.train?.trainName || match.trainName || match.train_name || ''
              ).trim();
              applyRouteValidationResult(trainNumber, fromStation, toStation, {
                status: 'OK',
                trainName: tName,
                fromStation,
                toStation,
                depTime,
                boardingDayNumber: dayNum
              });
              return;
            }
          }

          // Not found on from -> to: check reverse direction (to -> from)
          const revParams = { src: toStation, dst: fromStation };
          if (/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) revParams.date = dateIso;
          const revResp = await fetchRailRadarSchedule(revParams);
          if (seq !== scheduleLookupSeq) return;
          if (revResp && revResp.ok) {
            const revPayload = await revResp.json().catch(() => ({}));
            const revList = extractTrainArrayFromBetween(revPayload);
            const revMatch = revList.some((item) => {
              const nested = item?.train && typeof item.train === 'object' ? item.train : {};
              const num = String(
                nested.trainNumber || item?.trainNumber || item?.train_number || item?.number || ''
              ).trim();
              return num === trainNumber;
            });
            if (revMatch) {
              applyRouteValidationResult(trainNumber, fromStation, toStation, {
                status: 'WRONG_DIRECTION',
                canSwap: true,
                error: `Runs ${toStation} → ${fromStation}, never ${fromStation} → ${toStation}.`,
                placeholder: `Wrong direction (${toStation} → ${fromStation})`
              });
              return;
            }
          }

          applyRouteValidationResult(trainNumber, fromStation, toStation, {
            status: 'NOT_ON_ROUTE',
            error: `Does not run from ${fromStation} to ${toStation}.`,
            placeholder: `Not on ${fromStation} → ${toStation}`
          });
          return;
        }
      }

      if (seq !== scheduleLookupSeq) return;
      timeInp.value = '';
      timeInp.placeholder = 'Train schedule unavailable';
      setBoardingDayLock(false, 'Manual — Schedule Unavailable');
    } catch (_) {
      if (seq !== scheduleLookupSeq) return;
      timeInp.value = '';
      timeInp.placeholder = 'Schedule lookup failed';
      setBoardingDayLock(false, 'Manual — Schedule Unavailable');
    }
  }

  function syncMetaFromFormTrain(allowRemoteFetch = true) {
    const tr = (document.getElementById('trainInput')?.value || '').trim();
    const from = (document.getElementById('fromInput')?.value || '').trim().toUpperCase();
    const to = (document.getElementById('toInput')?.value || '').trim().toUpperCase();
    const timeInp = document.getElementById('wdBoardingTimeInput');
    const daySel = document.getElementById('wdBoardingDaySelect');
    if (!timeInp || !daySel) return;

    if (scheduleLookupTimer) {
      clearTimeout(scheduleLookupTimer);
      scheduleLookupTimer = null;
    }

    if (!/^\d{5}$/.test(tr)) {
      scheduleLookupSeq++;
      lastAutoModeKey = '';
      setRouteValidation({ error: '' });
      selectedTrainMeta = {
        trainNumber: tr,
        trainName: '',
        fromStation: from,
        toStation: to,
        depTime: '',
        boardingDayNumber: 1
      };
      timeInp.value = '';
      timeInp.placeholder = 'Auto-fills from Train No.';
      daySel.value = '1';
      setBoardingDayLock(true);
      renderDualDateCard();
      return;
    }

    const cached = lookupTrainMeta(tr, from, to);
    if (cached) {
      scheduleLookupSeq++;
      applyRouteValidationResult(tr, from, to, cached);
      return;
    }

    setRouteValidation({ error: '' });
    selectedTrainMeta = {
      trainNumber: tr,
      trainName: '',
      fromStation: from,
      toStation: to,
      depTime: '',
      boardingDayNumber: 1
    };
    timeInp.value = '';
    daySel.value = '1';
    setBoardingDayLock(true);
    renderDualDateCard();
    syncBookingModeForArp({ force: false, silentToast: false });

    const isExtLinked = Boolean(
      document.documentElement &&
        document.documentElement.dataset &&
        document.documentElement.dataset.vandeSisterExt
    );
    if (!allowRemoteFetch || isExtLinked) {
      if (isExtLinked) {
        timeInp.placeholder = 'Optional (HH:MM) — IRCTC Direct';
        setBoardingDayLock(false, 'IRCTC Direct');
      }
      return;
    }

    const seq = ++scheduleLookupSeq;
    scheduleLookupTimer = setTimeout(() => {
      fetchTrainDepTimeFromApi(tr, from, to, seq);
    }, 550);
  }

  function getSavedEmail() {
    return (localStorage.getItem(WATCHDOG_EMAIL_STORAGE) || '').trim();
  }

  function saveEmail(email) {
    const clean = String(email || '').trim();
    if (clean) localStorage.setItem(WATCHDOG_EMAIL_STORAGE, clean);
    const inp = document.getElementById('wdAlertEmailInput');
    if (inp && inp.value.trim() !== clean) inp.value = clean;
  }

  function getPasscode() {
    return (localStorage.getItem(FAMILY_PASSCODE_STORAGE) || '').trim();
  }

  function injectStyles() {
    if (document.getElementById('vandeWatchdogStyles')) return;
    const style = document.createElement('style');
    style.id = 'vandeWatchdogStyles';
    style.textContent = `
      .wd-row-full {
        margin-bottom: 11px;
      }
      .wd-row-2col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-bottom: 11px;
        align-items: end;
      }
      .wd-row-action {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 10px;
        margin-bottom: 11px;
        align-items: end;
      }
      @media (max-width: 520px) {
        .wd-row-2col,
        .wd-row-action {
          grid-template-columns: 1fr;
        }
      }
      #wdBoardingTimeInput {
        font-family: var(--font-mono);
        font-weight: 700;
        letter-spacing: 0.05em;
      }
      #wdBoardingTimeInput[readonly],
      #wdBoardingDaySelect:disabled {
        background: rgba(15, 23, 42, 0.56);
        color: #93c5fd;
        border-color: rgba(96, 165, 250, 0.28);
        cursor: not-allowed;
        user-select: none;
        opacity: 1;
      }
      #wdBoardingTimeInput[readonly]:focus,
      #wdBoardingDaySelect:disabled:focus {
        outline: none;
        box-shadow: none;
        border-color: rgba(96, 165, 250, 0.28);
      }
      .wd-route-err {
        margin-top: 10px;
        padding: 9px 11px;
        border-radius: 9px;
        background: rgba(153, 27, 27, 0.55);
        border: 1px solid rgba(248, 113, 113, 0.55);
        color: #fee2e2;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.45;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
      }
      .wd-swap-btn {
        background: rgba(249, 115, 22, 0.92);
        color: #ffffff;
        border: 1px solid rgba(253, 186, 116, 0.65);
        font-weight: 800;
        cursor: pointer;
      }
      .wd-swap-btn:hover {
        background: #ea580c;
      }
      .wd-dual-box {
        border-radius: 11px;
        padding: 11px 12px;
        margin: 10px 0 12px;
        font-size: 12px;
        line-height: 1.5;
        border: 1px solid rgba(96, 165, 250, 0.34);
        background: rgba(15, 35, 72, 0.56);
        color: #dbeafe;
      }
      .wd-dual-box.shifted {
        border-color: rgba(251, 191, 36, 0.65);
        background: linear-gradient(135deg, rgba(120, 53, 15, 0.72) 0%, rgba(78, 34, 10, 0.78) 100%);
        color: #fef3c7;
        box-shadow: 0 6px 18px rgba(180, 83, 9, 0.25);
      }
      .wd-dual-title {
        font-weight: 800;
        font-size: 12.5px;
        margin-bottom: 4px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px;
      }
      .wd-dual-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 8px;
        margin-top: 8px;
        font-family: var(--font-mono);
        font-size: 11px;
      }
      .wd-dual-pill {
        background: rgba(4, 10, 24, 0.48);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 8px;
        padding: 7px 9px;
        line-height: 1.45;
      }
      .wd-dual-pill strong {
        display: block;
        color: #93c5fd;
        font-size: 10.5px;
        margin-bottom: 2px;
      }
      .wd-dual-box.shifted .wd-dual-pill strong {
        color: #fde68a;
      }
      .wd-arp-auto-note {
        margin-top: 8px;
        padding: 6px 9px;
        border-radius: 7px;
        background: rgba(16, 185, 129, 0.18);
        border: 1px solid rgba(52, 211, 153, 0.42);
        color: #a7f3d0;
        font-size: 11px;
        font-weight: 600;
      }
      .wd-open-note {
        margin-top: 6px;
        font-size: 11.5px;
        color: #cbd5e1;
      }
      .wd-alerts-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 12px;
        margin-bottom: 8px;
      }
      .wd-alerts-list {
        display: flex;
        flex-direction: column;
        gap: 7px;
        max-height: 210px;
        overflow-y: auto;
      }
      .wd-trip-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        padding: 9px 11px;
        border-radius: 10px;
        background: rgba(4, 11, 24, 0.72);
        border: 1px solid rgba(147, 197, 253, 0.24);
        font-size: 11.5px;
      }
      .wd-trip-title {
        font-weight: 800;
        color: #ffffff;
        font-size: 12.5px;
      }
      .wd-trip-sub {
        color: #cbd5e1;
        margin-top: 3px;
        font-size: 11px;
        line-height: 1.45;
      }
      .wd-badge-shift {
        display: inline-block;
        font-family: var(--font-mono);
        font-size: 9.5px;
        font-weight: 800;
        padding: 2px 6px;
        border-radius: 999px;
        background: rgba(245, 158, 11, 0.25);
        color: #fde68a;
        border: 1px solid rgba(251, 191, 36, 0.55);
      }
      .wd-badge-ok {
        display: inline-block;
        font-family: var(--font-mono);
        font-size: 9.5px;
        font-weight: 800;
        padding: 2px 6px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.22);
        color: #6ee7b7;
        border: 1px solid rgba(52, 211, 153, 0.45);
      }
      .conn-card {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 13px;
        border-radius: 12px;
        border: 1px solid rgba(253, 186, 116, 0.36);
        background: linear-gradient(135deg, rgba(16, 30, 62, 0.94) 0%, rgba(10, 20, 42, 0.96) 100%);
      }
      .conn-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 11.5px;
        font-weight: 800;
        color: #fdba74;
      }
      .conn-layover {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        background: rgba(16, 185, 129, 0.2);
        color: #6ee7b7;
        border: 1px solid rgba(52, 211, 153, 0.42);
        align-self: flex-start;
      }
      .conn-layover.tight {
        background: rgba(245, 158, 11, 0.22);
        color: #fde68a;
        border-color: rgba(251, 191, 36, 0.48);
      }
      .conn-leg {
        padding: 8px 10px;
        border-radius: 9px;
        background: rgba(4, 11, 24, 0.55);
        border: 1px solid rgba(148, 163, 184, 0.2);
        font-size: 12px;
      }
      .conn-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .wd-class-prompt {
        margin-top: 9px;
        padding: 9px 10px;
        border-radius: 9px;
        background: rgba(124, 45, 18, 0.48);
        border: 1px solid rgba(251, 146, 60, 0.72);
        color: #ffedd5;
      }
      .wd-class-prompt-title {
        font-size: 11.4px;
        font-weight: 800;
        margin-bottom: 6px;
      }
      .wd-class-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .wd-class-chip {
        height: 25px;
        padding: 0 9px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 800;
        background: rgba(15, 23, 42, 0.88);
        color: #e2e8f0;
        border: 1px solid rgba(147, 197, 253, 0.45);
        cursor: pointer;
      }
      .wd-class-chip:hover {
        background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
        color: #ffffff;
        border-color: #fdba74;
      }
    `;
    document.head.appendChild(style);
  }

  function mountPanel() {
    const bookingCardContent = document.querySelector('.card-booking .card-content');
    const actionBar = bookingCardContent && bookingCardContent.querySelector('.action-bar');
    if (!bookingCardContent || !actionBar || document.getElementById('wdPanelBox')) return;

    const box = document.createElement('div');
    box.id = 'wdPanelBox';
    box.className = 'form-section-box';
    box.style.marginTop = '13px';
    box.style.marginBottom = '0';
    box.innerHTML = `
      <div class="section-divider">Dual-Date Engine &amp; Cloud Watchdog</div>

      <div class="wd-row-full">
        <div class="field">
          <label for="wdBoardingDaySelect">Train Boarding Day (at From Station · Auto)</label>
          <select
            id="wdBoardingDaySelect"
            disabled
            tabindex="-1"
            title="Auto-updated from Train No. & From Station (locked)"
          >
            <option value="1">Day 1 — Train starts same day</option>
            <option value="2">Day 2 — Train started 1 day earlier</option>
            <option value="3">Day 3 — Train started 2 days earlier</option>
            <option value="4">Day 4 — Train started 3 days earlier</option>
          </select>
        </div>
      </div>

      <div class="wd-row-2col">
        <div class="field">
          <label for="wdBoardingTimeInput">Dep. Time (24-hr IST · Auto)</label>
          <input
            id="wdBoardingTimeInput"
            type="text"
            readonly
            tabindex="-1"
            placeholder="Auto-fills from Train No."
            title="Auto-updated from Train No. & From Station (read-only)"
            autocomplete="off"
          />
        </div>
        <div class="field">
          <label for="wdLeadMinsSelect">Leave Home</label>
          <select id="wdLeadMinsSelect">
            <option value="30">30 min before</option>
            <option value="45" selected>45 min before</option>
            <option value="60">60 min before</option>
            <option value="90">90 min before</option>
          </select>
        </div>
      </div>

      <div id="wdDualDateBox" class="wd-dual-box">Select a journey date to calculate exact booking windows.</div>

      <div class="wd-row-full">
        <div class="field">
          <label for="wdAlertEmailInput">Alert Email (Remembered on this device)</label>
          <input id="wdAlertEmailInput" type="text" placeholder="you@gmail.com (comma-separated for family)" />
        </div>
      </div>

      <div class="wd-row-action">
        <div class="field">
          <label for="wdAlertTypeSelect">Watchdog Alert Type</label>
          <select id="wdAlertTypeSelect">
            <option value="AUTO">Auto (Outside-ARP → ARP · Upcoming → Tatkal + Delay)</option>
            <option value="ARP">60-Day ARP (07:00 &amp; 07:30 IST) + Delay</option>
            <option value="TATKAL">Tatkal (09:00/09:30 AC · 10:00/10:30 SL) + Delay</option>
            <option value="BOOKED">Booked (Travel-Day Delay Only)</option>
          </select>
        </div>
        <button id="wdArmCloudBtn" class="btn-saffron" type="button" style="padding: 0 18px;">🔔 Arm Alert</button>
      </div>

      <div class="wd-alerts-head">
        <span id="wdActiveCountLabel" style="font-size:11px; font-weight:800; color:#93c5fd; text-transform:uppercase; letter-spacing:0.06em;">Active Cloud Alerts (0)</span>
        <button id="wdRefreshBtn" class="btn-sm btn-light" type="button">↻ Sync</button>
      </div>
      <div id="wdActiveList" class="wd-alerts-list">
        <div class="hint">No active cloud alerts loaded yet.</div>
      </div>
    `;

    bookingCardContent.insertBefore(box, actionBar);

    const emailInp = document.getElementById('wdAlertEmailInput');
    emailInp.value = getSavedEmail();
    emailInp.addEventListener('change', () => saveEmail(emailInp.value));

    ['trainInput', 'fromInput', 'toInput'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', () => syncMetaFromFormTrain(true));
        el.addEventListener('input', () => syncMetaFromFormTrain(false));
      }
    });

    const savedTripsEl = document.getElementById('savedTripsSelect');
    if (savedTripsEl) {
      savedTripsEl.addEventListener('change', () => {
        setTimeout(() => {
          lastAutoModeKey = '';
          syncMetaFromFormTrain(true);
          syncBookingModeForArp({ force: true, silentToast: false });
        }, 50);
      });
    }

    ['dateInput', 'wdBoardingDaySelect'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => syncBookingModeForArp({ force: false, silentToast: false }));
        el.addEventListener('change', () => syncBookingModeForArp({ force: false, silentToast: false }));
      }
    });

    const saveKeyBtnEl = document.getElementById('saveKeyBtn');
    if (saveKeyBtnEl) {
      saveKeyBtnEl.addEventListener('click', () => {
        setTimeout(() => syncMetaFromFormTrain(true), 100);
      });
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;
      if (event.data.type === 'STATE_SYNC') {
        setTimeout(() => syncMetaFromFormTrain(false), 150);
      }
    });

    [
      'dateInput',
      'classSelect',
      'quotaSelect',
      'modeSelect',
      'fromInput',
      'toInput',
      'trainInput',
      'wdBoardingDaySelect',
      'wdAlertTypeSelect'
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', renderDualDateCard);
        el.addEventListener('change', renderDualDateCard);
      }
    });

    document.getElementById('wdArmCloudBtn').addEventListener('click', armCurrentFormTrip);
    document.getElementById('wdRefreshBtn').addEventListener('click', () => refreshCloudTrips(true));

    syncMetaFromFormTrain(true);
    renderDualDateCard();
    refreshCloudTrips(false);
    setTimeout(() => syncMetaFromFormTrain(true), 700);
  }

  function renderDualDateCard() {
    const box = document.getElementById('wdDualDateBox');
    if (!box) return;

    const dateEl = document.getElementById('dateInput');
    const classEl = document.getElementById('classSelect');
    const quotaEl = document.getElementById('quotaSelect');
    const modeEl = document.getElementById('modeSelect');
    const alertTypeEl = document.getElementById('wdAlertTypeSelect');
    const fromEl = document.getElementById('fromInput');
    const dayEl = document.getElementById('wdBoardingDaySelect');

    const boardingIso = (dateEl && dateEl.value) || '';
    const travelClass = (classEl && classEl.value) || '3A';
    const formQuota = ((quotaEl && quotaEl.value) || 'GENERAL').toUpperCase();
    const formMode = ((modeEl && modeEl.value) || 'NORMAL').toUpperCase();
    const alertType = ((alertTypeEl && alertTypeEl.value) || 'AUTO').toUpperCase();
    const fromCode = ((fromEl && fromEl.value) || 'your station').trim().toUpperCase() || 'your station';
    const dayNum = Number((dayEl && dayEl.value) || 1);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(boardingIso)) {
      box.className = 'wd-dual-box';
      box.textContent = 'Select a journey date to calculate exact IRCTC booking windows.';
      return;
    }

    const d = computeDualDate(boardingIso, dayNum, travelClass);
    box.className = d.isShifted ? 'wd-dual-box shifted' : 'wd-dual-box';

    const trainNoNow = (document.getElementById('trainInput')?.value || '').trim();
    const needsClsPrompt = Boolean(
      trainNoNow &&
        window.VandeClassState &&
        typeof window.VandeClassState.needsClassConfirmation === 'function' &&
        window.VandeClassState.needsClassConfirmation()
    );

    const showArpPill = alertType !== 'BOOKED' && (d.isOutsideArp || formMode === 'ARP' || alertType === 'ARP');
    const showTatkalPill =
      alertType !== 'BOOKED' &&
      (d.isTatkalUpcoming || d.isTatkalWindow || formQuota.includes('TATKAL') || alertType === 'TATKAL');

    const headerHtml = d.isShifted
      ? `<div class="wd-dual-title">
           <span>⚠️ Date-Shift Detected (Day-${d.boardingDayNumber} Boarding)</span>
           <span class="wd-badge-shift">Origin: ${formatPrettyISO(d.originDate)}</span>
         </div>
         <div>You board at <strong>${fromCode}</strong> on <strong>${formatPrettyISO(d.boardingDate)}</strong>, so this train starts from its origin on <strong>${formatPrettyISO(d.originDate)}</strong>. IRCTC opens booking based on the origin date:</div>`
      : `<div class="wd-dual-title">
           <span>✓ Same-Day Origin Train (Day-1 Boarding)</span>
           <span style="font-family:var(--font-mono); font-size:11px; color:#93c5fd;">Origin: ${formatPrettyISO(d.originDate)}</span>
         </div>`;

    const pills = [];
    if (showArpPill) {
      pills.push(
        `<div class="wd-dual-pill"><strong>60-Day ARP (Alerts 07:00 &amp; 07:30 IST)</strong>${formatPrettyISO(d.arpDate)} · 08:00 IST</div>`
      );
    }
    if (showTatkalPill) {
      const tatkalSlots = getTatkalAlertSlotLabel(d.tatkalTime);
      const clsTag = needsClsPrompt ? `${travelClass}?` : travelClass;
      pills.push(
        `<div class="wd-dual-pill"><strong>Tatkal ${clsTag} (Alerts ${tatkalSlots})</strong>${formatPrettyISO(d.tatkalDate)} · ${d.tatkalTime} IST</div>`
      );
    }

    const pillsHtml =
      pills.length > 0
        ? `<div class="wd-dual-grid">${pills.join('')}</div>`
        : `<div class="wd-open-note">Tatkal window has already passed for this departure — Watchdog will monitor live travel-day delays from <strong>${formatPrettyISO(d.originDate)}</strong>.</div>`;

    let autoSummaryHtml = '';
    if (alertType === 'AUTO') {
      if (d.isOutsideArp) {
        autoSummaryHtml = `<div class="wd-arp-auto-note">🔔 Outside 60-Day ARP — Auto Watchdog arms <strong>ARP Alerts</strong> (07:00 &amp; 07:30 IST on ${formatPrettyISO(d.arpDate)}) + confirmation email &amp; delay watch.</div>`;
      } else if (d.isTatkalUpcoming || formQuota.includes('TATKAL')) {
        autoSummaryHtml = `<div class="wd-arp-auto-note">🔔 Upcoming Trip — Auto Watchdog arms <strong>Tatkal ${travelClass} Alerts</strong> (${getTatkalAlertSlotLabel(d.tatkalTime)} on ${formatPrettyISO(d.tatkalDate)}) + confirmation email &amp; delay watch.</div>`;
      }
    }

    box.innerHTML = `${headerHtml}${pillsHtml}${autoSummaryHtml}`;

    if (needsClsPrompt && window.VandeClassState) {
      const promptWrap = document.createElement('div');
      promptWrap.className = 'wd-class-prompt';
      const titleEl = document.createElement('div');
      titleEl.className = 'wd-class-prompt-title';
      titleEl.textContent = pendingPanelArmAfterClass
        ? `🔔 Pick your class for #${trainNoNow} to finish arming Watchdog (10 AM AC vs 11 AM SL):`
        : `🎯 Confirm Travel Class for #${trainNoNow} (sets 10:00 AM AC vs 11:00 AM SL Tatkal alert):`;
      promptWrap.appendChild(titleEl);

      const chipsRow = document.createElement('div');
      chipsRow.className = 'wd-class-chips';
      const { classes } = window.VandeClassState.getSelectableClassesForTrain(trainNoNow, formQuota);
      const labelsMap = window.VandeClassState.CLASS_DISPLAY_LABELS || {};
      for (const cls of classes) {
        const chipBtn = document.createElement('button');
        chipBtn.type = 'button';
        chipBtn.className = 'wd-class-chip';
        chipBtn.textContent = labelsMap[cls] || cls;
        chipBtn.addEventListener('click', () => {
          const shouldAutoArm = pendingPanelArmAfterClass;
          pendingPanelArmAfterClass = false;
          window.VandeClassState.setExplicitClass(cls, {
            silentToast: shouldAutoArm,
            trainLabel: `#${trainNoNow}`
          });
          renderDualDateCard();
          if (shouldAutoArm) {
            armCurrentFormTrip();
          }
        });
        chipsRow.appendChild(chipBtn);
      }
      promptWrap.appendChild(chipsRow);
      box.appendChild(promptWrap);
    }
  }

  let pendingPanelArmAfterClass = false;

  function resolveAlertEmailOrPrompt() {
    const inp = document.getElementById('wdAlertEmailInput');
    let email = ((inp && inp.value) || getSavedEmail()).trim();
    if (!email) {
      email = (window.prompt('Enter your email address for Vande Sisters cloud alerts (remembered on this device):') || '').trim();
    }
    if (!email || !/@/.test(email)) {
      if (typeof showToast === 'function') showToast('Enter a valid alert email first.', true);
      if (inp) inp.focus();
      return '';
    }
    saveEmail(email);
    return email;
  }

  async function postWatchdogTrip(payload) {
    if (IS_LOCAL_DEV) {
      throw new Error('Cloud Watchdog saves via your live Vercel website (not localhost).');
    }
    const passcode = getPasscode();
    if (!passcode) {
      throw new Error('Unlock the family portal first.');
    }

    const resp = await fetch('/api/watchdog', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-family-passcode': passcode
      },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error((data && data.error && data.error.message) || `Watchdog HTTP ${resp.status}`);
    }

    const createdTrip = data.trip;
    if (createdTrip && createdTrip.id && Array.isArray(activeCloudTrips)) {
      const staleDups = activeCloudTrips.filter(
        (t) =>
          t &&
          t.id !== createdTrip.id &&
          String(t.trainNo || '').trim() === String(createdTrip.trainNo || '').trim() &&
          String(t.boardingDate || '').slice(0, 10) === String(createdTrip.boardingDate || '').slice(0, 10) &&
          String(t.alertEmail || '').trim().toLowerCase() === String(createdTrip.alertEmail || '').trim().toLowerCase()
      );
      for (const dup of staleDups) {
        try {
          await fetch(`/api/watchdog?id=${encodeURIComponent(dup.id)}`, {
            method: 'DELETE',
            headers: { 'x-family-passcode': passcode }
          });
        } catch (_) {}
      }
    }
    return createdTrip;
  }

  function resolveAutoQuota(boardingDate, boardingDayNumber, travelClass, defaultWhenInsideArp) {
    const formQuota = (document.getElementById('quotaSelect')?.value || 'GENERAL').toUpperCase();
    const formMode = (document.getElementById('modeSelect')?.value || 'NORMAL').toUpperCase();
    const dual = computeDualDate(boardingDate, boardingDayNumber, travelClass);

    if (formMode === 'ARP' || dual.isOutsideArp) return 'ARP';
    if (formQuota.includes('TATKAL') || dual.isTatkalUpcoming) return 'TATKAL';
    return defaultWhenInsideArp;
  }

  async function armCurrentFormTrip() {
    const routeErr = getRouteValidationError();
    if (routeErr) {
      if (typeof showToast === 'function') showToast(routeErr, true);
      return;
    }

    const trainNo = (document.getElementById('trainInput')?.value || '').trim();
    const from = (document.getElementById('fromInput')?.value || '').trim().toUpperCase();
    const to = (document.getElementById('toInput')?.value || '').trim().toUpperCase();
    const boardingDate = (document.getElementById('dateInput')?.value || '').trim();

    if (!trainNo || !from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(boardingDate)) {
      if (typeof showToast === 'function') showToast('Fill From, To, Journey Date, and Train No. before arming Cloud Watchdog.', true);
      return;
    }

    if (
      window.VandeClassState &&
      typeof window.VandeClassState.needsClassConfirmation === 'function' &&
      window.VandeClassState.needsClassConfirmation()
    ) {
      pendingPanelArmAfterClass = true;
      renderDualDateCard();
      const dualBox = document.getElementById('wdDualDateBox');
      if (dualBox) dualBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (typeof showToast === 'function') {
        showToast(
          `Pick your Travel Class (AC 10 AM vs SL 11 AM) above Arm Alert to schedule Train #${trainNo}!`,
          true
        );
      }
      return;
    }

    const email = resolveAlertEmailOrPrompt();
    if (!email) return;

    const travelClass = (document.getElementById('classSelect')?.value || '3A').toUpperCase();
    const boardingDayNumber = Number(document.getElementById('wdBoardingDaySelect')?.value || 1);
    const alertType = (document.getElementById('wdAlertTypeSelect')?.value || 'AUTO').toUpperCase();
    const rawTime = (document.getElementById('wdBoardingTimeInput')?.value || '').trim();
    const boardingTime = normalize24HourTime(rawTime);

    const quota =
      alertType === 'AUTO'
        ? resolveAutoQuota(boardingDate, boardingDayNumber, travelClass, 'BOOKED')
        : alertType;

    const btn = document.getElementById('wdArmCloudBtn');
    btn.disabled = true;
    btn.textContent = 'Saving...';

    try {
      const trip = await postWatchdogTrip({
        trainNo,
        trainName: selectedTrainMeta.trainNumber === trainNo ? selectedTrainMeta.trainName : '',
        from,
        to,
        travelClass,
        quota,
        alertEmail: email,
        boardingDate,
        boardingTime: boardingTime || '00:00',
        boardingDayNumber,
        leaveLeadMins: Number(document.getElementById('wdLeadMinsSelect')?.value || 45)
      });

      if (boardingTime) {
        writeTrainMetaCache(trainNo, from, to, {
          trainName: trip.trainName || '',
          depTime: boardingTime,
          boardingDayNumber
        });
      }

      if (typeof showToast === 'function') {
        const extra =
          trip.quota === 'ARP'
            ? ` (ARP alerts on ${trip.arpDate} at 07:00 & 07:30 IST)`
            : trip.quota === 'TATKAL'
            ? ` (Tatkal ${trip.travelClass} alerts on ${trip.tatkalDate} at ${getTatkalAlertSlotLabel(trip.tatkalTime)})`
            : ' (Travel-day delay watch)';
        showToast(`Armed ${trip.trainNo} [${trip.quota}]${extra} → confirmation email queued for ${trip.alertEmail}`);
      }
      await refreshCloudTrips(false);
    } catch (err) {
      if (typeof showToast === 'function') showToast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = '🔔 Arm Alert';
    }
  }

  async function armSingleTrip(opts) {
    const email = resolveAlertEmailOrPrompt();
    if (!email) return false;

    const travelClass = (opts.travelClass || document.getElementById('classSelect')?.value || '3A').toUpperCase();
    const boardingDayNumber = Number(opts.boardingDayNumber) || 1;
    const normDep = normalize24HourTime(opts.depTime);
    const panelAlertType = (document.getElementById('wdAlertTypeSelect')?.value || 'AUTO').toUpperCase();
    const inferredQuota =
      opts.quota ||
      (panelAlertType !== 'AUTO'
        ? panelAlertType
        : resolveAutoQuota(opts.boardingDate, boardingDayNumber, travelClass, 'BOOKED'));

    setSelectedTrainMeta({
      trainNumber: opts.trainNumber,
      trainName: opts.trainName || '',
      fromStation: opts.fromStation || '',
      toStation: opts.toStation || '',
      depTime: normDep,
      boardingDayNumber
    });

    const trip = await postWatchdogTrip({
      trainNo: opts.trainNumber,
      trainName: opts.trainName || '',
      from: opts.fromStation,
      to: opts.toStation,
      travelClass,
      quota: inferredQuota,
      alertEmail: email,
      boardingDate: opts.boardingDate,
      boardingTime: normDep || '00:00',
      boardingDayNumber,
      leaveLeadMins: Number(document.getElementById('wdLeadMinsSelect')?.value || 45)
    });

    await refreshCloudTrips(false);
    return trip;
  }

  async function armConnectingJourney(conn, travelClass) {
    const email = resolveAlertEmailOrPrompt();
    if (!email) return false;

    await armSingleTrip({
      trainNumber: conn.leg1.trainNumber,
      trainName: `${conn.leg1.trainName} (Leg 1)`,
      fromStation: conn.leg1.fromStation,
      toStation: conn.leg1.toStation,
      boardingDate: conn.leg1.boardingDate,
      depTime: conn.leg1.depTime,
      boardingDayNumber: conn.leg1.boardingDayNumber,
      travelClass
    });

    await armSingleTrip({
      trainNumber: conn.leg2.trainNumber,
      trainName: `${conn.leg2.trainName} (Leg 2)`,
      fromStation: conn.leg2.fromStation,
      toStation: conn.leg2.toStation,
      boardingDate: conn.leg2.boardingDate,
      depTime: conn.leg2.depTime,
      boardingDayNumber: conn.leg2.boardingDayNumber,
      travelClass
    });

    return true;
  }

  async function deleteCloudTrip(id) {
    const passcode = getPasscode();
    const resp = await fetch(`/api/watchdog?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-family-passcode': passcode }
    });
    if (!resp.ok) throw new Error('Could not remove cloud alert.');
    await refreshCloudTrips(false);
  }

  function renderCloudTripsList() {
    const list = document.getElementById('wdActiveList');
    const lbl = document.getElementById('wdActiveCountLabel');
    if (!list || !lbl) return;

    lbl.textContent = `Active Cloud Alerts (${activeCloudTrips.length})`;
    list.replaceChildren();

    if (IS_LOCAL_DEV) {
      const div = document.createElement('div');
      div.className = 'hint';
      div.textContent = 'Dual-Date calculator works locally. Open your live Vercel URL to sync/arm Cloud Watchdog alerts.';
      list.appendChild(div);
      return;
    }

    if (activeCloudTrips.length === 0) {
      const div = document.createElement('div');
      div.className = 'hint';
      div.textContent = 'No active cloud alerts armed yet. Select a train and click 🔔 Arm Alert.';
      list.appendChild(div);
      return;
    }

    for (const t of activeCloudTrips) {
      const row = document.createElement('div');
      row.className = 'wd-trip-item';

      const info = document.createElement('div');
      const shiftTag =
        Number(t.boardingDayNumber) > 1
          ? ` <span class="wd-badge-shift">Day-${t.boardingDayNumber} → Orig ${t.originDate}</span>`
          : '';
      const confBadge = t.confirmationSent
        ? ` <span class="wd-badge-ok">✓ Email Confirmed</span>`
        : '';

      const windowNote =
        t.quota === 'ARP'
          ? `ARP Emails: ${formatPrettyISO(t.arpDate)} at 07:00 & 07:30 IST (Opens 08:00)`
          : t.quota === 'TATKAL'
          ? `Tatkal Emails: ${formatPrettyISO(t.tatkalDate)} at ${getTatkalAlertSlotLabel(t.tatkalTime)} (Opens ${t.tatkalTime} IST)`
          : `Delay Watch: ${formatPrettyISO(t.originDate)} onwards`;

      info.innerHTML = `
        <div class="wd-trip-title">${t.trainNo} · ${t.from} → ${t.to} (${t.travelClass} · ${t.quota})${shiftTag}${confBadge}</div>
        <div class="wd-trip-sub">Board ${formatPrettyISO(t.boardingDate)} ${t.boardingTime || ''} IST · ${windowNote} · ✉ ${t.alertEmail || 'default'}</div>
      `;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-sm btn-danger-light';
      delBtn.textContent = 'Disarm';
      delBtn.addEventListener('click', async () => {
        delBtn.disabled = true;
        try {
          await deleteCloudTrip(t.id);
          if (typeof showToast === 'function') showToast(`Disarmed alert for Train ${t.trainNo}.`);
        } catch (err) {
          if (typeof showToast === 'function') showToast(err.message, true);
          delBtn.disabled = false;
        }
      });

      row.append(info, delBtn);
      list.appendChild(row);
    }
  }

  async function refreshCloudTrips(showErrorToast = false) {
    if (IS_LOCAL_DEV) {
      renderCloudTripsList();
      return;
    }
    const passcode = getPasscode();
    if (!passcode) return;

    try {
      const resp = await fetch('/api/watchdog', {
        method: 'GET',
        headers: { 'x-family-passcode': passcode }
      });
      if (!resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      activeCloudTrips = Array.isArray(data.trips) ? data.trips : [];
      renderCloudTripsList();
      syncMetaFromFormTrain(true);
    } catch (err) {
      if (showErrorToast && typeof showToast === 'function') showToast(err.message, true);
    }
  }

  function setSelectedTrainMeta(meta) {
    if (scheduleLookupTimer) {
      clearTimeout(scheduleLookupTimer);
      scheduleLookupTimer = null;
    }
    scheduleLookupSeq++;

    const normDep = normalize24HourTime(meta?.depTime);
    const fromCode = String(
      meta?.fromStation || document.getElementById('fromInput')?.value || ''
    )
      .trim()
      .toUpperCase();
    const toCode = String(
      meta?.toStation !== undefined
        ? meta.toStation
        : document.getElementById('toInput')?.value || ''
    )
      .trim()
      .toUpperCase();

    selectedTrainMeta = {
      trainNumber: String(meta?.trainNumber || '').trim(),
      trainName: String(meta?.trainName || ''),
      fromStation: fromCode,
      toStation: toCode,
      depTime: normDep,
      boardingDayNumber: Math.max(1, Number(meta?.boardingDayNumber) || 1)
    };

    if (selectedTrainMeta.trainNumber && normDep) {
      writeTrainMetaCache(selectedTrainMeta.trainNumber, fromCode, toCode, selectedTrainMeta);
    }

    setRouteValidation({ error: '' });

    const daySel = document.getElementById('wdBoardingDaySelect');
    const timeInp = document.getElementById('wdBoardingTimeInput');
    if (daySel) {
      daySel.value = String(Math.min(4, selectedTrainMeta.boardingDayNumber));
      setBoardingDayLock(true);
    }
    if (timeInp) {
      timeInp.value = normDep;
      timeInp.placeholder = 'Auto-fills from Train No.';
    }

    let autoModeResult = null;
    if (selectedTrainMeta.trainNumber) {
      autoModeResult = syncBookingModeForArp({
        force: Boolean(meta && meta.forceAutoMode),
        silentToast: Boolean(meta && meta.silentAutoModeToast)
      });
    } else {
      lastAutoModeKey = '';
    }
    renderDualDateCard();

    if (!normDep && /^\d{5}$/.test(selectedTrainMeta.trainNumber)) {
      syncMetaFromFormTrain(true);
    }
    return autoModeResult;
  }

  window.VandeWatchdogUI = {
    computeDualDate,
    renderDualDateCard,
    setSelectedTrainMeta,
    syncBookingModeForArp,
    syncMetaFromFormTrain,
    getRouteValidationError,
    armSingleTrip,
    armConnectingJourney,
    refreshCloudTrips
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      injectStyles();
      mountPanel();
    });
  } else {
    injectStyles();
    mountPanel();
  }

  setTimeout(() => {
    const unlockBtn = document.getElementById('vandeGateUnlockBtn');
    if (unlockBtn) {
      unlockBtn.addEventListener('click', () => {
        setTimeout(() => {
          refreshCloudTrips(false);
          syncMetaFromFormTrain(true);
        }, 1200);
      });
    }
  }, 600);
})();
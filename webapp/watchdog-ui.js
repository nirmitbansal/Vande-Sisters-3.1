(function initVandeWatchdogUI() {
  const WATCHDOG_EMAIL_STORAGE = 'vande_watchdog_email_v31';
  const TRAIN_META_CACHE_STORAGE = 'vande_watchdog_train_meta_v31';
  const FAMILY_PASSCODE_STORAGE = 'vande_family_passcode_v31';
  const AC_CLASSES = new Set(['1A', '2A', '3A', '3E', 'CC', 'EC', 'EV']);
  const IS_LOCAL_DEV =
    window.location.protocol === 'file:' ||
    ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

  let selectedTrainMeta = {
    trainNumber: '',
    trainName: '',
    fromStation: '',
    depTime: '',
    boardingDayNumber: 1
  };
  let activeCloudTrips = [];
  const trainRouteCache = new Map();
  let scheduleLookupTimer = null;
  let scheduleLookupSeq = 0;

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
    const stops = candidates.find((arr) => Array.isArray(arr) && arr.length > 0) || [];
    return { trainName, stops };
  }

  function resolveStopFromRoute(routeData, fromStation) {
    if (!routeData || !Array.isArray(routeData.stops) || routeData.stops.length === 0) return null;
    const target = String(fromStation || '').trim().toUpperCase();
    let stop = null;

    if (target) {
      stop = routeData.stops.find((s) => {
        const code = String(
          s?.stationCode || s?.station_code || s?.code || s?.station?.code || ''
        )
          .trim()
          .toUpperCase();
        return code === target;
      });
      if (!stop) return { notHalting: true };
    } else {
      stop = routeData.stops[0];
    }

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

    const stopCode = String(
      stop?.stationCode || stop?.station_code || stop?.code || stop?.station?.code || target
    )
      .trim()
      .toUpperCase();

    return {
      notHalting: false,
      trainName: routeData.trainName || '',
      fromStation: stopCode,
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
    const todayIst = getTodayIstIso();
    const tomorrowIst = addDaysISO(todayIst, 1);

    return {
      boardingDate: boardingIso,
      boardingDayNumber: dayNum,
      isShifted: dayNum > 1,
      originDate,
      arpDate,
      isOutsideArp: isOutsideArpWindow(arpDate),
      tatkalDate: addDaysISO(originDate, -1),
      tatkalTime: isAC ? '10:00' : '11:00',
      isTatkalWindow: originDate === tomorrowIst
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

  function writeTrainMetaCache(trainNumber, fromStation, meta) {
    const tr = String(trainNumber || '').trim();
    if (!tr) return;
    try {
      const map = readTrainMetaCache();
      const entry = {
        trainNumber: tr,
        trainName: String(meta.trainName || ''),
        fromStation: String(fromStation || '').trim().toUpperCase(),
        depTime: normalize24HourTime(meta.depTime),
        boardingDayNumber: Math.max(1, Number(meta.boardingDayNumber) || 1),
        savedAt: Date.now()
      };
      if (entry.fromStation) {
        map[`${tr}|${entry.fromStation}`] = entry;
      } else {
        map[tr] = entry;
      }
      const keys = Object.keys(map);
      if (keys.length > 60) {
        keys.sort((a, b) => (map[a].savedAt || 0) - (map[b].savedAt || 0));
        for (const k of keys.slice(0, keys.length - 60)) delete map[k];
      }
      localStorage.setItem(TRAIN_META_CACHE_STORAGE, JSON.stringify(map));
    } catch (_) {}
  }

  function lookupTrainMeta(trainNumber, fromStation) {
    const tr = String(trainNumber || '').trim();
    const from = String(fromStation || '').trim().toUpperCase();
    if (!tr) return null;

    if (trainRouteCache.has(tr)) {
      const resolved = resolveStopFromRoute(trainRouteCache.get(tr), from);
      if (resolved && !resolved.notHalting && resolved.depTime) {
        return {
          trainNumber: tr,
          trainName: resolved.trainName,
          fromStation: resolved.fromStation,
          depTime: resolved.depTime,
          boardingDayNumber: resolved.boardingDayNumber
        };
      }
      if (resolved && resolved.notHalting) {
        return { notHalting: true, trainNumber: tr, fromStation: from };
      }
    }

    const map = readTrainMetaCache();
    if (from) {
      if (map[`${tr}|${from}`] && map[`${tr}|${from}`].depTime) return map[`${tr}|${from}`];
      if (map[tr] && map[tr].fromStation === from && map[tr].depTime) return map[tr];
    } else if (map[tr] && map[tr].depTime) {
      return map[tr];
    }

    const cloudMatch = activeCloudTrips.find(
      (t) =>
        String(t.trainNo || '').trim() === tr &&
        (!from || String(t.from || '').trim().toUpperCase() === from)
    );
    if (cloudMatch && normalize24HourTime(cloudMatch.boardingTime)) {
      return {
        trainNumber: tr,
        trainName: cloudMatch.trainName || '',
        fromStation: cloudMatch.from || from,
        depTime: normalize24HourTime(cloudMatch.boardingTime),
        boardingDayNumber: Math.max(1, Number(cloudMatch.boardingDayNumber) || 1)
      };
    }
    return null;
  }

  async function fetchTrainDepTimeFromApi(trainNumber, fromStation, seq) {
    const timeInp = document.getElementById('wdBoardingTimeInput');
    const daySel = document.getElementById('wdBoardingDaySelect');
    if (!timeInp || !daySel) return;

    const passcode = getPasscode();
    if (IS_LOCAL_DEV || !passcode) {
      timeInp.placeholder = 'Auto-fills on live portal';
      return;
    }

    timeInp.value = '';
    timeInp.placeholder = 'Fetching time...';

    try {
      let routeData = trainRouteCache.get(trainNumber);
      if (!routeData) {
        const resp = await fetch(`/api/railradar?trainNo=${encodeURIComponent(trainNumber)}`, {
          method: 'GET',
          headers: { 'x-family-passcode': passcode }
        });
        if (seq !== scheduleLookupSeq) return;
        if (resp.ok) {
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
        const resolved = resolveStopFromRoute(routeData, fromStation);
        if (resolved && resolved.notHalting) {
          selectedTrainMeta = {
            trainNumber,
            trainName: routeData.trainName || '',
            fromStation,
            depTime: '',
            boardingDayNumber: 1
          };
          timeInp.value = '';
          timeInp.placeholder = `No halt at ${fromStation}`;
          daySel.value = '1';
          renderDualDateCard();
          return;
        }
        if (resolved && resolved.depTime) {
          setSelectedTrainMeta({
            trainNumber,
            trainName: resolved.trainName,
            fromStation: resolved.fromStation,
            depTime: resolved.depTime,
            boardingDayNumber: resolved.boardingDayNumber
          });
          timeInp.placeholder = 'Auto-fills from Train No.';
          return;
        }
      }

      // Fallback: if route endpoint lacked stops and both From & To are present, check trains-between
      const toStation = (document.getElementById('toInput')?.value || '').trim().toUpperCase();
      const dateIso = (document.getElementById('dateInput')?.value || '').trim();
      if (fromStation && toStation && fromStation !== toStation) {
        const qs = new URLSearchParams({ src: fromStation, dst: toStation });
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) qs.set('date', dateIso);
        const fbResp = await fetch(`/api/railradar?${qs.toString()}`, {
          method: 'GET',
          headers: { 'x-family-passcode': passcode }
        });
        if (seq !== scheduleLookupSeq) return;
        if (fbResp.ok) {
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
              setSelectedTrainMeta({
                trainNumber,
                trainName: tName,
                fromStation,
                depTime,
                boardingDayNumber: dayNum
              });
              timeInp.placeholder = 'Auto-fills from Train No.';
              return;
            }
          }
        }
      }

      if (seq !== scheduleLookupSeq) return;
      timeInp.value = '';
      timeInp.placeholder = 'Train schedule unavailable';
    } catch (_) {
      if (seq !== scheduleLookupSeq) return;
      timeInp.value = '';
      timeInp.placeholder = 'Schedule lookup failed';
    }
  }

  function syncMetaFromFormTrain(allowRemoteFetch = true) {
    const tr = (document.getElementById('trainInput')?.value || '').trim();
    const from = (document.getElementById('fromInput')?.value || '').trim().toUpperCase();
    const timeInp = document.getElementById('wdBoardingTimeInput');
    const daySel = document.getElementById('wdBoardingDaySelect');
    if (!timeInp || !daySel) return;

    if (scheduleLookupTimer) {
      clearTimeout(scheduleLookupTimer);
      scheduleLookupTimer = null;
    }

    if (!/^\d{5}$/.test(tr)) {
      scheduleLookupSeq++;
      selectedTrainMeta = {
        trainNumber: tr,
        trainName: '',
        fromStation: from,
        depTime: '',
        boardingDayNumber: 1
      };
      timeInp.value = '';
      timeInp.placeholder = 'Auto-fills from Train No.';
      daySel.value = '1';
      renderDualDateCard();
      return;
    }

    const cached = lookupTrainMeta(tr, from);
    if (cached && cached.notHalting) {
      scheduleLookupSeq++;
      selectedTrainMeta = {
        trainNumber: tr,
        trainName: '',
        fromStation: from,
        depTime: '',
        boardingDayNumber: 1
      };
      timeInp.value = '';
      timeInp.placeholder = `No halt at ${from}`;
      daySel.value = '1';
      renderDualDateCard();
      return;
    }

    if (cached && cached.depTime) {
      scheduleLookupSeq++;
      selectedTrainMeta = { ...cached };
      timeInp.value = cached.depTime;
      timeInp.placeholder = 'Auto-fills from Train No.';
      daySel.value = String(Math.min(4, cached.boardingDayNumber || 1));
      renderDualDateCard();
      return;
    }

    selectedTrainMeta = {
      trainNumber: tr,
      trainName: '',
      fromStation: from,
      depTime: '',
      boardingDayNumber: 1
    };
    timeInp.value = '';
    daySel.value = '1';
    renderDualDateCard();

    if (!allowRemoteFetch) return;

    const seq = ++scheduleLookupSeq;
    scheduleLookupTimer = setTimeout(() => {
      fetchTrainDepTimeFromApi(tr, from, seq);
    }, 450);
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
      #wdBoardingTimeInput[readonly] {
        background: rgba(15, 23, 42, 0.56);
        color: #93c5fd;
        border-color: rgba(96, 165, 250, 0.28);
        cursor: not-allowed;
        user-select: none;
      }
      #wdBoardingTimeInput[readonly]:focus {
        outline: none;
        box-shadow: none;
        border-color: rgba(96, 165, 250, 0.28);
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
          <label for="wdBoardingDaySelect">Train Boarding Day (at From Station)</label>
          <select id="wdBoardingDaySelect">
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
            <option value="AUTO">Auto (Outside-ARP → ARP, else Quota)</option>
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

    ['trainInput', 'fromInput'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', () => syncMetaFromFormTrain(true));
        el.addEventListener('input', () => syncMetaFromFormTrain(true));
      }
    });

    const savedTripsEl = document.getElementById('savedTripsSelect');
    if (savedTripsEl) {
      savedTripsEl.addEventListener('change', () => {
        setTimeout(() => syncMetaFromFormTrain(true), 50);
      });
    }

    window.addEventListener('message', (event) => {
      if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;
      if (event.data.type === 'STATE_SYNC') {
        setTimeout(() => syncMetaFromFormTrain(true), 150);
      }
    });

    [
      'dateInput',
      'classSelect',
      'quotaSelect',
      'modeSelect',
      'fromInput',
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

    const showArpPill = d.isOutsideArp || formMode === 'ARP' || alertType === 'ARP';
    const showTatkalPill =
      d.isTatkalWindow || formQuota.includes('TATKAL') || alertType === 'TATKAL';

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
      pills.push(
        `<div class="wd-dual-pill"><strong>Tatkal ${travelClass} (Alerts ${tatkalSlots})</strong>${formatPrettyISO(d.tatkalDate)} · ${d.tatkalTime} IST</div>`
      );
    }

    const pillsHtml =
      pills.length > 0
        ? `<div class="wd-dual-grid">${pills.join('')}</div>`
        : `<div class="wd-open-note">Standard booking is open (within 60-day ARP). Auto Watchdog will monitor live delays from <strong>${formatPrettyISO(d.originDate)}</strong>.</div>`;

    const arpNoteHtml = d.isOutsideArp
      ? `<div class="wd-arp-auto-note">🔔 Outside 60-Day ARP — Auto Watchdog will arm <strong>ARP Alerts</strong> (07:00 &amp; 07:30 IST on ${formatPrettyISO(d.arpDate)}) + confirmation email.</div>`
      : '';

    box.innerHTML = `${headerHtml}${pillsHtml}${arpNoteHtml}`;
  }

  function resolveAlertEmailOrPrompt() {
    const inp = document.getElementById('wdAlertEmailInput');
    let email = ((inp && inp.value) || getSavedEmail()).trim();
    if (!email) {
      email = (window.prompt('Enter your email address for Vande Sister cloud alerts (remembered on this device):') || '').trim();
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
    return data.trip;
  }

  function resolveAutoQuota(boardingDate, boardingDayNumber, travelClass, defaultWhenInsideArp) {
    const formQuota = (document.getElementById('quotaSelect')?.value || 'GENERAL').toUpperCase();
    const formMode = (document.getElementById('modeSelect')?.value || 'NORMAL').toUpperCase();
    const dual = computeDualDate(boardingDate, boardingDayNumber, travelClass);

    if (formQuota.includes('TATKAL') || dual.isTatkalWindow) return 'TATKAL';
    if (formMode === 'ARP' || dual.isOutsideArp) return 'ARP';
    return defaultWhenInsideArp;
  }

  async function armCurrentFormTrip() {
    const email = resolveAlertEmailOrPrompt();
    if (!email) return;

    const trainNo = (document.getElementById('trainInput')?.value || '').trim();
    const from = (document.getElementById('fromInput')?.value || '').trim().toUpperCase();
    const to = (document.getElementById('toInput')?.value || '').trim().toUpperCase();
    const boardingDate = (document.getElementById('dateInput')?.value || '').trim();
    const travelClass = (document.getElementById('classSelect')?.value || '3A').toUpperCase();
    const boardingDayNumber = Number(document.getElementById('wdBoardingDaySelect')?.value || 1);
    const alertType = document.getElementById('wdAlertTypeSelect')?.value || 'AUTO';
    const rawTime = (document.getElementById('wdBoardingTimeInput')?.value || '').trim();
    const boardingTime = normalize24HourTime(rawTime);

    if (!trainNo || !from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(boardingDate)) {
      if (typeof showToast === 'function') showToast('Fill From, To, Journey Date, and Train No. before arming Cloud Watchdog.', true);
      return;
    }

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
        writeTrainMetaCache(trainNo, from, {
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
            ? ` (Tatkal alerts on ${trip.tatkalDate} at ${getTatkalAlertSlotLabel(trip.tatkalTime)})`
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
    const inferredQuota =
      opts.quota || resolveAutoQuota(opts.boardingDate, boardingDayNumber, travelClass, 'BOOKED');

    setSelectedTrainMeta({
      trainNumber: opts.trainNumber,
      trainName: opts.trainName || '',
      fromStation: opts.fromStation || '',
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
    const normDep = normalize24HourTime(meta?.depTime);
    const fromCode = String(
      meta?.fromStation || document.getElementById('fromInput')?.value || ''
    )
      .trim()
      .toUpperCase();

    selectedTrainMeta = {
      trainNumber: String(meta?.trainNumber || '').trim(),
      trainName: String(meta?.trainName || ''),
      fromStation: fromCode,
      depTime: normDep,
      boardingDayNumber: Math.max(1, Number(meta?.boardingDayNumber) || 1)
    };

    if (selectedTrainMeta.trainNumber && normDep) {
      writeTrainMetaCache(selectedTrainMeta.trainNumber, fromCode, selectedTrainMeta);
    }

    const daySel = document.getElementById('wdBoardingDaySelect');
    const timeInp = document.getElementById('wdBoardingTimeInput');
    if (daySel) daySel.value = String(Math.min(4, selectedTrainMeta.boardingDayNumber));
    if (timeInp) {
      timeInp.value = normDep;
      timeInp.placeholder = 'Auto-fills from Train No.';
    }
    renderDualDateCard();
  }

  window.VandeWatchdogUI = {
    computeDualDate,
    setSelectedTrainMeta,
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
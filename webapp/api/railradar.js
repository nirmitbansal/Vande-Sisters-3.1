const crypto = require('crypto');

const ROUTE_CACHE_TTL_MS = 30 * 60 * 1000;
const SCHEDULE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 260;
const UPSTREAM_TIMEOUT_MS = 7500;

const memoryCache = new Map();

// Full multi-station city clusters (auto-expanded whenever 2+ stations of a city are queried)
const CITY_CLUSTERS = [
  ['CSMT', 'MMCT', 'LTT', 'BDTS', 'DR', 'DDR', 'BVI', 'ADH', 'TNA', 'KYN', 'PNVL', 'BSR'], // Mumbai MMR
  ['NDLS', 'NZM', 'ANVT', 'DEE', 'DLI', 'SZM', 'DEC'], // Delhi NCR
  ['HWH', 'SDAH', 'KOAA', 'SHM', 'SRC'], // Kolkata
  ['SBC', 'YPR', 'SMVB', 'KJM', 'BNC'], // Bengaluru
  ['MAS', 'MS', 'TBM', 'PER'], // Chennai
  ['SC', 'HYB', 'KCG', 'LPI', 'CHZ'], // Hyderabad
  ['JP', 'DPA', 'GADJ'], // Jaipur
  ['ADI', 'SBIB', 'CLDY', 'MAN'], // Ahmedabad
  ['PUNE', 'SVJR', 'HDP', 'KK'], // Pune
  ['LKO', 'LJN', 'ASH', 'BNZ', 'GTNR'], // Lucknow
  ['BSB', 'BSBS', 'DDU'], // Varanasi
  ['PRYJ', 'PCOI', 'SFG'], // Prayagraj
  ['PNBE', 'DNR', 'PPTA', 'RJPB'], // Patna
  ['AGC', 'AF', 'IDH', 'RKM'], // Agra
  ['BPL', 'RKMP', 'SHRN'], // Bhopal
  ['MAO', 'THVM', 'KRMI', 'VSG'], // Goa
  ['ERS', 'ERN'] // Kochi
];

// Outer metropolitan hubs that may sit outside RailRadar's core byCity=true boundary
const OUTER_SATELLITE_ANCHORS = new Set([
  'PNVL', 'KYN', 'BSR',
  'SHM', 'SRC',
  'SMVB', 'KJM',
  'TBM', 'PER',
  'LPI', 'CHZ',
  'DPA',
  'SBIB',
  'DDU',
  'PCOI',
  'DNR', 'PPTA',
  'RKMP',
  'THVM', 'VSG'
]);

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readMemCache(key, ttlMs) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > ttlMs) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data;
}

function writeMemCache(key, data) {
  memoryCache.set(key, { savedAt: Date.now(), data });
  if (memoryCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
}

function parseCodeArray(rawStr, maxCount = 16) {
  if (!rawStr) return [];
  const out = [];
  const seen = new Set();
  for (const part of String(rawStr).split(',')) {
    const code = part.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code && code.length <= 10 && !seen.has(code)) {
      seen.add(code);
      out.push(code);
      if (out.length >= maxCount) break;
    }
  }
  return out;
}

function expandCityClusterCodes(codes) {
  if (!Array.isArray(codes) || codes.length < 2) return codes;
  const out = [...codes];
  const seen = new Set(out);

  for (const cluster of CITY_CLUSTERS) {
    const overlapCount = cluster.filter((c) => seen.has(c)).length;
    if (overlapCount >= 2) {
      for (const stn of cluster) {
        if (!seen.has(stn)) {
          seen.add(stn);
          out.push(stn);
        }
      }
    }
  }
  return out;
}

function extractTrainsArray(payload) {
  const inner = payload && payload.data !== undefined ? payload.data : payload;
  if (Array.isArray(inner)) return inner;
  if (!inner || typeof inner !== 'object') return [];
  for (const arr of [
    inner.trains,
    inner.directTrains,
    inner.trainsBetween,
    inner.results,
    inner.items,
    inner.list
  ]) {
    if (Array.isArray(arr)) return arr;
  }
  return [];
}

function extractTrainNoFromItem(rawItem) {
  if (!rawItem || typeof rawItem !== 'object') return '';
  const nested = rawItem.train && typeof rawItem.train === 'object' ? rawItem.train : {};
  return String(
    nested.trainNumber ||
      nested.train_number ||
      nested.number ||
      nested.trainNo ||
      rawItem.trainNumber ||
      rawItem.train_number ||
      rawItem.number ||
      rawItem.trainNo ||
      ''
  ).trim();
}

function extractItemEndpointCode(rawItem, side, fallbackCode) {
  if (!rawItem || typeof rawItem !== 'object') return fallbackCode;
  const sched =
    side === 'from'
      ? rawItem.fromStationSchedule || rawItem.from_station_schedule || rawItem.fromStation || rawItem.from || {}
      : rawItem.toStationSchedule || rawItem.to_station_schedule || rawItem.toStation || rawItem.to || {};
  const directField = side === 'from' ? rawItem.fromStationCode : rawItem.toStationCode;
  const code = String(
    (typeof sched === 'object' && sched ? sched.stationCode || sched.station_code || sched.code : sched) ||
      directField ||
      fallbackCode ||
      ''
  )
    .trim()
    .toUpperCase();
  return code || fallbackCode;
}

function extractItemFromDay(rawItem) {
  const fromSched =
    (rawItem && (rawItem.fromStationSchedule || rawItem.from_station_schedule || rawItem.fromStation)) || {};
  for (const obj of [fromSched, rawItem]) {
    if (!obj || typeof obj !== 'object') continue;
    for (const k of ['day', 'dayNumber', 'dayCount', 'day_number', 'departureDay', 'fromDay', 'boardingDay']) {
      const n = Number(obj[k]);
      if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
    }
  }
  return null;
}

function parseTimeField(val) {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    const wrapped = Math.floor(val) % 1440;
    const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const mm = String(wrapped % 60).padStart(2, '0');
    return { hhmm: `${hh}:${mm}`, mins: wrapped, rawNum: val };
  }
  if (typeof val === 'string' && val.trim()) {
    const s = val.trim();
    if (/^(src|dst|source|dest|na|n\/a|--|-|ends|starts)$/i.test(s)) {
      return { hhmm: '', mins: 9999, rawNum: null };
    }
    const isoTime = s.match(/T(\d{2}):(\d{2})/);
    const hm = s.match(/(\d{1,2}):(\d{2})/);
    const m = isoTime || hm;
    if (m) {
      const hh = parseInt(m[1], 10);
      const mm = parseInt(m[2], 10);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return {
          hhmm: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
          mins: hh * 60 + mm,
          rawNum: null
        };
      }
    }
  }
  return { hhmm: '', mins: 9999, rawNum: null };
}

function checkRunsDaily(payload, baseItem) {
  const inner = payload && payload.data !== undefined ? payload.data : payload;
  const trainObj = (inner && inner.train) || inner || {};
  const nestedBase = (baseItem && baseItem.train) || {};

  for (const src of [trainObj, inner, nestedBase, baseItem]) {
    if (!src || typeof src !== 'object') continue;
    const rd = src.runningDays || src.running_days || src.runDays || src.daysOfRun || src.serviceDays;
    if (rd === 127 || rd === '1111111' || rd === 'SMTWTFS' || rd === 'MTWTFSS' || /^daily$/i.test(String(rd || ''))) {
      return true;
    }
    if (Array.isArray(rd) && rd.length === 7 && rd.every(Boolean)) return true;
    if (rd && typeof rd === 'object' && !Array.isArray(rd)) {
      const vals = Object.values(rd);
      if (vals.length === 7 && vals.every((v) => v === true || v === 1 || v === 'Y' || v === '1')) {
        return true;
      }
    }
  }
  return false;
}

function parseTimetableForExpansion(payload, baseItem) {
  const inner = payload && payload.data !== undefined ? payload.data : payload;
  if (!inner || typeof inner !== 'object') return { stops: [], runsDaily: false };
  const trainObj = inner.train && typeof inner.train === 'object' ? inner.train : inner;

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
  if (rawStops.length === 0) return { stops: [], runsDaily: false };

  const getOrder = (s) => {
    for (const v of [s && s.sequence, s && s.seq, s && s.stopNumber, s && s.stop_number, s && s.serialNo]) {
      if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) return Number(v);
    }
    return null;
  };

  const ordered = rawStops.slice();
  if (ordered.length > 1 && ordered.every((s) => getOrder(s) !== null)) {
    ordered.sort((a, b) => getOrder(a) - getOrder(b));
  }

  const stops = [];
  let prevAbsMins = 0;

  for (let idx = 0; idx < ordered.length; idx++) {
    const s = ordered[idx] || {};
    const stnObj = s.station && typeof s.station === 'object' ? s.station : {};
    const code = String(s.stationCode || s.station_code || s.code || s.stnCode || stnObj.code || '')
      .trim()
      .toUpperCase();
    if (!code) continue;

    const name = String(s.stationName || s.station_name || s.name || stnObj.name || code).trim();

    let arr = { hhmm: '', mins: 9999, rawNum: null };
    for (const c of [
      s.arrivalMinutes, s.arrival_minutes, s.scheduledArrivalMinutes,
      s.arrivalTime, s.arrival_time, s.scheduledArrival, s.arrival, s.arrTime, s.sta
    ]) {
      const p = parseTimeField(c);
      if (p.hhmm) {
        arr = p;
        break;
      }
    }

    let dep = { hhmm: '', mins: 9999, rawNum: null };
    for (const c of [
      s.departureMinutes, s.departure_minutes, s.scheduledDepartureMinutes,
      s.departureTime, s.departure_time, s.scheduledDeparture, s.departure, s.depTime, s.std
    ]) {
      const p = parseTimeField(c);
      if (p.hhmm) {
        dep = p;
        break;
      }
    }

    if (!arr.hhmm && !dep.hhmm) continue;

    let explicitArrDay = null;
    let explicitDepDay = null;
    for (const k of ['arrivalDay', 'arrival_day', 'day', 'dayNumber', 'dayCount', 'day_number']) {
      const n = Number(s[k]);
      if (Number.isInteger(n) && n >= 1 && n <= 6) {
        explicitArrDay = n;
        break;
      }
    }
    for (const k of ['departureDay', 'departure_day', 'day', 'dayNumber', 'dayCount', 'day_number']) {
      const n = Number(s[k]);
      if (Number.isInteger(n) && n >= 1 && n <= 6) {
        explicitDepDay = n;
        break;
      }
    }

    let absArrMins = null;
    if (arr.rawNum !== null && arr.rawNum >= 1440) {
      absArrMins = Math.floor(arr.rawNum);
    } else if (arr.mins < 9999) {
      const baseDay = explicitArrDay || Math.floor(prevAbsMins / 1440) + 1;
      absArrMins = (baseDay - 1) * 1440 + arr.mins;
      while (absArrMins < prevAbsMins - 30) {
        absArrMins += 1440;
      }
    }

    const anchorAfterArr = absArrMins !== null ? Math.max(prevAbsMins, absArrMins) : prevAbsMins;

    let absDepMins = null;
    if (dep.rawNum !== null && dep.rawNum >= 1440) {
      absDepMins = Math.floor(dep.rawNum);
    } else if (dep.mins < 9999) {
      const baseDepDay = explicitDepDay || Math.floor(anchorAfterArr / 1440) + 1;
      absDepMins = (baseDepDay - 1) * 1440 + dep.mins;
      while (absDepMins < anchorAfterArr - 30) {
        absDepMins += 1440;
      }
    }

    if (absDepMins !== null) prevAbsMins = Math.max(prevAbsMins, absDepMins);
    else if (absArrMins !== null) prevAbsMins = Math.max(prevAbsMins, absArrMins);

    const effectiveAbsArr = absArrMins !== null ? absArrMins : absDepMins;
    const effectiveAbsDep = absDepMins !== null ? absDepMins : absArrMins;

    const arrDay = effectiveAbsArr !== null ? Math.min(6, Math.floor(effectiveAbsArr / 1440) + 1) : 1;
    const depDay = effectiveAbsDep !== null ? Math.min(6, Math.floor(effectiveAbsDep / 1440) + 1) : arrDay;

    stops.push({
      seq: stops.length + 1,
      code,
      name,
      arr: arr.hhmm || '',
      dep: dep.hhmm || '',
      arrDay,
      depDay,
      absArrMins: effectiveAbsArr,
      absDepMins: effectiveAbsDep
    });
  }

  return {
    stops,
    runsDaily: checkRunsDaily(payload, baseItem)
  };
}

function buildCityAnchorsForSide(codes) {
  if (codes.length <= 1) {
    return codes.map((c) => ({ code: c, byCity: false }));
  }
  const anchors = [{ code: codes[0], byCity: true }];
  const seen = new Set([codes[0]]);

  for (const c of codes) {
    if (!seen.has(c) && OUTER_SATELLITE_ANCHORS.has(c)) {
      seen.add(c);
      anchors.push({ code: c, byCity: false });
    }
  }
  return anchors;
}

async function fetchRailRadarJson(url, apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json'
      },
      signal: controller.signal
    });
    const remMonth = upstream.headers.get('X-RateLimit-Remaining-Month');
    const data = await upstream.json().catch(() => ({}));
    return { status: upstream.status, ok: upstream.ok, data, remMonth };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPairWithCache(src, dst, validDate, byCity, apiKey) {
  const pairKey = `PAIR|${src}|${dst}|${validDate || 'ANY'}|${byCity ? 'CITY' : 'EXACT'}`;
  const cached = readMemCache(pairKey, ROUTE_CACHE_TTL_MS);
  if (cached) {
    return { status: 200, ok: true, data: cached, remMonth: null, cached: true };
  }

  const params = new URLSearchParams();
  if (validDate) params.set('date', validDate);
  if (byCity) params.set('byCity', 'true');
  const qs = params.toString();
  const url = `https://api.railradar.in/v1/trains/between/${encodeURIComponent(src)}/${encodeURIComponent(dst)}${qs ? `?${qs}` : ''}`;

  const res = await fetchRailRadarJson(url, apiKey);
  if (res.ok) {
    writeMemCache(pairKey, res.data);
  }
  return res;
}

async function fetchScheduleWithCache(trainNo, apiKey) {
  const cacheKey = `SCHED|${trainNo}`;
  const cached = readMemCache(cacheKey, SCHEDULE_CACHE_TTL_MS);
  if (cached) {
    return { status: 200, ok: true, data: cached, remMonth: null, cached: true };
  }
  const url = `https://api.railradar.in/v1/trains/${encodeURIComponent(trainNo)}?haltsOnly=true`;
  const res = await fetchRailRadarJson(url, apiKey);
  if (res.ok) {
    writeMemCache(cacheKey, res.data);
  }
  return res;
}

function synthesizeVariantsFromSchedule(baseRecord, parsedSched, srcsSet, dstsSet, hasSpecificDate) {
  const stops = parsedSched.stops || [];
  if (stops.length < 2) return [];

  const fromStops = stops.filter(
    (st, idx) => srcsSet.has(st.code) && idx < stops.length - 1 && Boolean(st.dep) && st.absDepMins !== null
  );
  const toStops = stops.filter(
    (st, idx) => dstsSet.has(st.code) && idx > 0 && Boolean(st.arr || st.dep) && st.absArrMins !== null
  );

  if (fromStops.length === 0 || toStops.length === 0) return [];

  // Determine confirmed boarding day on validDate so non-daily trains don't cross midnight into a non-running day
  let confirmedDepDay = baseRecord.discoveredFromDay;
  if (!confirmedDepDay && baseRecord.discoveredFromCode) {
    const anchorStop = stops.find((st) => st.code === baseRecord.discoveredFromCode);
    if (anchorStop) confirmedDepDay = anchorStop.depDay;
  }

  const variants = [];
  for (const fStop of fromStops) {
    if (
      hasSpecificDate &&
      fromStops.length > 1 &&
      !parsedSched.runsDaily &&
      confirmedDepDay &&
      fStop.depDay !== confirmedDepDay
    ) {
      continue;
    }

    for (const tStop of toStops) {
      if (fStop.seq >= tStop.seq) continue;
      if (fStop.code === tStop.code) continue;

      const travelMins = Math.max(1, tStop.absArrMins - fStop.absDepMins);
      variants.push({
        src: fStop.code,
        dst: tStop.code,
        item: {
          ...baseRecord.rawItem,
          fromStationCode: fStop.code,
          toStationCode: tStop.code,
          fromStationSchedule: {
            stationCode: fStop.code,
            stationName: fStop.name,
            departureTime: fStop.dep,
            arrivalTime: fStop.arr || fStop.dep,
            day: fStop.depDay
          },
          toStationSchedule: {
            stationCode: tStop.code,
            stationName: tStop.name,
            arrivalTime: tStop.arr || tStop.dep,
            departureTime: tStop.dep || tStop.arr,
            day: tStop.arrDay
          },
          travelTimeMinutes: travelMins,
          durationMinutes: travelMins
        }
      });
    }
  }

  return variants;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedCode = process.env.FAMILY_PASSCODE || '';
  const providedCode = req.headers['x-family-passcode'] || '';
  if (!isValidPasscode(providedCode, expectedCode)) {
    return res.status(401).json({ error: { message: 'Unauthorized: Invalid family passcode.' } });
  }

  const apiKey = (process.env.RAILRADAR_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: { message: 'RAILRADAR_API_KEY is missing in Vercel settings.' } });
  }

  const trainNo = String(req.query.trainNo || '').trim().toUpperCase();
  const srcsParam = String(req.query.srcs || '').trim();
  const dstsParam = String(req.query.dsts || '').trim();

  try {
    // MODE A: Single Train Timetable Lookup (?trainNo=11058)
    if (trainNo) {
      if (!/^[0-9A-Z_-]{4,10}$/.test(trainNo)) {
        return res.status(400).json({ error: { message: 'Invalid train number.' } });
      }
      const upstream = await fetchScheduleWithCache(trainNo, apiKey);
      if (upstream.cached) res.setHeader('X-Vande-Cache', 'HIT');
      if (upstream.remMonth !== null) {
        res.setHeader('X-RateLimit-Remaining-Month', upstream.remMonth);
      }
      return res.status(upstream.status).json(upstream.data);
    }

    // MODE B: Multi-Terminal Batched Route Search + Full City-Halt Expansion
    if (srcsParam && dstsParam) {
      const srcs = expandCityClusterCodes(parseCodeArray(srcsParam, 16));
      const dsts = expandCityClusterCodes(parseCodeArray(dstsParam, 16));
      const rawDate = String(req.query.date || '').trim();
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';

      if (srcs.length === 0 || dsts.length === 0) {
        return res.status(400).json({ error: { message: 'Invalid station code list.' } });
      }

      const batchKey = `BATCH_V2|${[...srcs].sort().join(',')}|${[...dsts].sort().join(',')}|${validDate || 'ANY'}`;
      const cachedBatch = readMemCache(batchKey, ROUTE_CACHE_TTL_MS);
      if (cachedBatch) {
        res.setHeader('X-Vande-Cache', 'HIT');
        return res.status(200).json(cachedBatch);
      }

      const allPairs = [];
      for (const s of srcs) {
        for (const d of dsts) {
          if (s !== d) allPairs.push([s, d]);
        }
      }
      if (allPairs.length === 0) {
        return res.status(200).json({ batched: true, results: [] });
      }

      let lowestRem = null;
      const trackRem = (rem) => {
        if (rem === null || rem === undefined) return;
        const n = parseInt(rem, 10);
        if (!Number.isNaN(n) && (lowestRem === null || n < lowestRem)) lowestRem = n;
      };

      // Single exact station-to-station pair needs no city-halt expansion
      if (allPairs.length === 1) {
        const [s, d] = allPairs[0];
        const single = await fetchPairWithCache(s, d, validDate, false, apiKey);
        trackRem(single.remMonth);
        if (lowestRem !== null) res.setHeader('X-RateLimit-Remaining-Month', String(lowestRem));
        if (!single.ok) return res.status(single.status).json(single.data);

        const singleBody = { batched: true, results: [{ src: s, dst: d, payload: single.data }] };
        writeMemCache(batchKey, singleBody);
        return res.status(200).json(singleBody);
      }

      // Phase 1: Parallel City-Cluster + Outer-Satellite Discovery
      const srcAnchors = buildCityAnchorsForSide(srcs);
      const dstAnchors = buildCityAnchorsForSide(dsts);
      const discoveryCalls = [];

      for (const sa of srcAnchors) {
        for (const da of dstAnchors) {
          if (sa.code !== da.code) {
            discoveryCalls.push({
              src: sa.code,
              dst: da.code,
              byCity: Boolean(sa.byCity || da.byCity)
            });
          }
        }
      }

      const cappedDiscovery = discoveryCalls.slice(0, 8);
      const discoverySettled = await Promise.allSettled(
        cappedDiscovery.map((c) =>
          fetchPairWithCache(c.src, c.dst, validDate, c.byCity, apiKey).then((r) => ({ ...c, r }))
        )
      );

      const rawResults = [];
      const discoveredByTrain = new Map();
      const seenFromInDiscovery = new Set();
      const seenToInDiscovery = new Set();
      let firstAuthOrQuotaErr = null;

      const ingestPayload = (srcFallback, dstFallback, payloadData) => {
        rawResults.push({ src: srcFallback, dst: dstFallback, payload: payloadData });
        const arr = extractTrainsArray(payloadData);
        for (const item of arr) {
          const trNo = extractTrainNoFromItem(item);
          if (!trNo) continue;
          const fCode = extractItemEndpointCode(item, 'from', srcFallback);
          const tCode = extractItemEndpointCode(item, 'to', dstFallback);
          if (fCode) seenFromInDiscovery.add(fCode);
          if (tCode) seenToInDiscovery.add(tCode);

          if (!discoveredByTrain.has(trNo)) {
            discoveredByTrain.set(trNo, {
              trainNumber: trNo,
              rawItem: item,
              discoveredFromCode: fCode,
              discoveredFromDay: extractItemFromDay(item)
            });
          }
        }
      };

      for (const entry of discoverySettled) {
        if (entry.status !== 'fulfilled') continue;
        const { src, dst, r } = entry.value;
        trackRem(r.remMonth);
        if (r.ok) {
          ingestPayload(src, dst, r.data);
        } else if ([401, 403, 429].includes(r.status) && !firstAuthOrQuotaErr) {
          firstAuthOrQuotaErr = r;
        }
      }

      if (rawResults.length === 0 && firstAuthOrQuotaErr) {
        if (lowestRem !== null) res.setHeader('X-RateLimit-Remaining-Month', String(lowestRem));
        return res.status(firstAuthOrQuotaErr.status).json(firstAuthOrQuotaErr.data);
      }

      // Fallback safety: if a city wasn't clustered by RailRadar's byCity=true, check its remaining main terminals
      const needFromFallback =
        srcs.length > 1 && Array.from(seenFromInDiscovery).every((c) => c === srcs[0]);
      const needToFallback =
        dsts.length > 1 && Array.from(seenToInDiscovery).every((c) => c === dsts[0]);

      if (needFromFallback || needToFallback) {
        const alreadyQueried = new Set(cappedDiscovery.map((c) => `${c.src}|${c.dst}`));
        const extraPairs = allPairs
          .filter(([s, d]) => !alreadyQueried.has(`${s}|${d}`))
          .slice(0, 6);

        if (extraPairs.length > 0) {
          const extraSettled = await Promise.allSettled(
            extraPairs.map(([s, d]) =>
              fetchPairWithCache(s, d, validDate, false, apiKey).then((r) => ({ s, d, r }))
            )
          );
          for (const item of extraSettled) {
            if (item.status === 'fulfilled' && item.value.r.ok) {
              trackRem(item.value.r.remMonth);
              ingestPayload(item.value.s, item.value.d, item.value.r.data);
            }
          }
        }
      }

      // Phase 2: Expand Every City Halt per Discovered Train via 24h-Cached Timetables
      const trainList = Array.from(discoveredByTrain.values());
      const uncachedTrains = trainList.filter(
        (t) => !readMemCache(`SCHED|${t.trainNumber}`, SCHEDULE_CACHE_TTL_MS)
      );

      let finalResults = rawResults;

      if (trainList.length > 0 && (uncachedTrains.length <= 15 || allPairs.length > 12)) {
        const srcsSet = new Set(srcs);
        const dstsSet = new Set(dsts);

        // Fetch timetables concurrently (up to 16 uncached; all cached trains resolve in 0ms)
        const trainsToFetch = [
          ...trainList.filter((t) => Boolean(readMemCache(`SCHED|${t.trainNumber}`, SCHEDULE_CACHE_TTL_MS))),
          ...uncachedTrains.slice(0, 16)
        ];

        const schedSettled = await Promise.allSettled(
          trainsToFetch.map((t) =>
            fetchScheduleWithCache(t.trainNumber, apiKey).then((r) => ({ trainRecord: t, r }))
          )
        );

        const synthesizedItems = [];
        const expandedTrainNos = new Set();

        for (const item of schedSettled) {
          if (item.status !== 'fulfilled' || !item.value.r.ok) continue;
          const { trainRecord, r } = item.value;
          trackRem(r.remMonth);

          const parsedSched = parseTimetableForExpansion(r.data, trainRecord.rawItem);
          const variants = synthesizeVariantsFromSchedule(
            trainRecord,
            parsedSched,
            srcsSet,
            dstsSet,
            Boolean(validDate)
          );

          if (variants.length > 0) {
            expandedTrainNos.add(trainRecord.trainNumber);
            for (const v of variants) {
              synthesizedItems.push(v.item);
            }
          }
        }

        // Keep original discovery entries for any train whose schedule wasn't expandable
        for (const t of trainList) {
          if (!expandedTrainNos.has(t.trainNumber)) {
            synthesizedItems.push(t.rawItem);
          }
        }

        if (synthesizedItems.length > 0) {
          finalResults = [{ src: srcs[0], dst: dsts[0], payload: { trains: synthesizedItems } }];
        }
      } else if (trainList.length > 0 && allPairs.length <= 12) {
        // High-density intercity corridor (e.g. 20+ trains on cold cache with <= 12 station pairs): query exact pairs
        const alreadyExact = new Set(
          cappedDiscovery.filter((c) => !c.byCity).map((c) => `${c.src}|${c.dst}`)
        );
        const remainingExact = allPairs.filter(([s, d]) => !alreadyExact.has(`${s}|${d}`));
        const exactSettled = await Promise.allSettled(
          remainingExact.map(([s, d]) =>
            fetchPairWithCache(s, d, validDate, false, apiKey).then((r) => ({ s, d, r }))
          )
        );
        for (const item of exactSettled) {
          if (item.status === 'fulfilled' && item.value.r.ok) {
            trackRem(item.value.r.remMonth);
            rawResults.push({ src: item.value.s, dst: item.value.d, payload: item.value.r.data });
          }
        }
        finalResults = rawResults;
      }

      if (lowestRem !== null) {
        res.setHeader('X-RateLimit-Remaining-Month', String(lowestRem));
      }

      const responseBody = { batched: true, results: finalResults };
      if (finalResults.length > 0) {
        writeMemCache(batchKey, responseBody);
      }
      return res.status(200).json(responseBody);
    }

    // MODE C: Legacy Single-Pair Search (?src=DHO&dst=CSMT&date=...)
    const src = String(req.query.src || '').trim().toUpperCase();
    const dst = String(req.query.dst || '').trim().toUpperCase();
    const rawDate = String(req.query.date || '').trim();
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
    const byCity = String(req.query.byCity || '').toLowerCase() === 'true';

    if (!/^[A-Z0-9]{1,10}$/.test(src) || !/^[A-Z0-9]{1,10}$/.test(dst)) {
      return res.status(400).json({ error: { message: 'Invalid station code.' } });
    }

    const singleRes = await fetchPairWithCache(src, dst, validDate, byCity, apiKey);
    if (singleRes.cached) res.setHeader('X-Vande-Cache', 'HIT');
    if (singleRes.remMonth !== null) {
      res.setHeader('X-RateLimit-Remaining-Month', singleRes.remMonth);
    }
    return res.status(singleRes.status).json(singleRes.data);
  } catch (err) {
    return res.status(500).json({ error: { message: err.message || 'RailRadar proxy failed.' } });
  }
};
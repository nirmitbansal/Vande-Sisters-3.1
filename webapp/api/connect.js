const crypto = require('crypto');

const RAILRADAR_BASE = 'https://api.railradar.in/v1';
const VALID_CLASSES = new Set(['SL', '3E', '3A', '2A', '1A', 'CC', 'EC', '2S']);
const DEFAULT_HUBS = ['KOTA', 'BPL', 'JHS', 'BRC', 'NGP', 'CNB', 'MTJ', 'PUNE', 'NDLS', 'ADI'];

function isValidPasscode(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided).trim());
  const b = Buffer.from(String(expected).trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function addDaysISO(iso, deltaDays) {
  const [y, m, d] = String(iso).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function diffDaysISO(startIso, endIso) {
  const [y1, m1, d1] = startIso.split('-').map(Number);
  const [y2, m2, d2] = endIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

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

function parseDurationMinutes(val) {
  if (typeof val === 'number' && val > 0) return Math.round(val);
  if (typeof val === 'string' && val.trim()) {
    const hm = val.match(/(\d+)\s*h\s*(\d+)?\s*m?/i);
    if (hm) return parseInt(hm[1], 10) * 60 + (hm[2] ? parseInt(hm[2], 10) : 0);
    const colon = val.match(/^(\d{1,2}):(\d{2})/);
    if (colon) return parseInt(colon[1], 10) * 60 + parseInt(colon[2], 10);
    const num = parseInt(val, 10);
    if (!Number.isNaN(num) && num > 0) return num;
  }
  return 0;
}

function formatDuration(mins) {
  if (!mins || mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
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

function extractDayNumber(sched, fallbackObj, keys) {
  for (const src of [sched, fallbackObj]) {
    if (!src || typeof src !== 'object') continue;
    for (const k of keys) {
      const n = Number(src[k]);
      if (Number.isInteger(n) && n >= 1 && n <= 6) return n;
    }
  }
  return 1;
}

function extractTrainArray(payload) {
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
  const matched = known.find((arr) => Array.isArray(arr));
  if (matched) return matched;
  return Object.values(inner).find((v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object') || [];
}

function normalizeLeg(rawItem, fallbackFrom, fallbackTo, boardingDate) {
  if (!rawItem || typeof rawItem !== 'object') return null;
  const nested = rawItem.train && typeof rawItem.train === 'object' ? rawItem.train : {};
  const item = { ...rawItem, ...nested };

  const trainNumber = String(
    item.trainNumber || item.train_number || item.number || item.trainNo || rawItem.trainNumber || ''
  ).trim();
  if (!trainNumber) return null;

  const trainName = String(
    item.trainName || item.train_name || item.name || rawItem.trainName || 'EXPRESS'
  )
    .trim()
    .toUpperCase();

  const fromSched =
    rawItem.fromStationSchedule ||
    rawItem.from_station_schedule ||
    (typeof rawItem.fromStation === 'object' ? rawItem.fromStation : null) ||
    (typeof rawItem.from === 'object' ? rawItem.from : null) ||
    {};

  const toSched =
    rawItem.toStationSchedule ||
    rawItem.to_station_schedule ||
    (typeof rawItem.toStation === 'object' ? rawItem.toStation : null) ||
    (typeof rawItem.to === 'object' ? rawItem.to : null) ||
    {};

  const fromStation = String(
    fromSched.stationCode ||
      fromSched.station_code ||
      fromSched.code ||
      rawItem.fromStationCode ||
      rawItem.sourceCode ||
      fallbackFrom
  )
    .trim()
    .toUpperCase();

  const toStation = String(
    toSched.stationCode ||
      toSched.station_code ||
      toSched.code ||
      rawItem.toStationCode ||
      rawItem.destinationCode ||
      fallbackTo
  )
    .trim()
    .toUpperCase();

  let dep = { hhmm: '', mins: 9999 };
  for (const c of [
    fromSched.departureMinutes,
    fromSched.departure_minutes,
    fromSched.departureTime,
    fromSched.departure_time,
    fromSched.scheduledDeparture,
    fromSched.departure,
    rawItem.departureMinutes,
    rawItem.departureTime,
    rawItem.fromDepartureTime
  ]) {
    const p = extractTimeValue(c);
    if (p.mins < 9999) {
      dep = p;
      break;
    }
  }

  let arr = { hhmm: '', mins: 9999 };
  for (const c of [
    toSched.arrivalMinutes,
    toSched.arrival_minutes,
    toSched.arrivalTime,
    toSched.arrival_time,
    toSched.scheduledArrival,
    toSched.arrival,
    rawItem.arrivalMinutes,
    rawItem.arrivalTime,
    rawItem.toArrivalTime
  ]) {
    const p = extractTimeValue(c);
    if (p.mins < 9999) {
      arr = p;
      break;
    }
  }

  if (dep.mins >= 9999 || arr.mins >= 9999) return null;

  const boardingDayNumber = extractDayNumber(fromSched, rawItem, [
    'day',
    'dayNumber',
    'dayCount',
    'departureDay',
    'fromDay',
    'boardingDay'
  ]);
  const arrivalDayNumber = extractDayNumber(toSched, rawItem, [
    'day',
    'dayNumber',
    'dayCount',
    'arrivalDay',
    'toDay'
  ]);

  let durationMins = parseDurationMinutes(
    rawItem.travelTimeMinutes ||
      rawItem.durationMinutes ||
      rawItem.travel_time_minutes ||
      rawItem.duration ||
      rawItem.travelTime ||
      item.durationMinutes
  );

  if (!durationMins) {
    const dayDiff = Math.max(0, arrivalDayNumber - boardingDayNumber);
    let calc = arr.mins - dep.mins + dayDiff * 1440;
    if (calc <= 0) calc += 1440;
    durationMins = calc;
  }

  const rawClasses = rawItem.classes || rawItem.availableClasses || item.classes || [];
  const classes = Array.isArray(rawClasses)
    ? rawClasses
        .map((c) => (typeof c === 'string' ? c : c && (c.code || c.classCode || c.name)))
        .filter(Boolean)
        .map((c) => String(c).trim().toUpperCase())
        .filter((c) => VALID_CLASSES.has(c))
    : [];

  const arrAbsFromBoardDay = dep.mins + durationMins;
  const arrivalDate = addDaysISO(boardingDate, Math.floor(arrAbsFromBoardDay / 1440));

  return {
    trainNumber,
    trainName,
    fromStation,
    toStation,
    boardingDate,
    arrivalDate,
    depTime: dep.hhmm,
    depMins: dep.mins,
    arrTime: arr.hhmm,
    arrMins: arr.mins,
    durationMins,
    duration: formatDuration(durationMins),
    boardingDayNumber,
    originDate: addDaysISO(boardingDate, -(boardingDayNumber - 1)),
    classes
  };
}

async function fetchBetween(src, dst, date, apiKey, quotaTracker) {
  const url = `${RAILRADAR_BASE}/trains/between/${encodeURIComponent(src)}/${encodeURIComponent(dst)}?date=${encodeURIComponent(date)}`;
  const upstream = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json'
    }
  });

  const remMonth = upstream.headers.get('X-RateLimit-Remaining-Month');
  if (remMonth !== null) quotaTracker.remaining = remMonth;

  if (!upstream.ok) {
    if ([401, 403, 429].includes(upstream.status)) {
      const err = new Error(`RailRadar HTTP ${upstream.status}`);
      err.status = upstream.status;
      throw err;
    }
    return [];
  }

  const data = await upstream.json().catch(() => ({}));
  return extractTrainArray(data)
    .map((item) => normalizeLeg(item, src, dst, date))
    .filter(Boolean);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: { message: 'Method not allowed' } });
  }

  const providedCode = req.headers['x-family-passcode'] || '';
  const authorized =
    isValidPasscode(providedCode, process.env.FAMILY_PASSCODE || '') ||
    isValidPasscode(providedCode, process.env.WATCHDOG_PASSCODE || '');

  if (!authorized) {
    return res.status(401).json({ error: { message: 'Unauthorized: Invalid family passcode.' } });
  }

  const apiKey = (process.env.RAILRADAR_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: { message: 'RAILRADAR_API_KEY is missing in Vercel settings.' } });
  }

  const src = String(req.query.src || '').trim().toUpperCase();
  const dst = String(req.query.dst || '').trim().toUpperCase();
  const date = String(req.query.date || '').trim();
  const minTransfer = Math.max(45, Math.min(240, Number(req.query.minTransfer) || 90));
  const maxTransfer = Math.max(minTransfer + 30, Math.min(720, Number(req.query.maxTransfer) || 360));

  if (!/^[A-Z0-9]{1,10}$/.test(src) || !/^[A-Z0-9]{1,10}$/.test(dst)) {
    return res.status(400).json({ error: { message: 'Valid src and dst station codes are required.' } });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: { message: 'Valid YYYY-MM-DD date is required.' } });
  }

  const rawHubs = String(req.query.hubs || '')
    .split(',')
    .map((h) => h.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter((h) => h && h !== src && h !== dst);

  const hubs = (rawHubs.length > 0 ? rawHubs : DEFAULT_HUBS.filter((h) => h !== src && h !== dst)).slice(0, 3);
  const quotaTracker = { remaining: null };
  const connections = [];
  const seenKeys = new Set();

  try {
    for (const hub of hubs) {
      const leg1Trains = await fetchBetween(src, hub, date, apiKey, quotaTracker);
      if (leg1Trains.length === 0) continue;

      // Determine all needed Leg-2 dates (including overnight rollover when Leg 1 arrives after 18:00)
      const leg2DateSet = new Set();
      for (const l1 of leg1Trains) {
        leg2DateSet.add(l1.arrivalDate);
        if (l1.arrMins >= 1080) {
          leg2DateSet.add(addDaysISO(l1.arrivalDate, 1));
        }
      }
      const leg2Dates = Array.from(leg2DateSet).sort().slice(0, 2);

      const leg2All = [];
      for (const d2 of leg2Dates) {
        const fetched = await fetchBetween(hub, dst, d2, apiKey, quotaTracker);
        leg2All.push(...fetched);
      }
      if (leg2All.length === 0) continue;

      for (const l1 of leg1Trains) {
        const l1ArrAbs = l1.depMins + l1.durationMins;

        for (const l2 of leg2All) {
          if (l1.trainNumber === l2.trainNumber) continue;

          const dayOffset = diffDaysISO(date, l2.boardingDate);
          const l2DepAbs = dayOffset * 1440 + l2.depMins;
          const layoverMins = l2DepAbs - l1ArrAbs;

          if (layoverMins < minTransfer || layoverMins > maxTransfer) continue;

          const dedupeKey = `${l1.trainNumber}|${hub}|${l2.trainNumber}|${l2.boardingDate}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);

          const totalDurationMins = l1.durationMins + layoverMins + l2.durationMins;
          connections.push({
            hub,
            layoverMins,
            layoverText: formatDuration(layoverMins),
            bufferRating: layoverMins >= 150 ? 'Safe Buffer' : 'Tight Buffer',
            totalDurationMins,
            totalDurationText: formatDuration(totalDurationMins),
            leg1: l1,
            leg2: l2
          });
        }
      }
    }

    connections.sort((a, b) => a.totalDurationMins - b.totalDurationMins);

    if (quotaTracker.remaining !== null) {
      res.setHeader('X-RateLimit-Remaining-Month', quotaTracker.remaining);
    }

    return res.status(200).json({
      src,
      dst,
      date,
      hubsChecked: hubs,
      connections: connections.slice(0, 10)
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: { message: err.message || 'Connecting journey search failed.' }
    });
  }
};
const crypto = require('crypto');

const ROUTE_CACHE_TTL_MS = 30 * 60 * 1000;
const SCHEDULE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 160;
const UPSTREAM_TIMEOUT_MS = 7500;

const memoryCache = new Map();
let byCityClusterExpands = null;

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

function parseCodeArray(rawStr, maxCount = 6) {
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

function payloadCoversMultipleTerminals(payload, srcs, dsts) {
  const list = extractTrainsArray(payload);
  if (list.length === 0) return false;

  const seenFrom = new Set();
  const seenTo = new Set();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const fs = item.fromStationSchedule || item.from_station_schedule || item.fromStation || item.from || {};
    const ts = item.toStationSchedule || item.to_station_schedule || item.toStation || item.to || {};
    const fCode = String(
      (typeof fs === 'object' ? fs.stationCode || fs.station_code || fs.code : fs) ||
        item.fromStationCode ||
        ''
    )
      .trim()
      .toUpperCase();
    const tCode = String(
      (typeof ts === 'object' ? ts.stationCode || ts.station_code || ts.code : ts) ||
        item.toStationCode ||
        ''
    )
      .trim()
      .toUpperCase();
    if (fCode) seenFrom.add(fCode);
    if (tCode) seenTo.add(tCode);
  }

  const fromExpanded = srcs.length <= 1 || Array.from(seenFrom).some((c) => c !== srcs[0]);
  const toExpanded = dsts.length <= 1 || Array.from(seenTo).some((c) => c !== dsts[0]);
  return fromExpanded && toExpanded;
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
    // MODE A: Train Schedule Lookup (?trainNo=12979)
    if (trainNo) {
      if (!/^[0-9A-Z_-]{4,10}$/.test(trainNo)) {
        return res.status(400).json({ error: { message: 'Invalid train number.' } });
      }
      const cacheKey = `SCHED|${trainNo}`;
      const cached = readMemCache(cacheKey, SCHEDULE_CACHE_TTL_MS);
      if (cached) {
        res.setHeader('X-Vande-Cache', 'HIT');
        return res.status(200).json(cached);
      }

      const url = `https://api.railradar.in/v1/trains/${encodeURIComponent(trainNo)}?haltsOnly=true`;
      const upstream = await fetchRailRadarJson(url, apiKey);
      if (upstream.remMonth !== null) {
        res.setHeader('X-RateLimit-Remaining-Month', upstream.remMonth);
      }
      if (upstream.ok) {
        writeMemCache(cacheKey, upstream.data);
      }
      return res.status(upstream.status).json(upstream.data);
    }

    // MODE B: Multi-Terminal Batched Route Search (?srcs=CSMT,MMCT,LTT,BDTS&dsts=JP&date=...)
    if (srcsParam && dstsParam) {
      const srcs = parseCodeArray(srcsParam, 6);
      const dsts = parseCodeArray(dstsParam, 6);
      const rawDate = String(req.query.date || '').trim();
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';

      if (srcs.length === 0 || dsts.length === 0) {
        return res.status(400).json({ error: { message: 'Invalid station code list.' } });
      }

      const batchKey = `BATCH|${[...srcs].sort().join(',')}|${[...dsts].sort().join(',')}|${validDate || 'ANY'}`;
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

      const results = [];

      if (allPairs.length === 1) {
        const [s, d] = allPairs[0];
        const single = await fetchPairWithCache(s, d, validDate, false, apiKey);
        trackRem(single.remMonth);
        if (!single.ok) {
          if (lowestRem !== null) res.setHeader('X-RateLimit-Remaining-Month', String(lowestRem));
          return res.status(single.status).json(single.data);
        }
        results.push({ src: s, dst: d, payload: single.data });
      } else {
        let coveredAll = false;
        let checkedFirst = false;

        if (byCityClusterExpands !== false) {
          const [s0, d0] = allPairs[0];
          const citySweep = await fetchPairWithCache(s0, d0, validDate, true, apiKey);
          trackRem(citySweep.remMonth);

          if (citySweep.ok) {
            results.push({ src: s0, dst: d0, payload: citySweep.data });
            checkedFirst = true;
            if (payloadCoversMultipleTerminals(citySweep.data, srcs, dsts)) {
              byCityClusterExpands = true;
              coveredAll = true;
            }
          } else if ([401, 403, 429].includes(citySweep.status)) {
            if (lowestRem !== null) res.setHeader('X-RateLimit-Remaining-Month', String(lowestRem));
            return res.status(citySweep.status).json(citySweep.data);
          }
        }

        if (!coveredAll) {
          const remaining = allPairs
            .filter(([s, d], idx) => !(checkedFirst && idx === 0 && s === allPairs[0][0] && d === allPairs[0][1]))
            .slice(0, 8);

          const settled = await Promise.allSettled(
            remaining.map(([s, d]) =>
              fetchPairWithCache(s, d, validDate, false, apiKey).then((r) => ({ s, d, r }))
            )
          );

          let foundExtra = false;
          for (const item of settled) {
            if (item.status === 'fulfilled') {
              const { s, d, r } = item.value;
              trackRem(r.remMonth);
              if (r.ok) {
                if (extractTrainsArray(r.data).length > 0) foundExtra = true;
                results.push({ src: s, dst: d, payload: r.data });
              } else if ([401, 403, 429].includes(r.status) && results.length === 0) {
                if (lowestRem !== null) res.setHeader('X-RateLimit-Remaining-Month', String(lowestRem));
                return res.status(r.status).json(r.data);
              }
            }
          }

          if (checkedFirst && foundExtra && byCityClusterExpands === null) {
            byCityClusterExpands = false;
          }
        }
      }

      if (lowestRem !== null) {
        res.setHeader('X-RateLimit-Remaining-Month', String(lowestRem));
      }

      const responseBody = { batched: true, results };
      if (results.length > 0) {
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

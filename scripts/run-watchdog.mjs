import nodemailer from 'nodemailer';

const GIST_ID = (process.env.GIST_ID || '').trim();
const GIST_TOKEN = (process.env.GIST_TOKEN || '').trim();
const GMAIL_USER = (process.env.GMAIL_USER || '').trim();
const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || '').trim();
const FALLBACK_EMAILS = (process.env.FAMILY_ALERT_EMAILS || '').trim();
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GIST_FILENAME = 'vande-trips.json';

const WATCHDOG_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash'
];

let geminiDisabledForRun = false;

function escHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseDelayNumber(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  if (typeof val === 'string' && !val.trim()) return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
}

function toISTMs(isoDate, hhmm = '00:00') {
  const [h = '00', m = '00'] = String(hhmm || '00:00').split(':');
  return Date.parse(`${isoDate}T${h.padStart(2, '0')}:${m.padStart(2, '0')}:00+05:30`);
}

function fmtIST(ms) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date(ms));
}

function fmtDateOnly(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '--';
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function getTatkalSlotInfo(tatkalTime) {
  if (tatkalTime === '10:00') {
    return {
      label: 'Tatkal AC',
      openLabel: '10:00 IST',
      firstLabel: '09:00 IST',
      secondLabel: '09:30 IST'
    };
  }
  return {
    label: 'Tatkal Sleeper / Non-AC',
    openLabel: '11:00 IST',
    firstLabel: '10:00 IST',
    secondLabel: '10:30 IST'
  };
}

function htmlToPlainText(html) {
  return String(html || '')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|ul|li|div|br)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const mailer = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
});

async function sendEmail(to, subject, html) {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    throw new Error('Missing GMAIL_USER or GMAIL_APP_PASSWORD in GitHub Secrets.');
  }
  if (!to) {
    throw new Error('No recipient email provided.');
  }
  await mailer.sendMail({
    from: `"Vande Sisters Rail Agent" <${GMAIL_USER}>`,
    to,
    subject,
    text: htmlToPlainText(html),
    html
  });
}

// --- Additive AI Briefing Helpers (Never Blocks or Alters Deterministic Triggers) ---
function findPairedConnection(allTrips, trip) {
  if (!Array.isArray(allTrips) || !trip) return null;
  const thisBoardMs = toISTMs(trip.boardingDate, trip.boardingTime || '00:00');
  if (!Number.isFinite(thisBoardMs)) return null;

  for (const other of allTrips) {
    if (!other || other.id === trip.id || other.status !== 'active') continue;
    const otherBoardMs = toISTMs(other.boardingDate, other.boardingTime || '00:00');
    if (!Number.isFinite(otherBoardMs)) continue;

    const diffHours = (otherBoardMs - thisBoardMs) / 3600000;

    if (
      String(trip.to || '').toUpperCase() === String(other.from || '').toUpperCase() &&
      diffHours > 0 &&
      diffHours <= 36
    ) {
      return {
        role: 'THIS_IS_LEG_1',
        junctionStation: other.from,
        nextLegTrainNo: other.trainNo,
        nextLegTrainName: other.trainName || '',
        nextLegDestination: other.to,
        nextLegDepartureIst: `${fmtDateOnly(other.boardingDate)} ${other.boardingTime || '00:00'} IST`,
        nextLegArpDate: fmtDateOnly(other.arpDate)
      };
    }

    if (
      String(other.to || '').toUpperCase() === String(trip.from || '').toUpperCase() &&
      diffHours < 0 &&
      diffHours >= -36
    ) {
      return {
        role: 'THIS_IS_LEG_2',
        junctionStation: trip.from,
        inboundLeg1TrainNo: other.trainNo,
        inboundLeg1Origin: other.from,
        inboundLeg1LastDelayMins: Number(other.lastAlertedDelayMins || 0)
      };
    }
  }
  return null;
}

function extractLiveLocationSummary(inner) {
  if (!inner || typeof inner !== 'object') return '';
  const stnObj =
    (inner.currentStation && typeof inner.currentStation === 'object' && inner.currentStation) ||
    (inner.currentLocation && typeof inner.currentLocation === 'object' && inner.currentLocation) ||
    (inner.liveData && typeof inner.liveData === 'object' && inner.liveData) ||
    null;

  const parts = [];
  if (stnObj) {
    const name = String(
      stnObj.stationName || stnObj.currentStationName || stnObj.name || ''
    ).trim();
    const code = String(
      stnObj.stationCode || stnObj.currentStationCode || stnObj.code || ''
    )
      .trim()
      .toUpperCase();
    if (name && code) parts.push(`${name} (${code})`);
    else if (name || code) parts.push(name || code);

    const note = String(stnObj.message || stnObj.status || stnObj.statusMessage || '').trim();
    if (note && note.length <= 90) parts.push(note);
  }

  const topMsg = String(inner.statusMessage || inner.currentStatus || '').trim();
  if (parts.length === 0 && topMsg && topMsg.length <= 100) {
    parts.push(topMsg);
  }
  return parts.join(' — ').slice(0, 120);
}

const WATCHDOG_AI_SYSTEM_PROMPT = `You are Vande Sisters 3.1's Cloud Rail Watchdog Concierge writing a short, practical advisor note embedded inside an automated Indian Railways family email alert.
Strict Rules:
1. Write 2 concise sentences (maximum 48 words total). Plain text only — NO markdown bullets, NO bold asterisks, NO headings, NO greetings, and NO sign-offs.
2. Never invent train numbers, station codes, fares, seat availability, or timestamps; use ONLY the facts in the JSON context.
3. Critical IRCTC Day-Shift Rule: When boardingDayNumber > 1, IRCTC opens 60-day ARP and Tatkal based on trainOriginDate, BUT on IRCTC search the passenger must still enter their actual boarding station (from) and boardingDate. Mention this clearly on Day-shifted ARP/Tatkal alerts so family members never book the wrong date.
4. For DELAY_ALERT or DELAY_RECOVERED: note whether the delay grew, shrank, or recovered versus previousDelayMins, advise waiting until suggestedLeaveHomeIst (while keeping a small buffer on heavy delays in case the train makes up 10-15 mins on slack sections), and highlight any junction impact if pairedConnection is present.
5. For ARP or TATKAL reminders: give sharp readiness advice for that quota/class (e.g., Tatkal allows max 4 passengers per PNR with backup class disabled; keep Vande Sisters extension armed and QR/UPI ready 2 minutes before opening; note if a pairedConnection leg opens on a different date).
6. For CONFIRMATION or TEST: briefly summarize how Vande Sisters will protect this trip next.`;

async function generateAiWatchdogBriefing(eventContext) {
  if (!GEMINI_API_KEY || geminiDisabledForRun) return '';

  const payload = {
    systemInstruction: {
      parts: [{ text: WATCHDOG_AI_SYSTEM_PROMPT }]
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: JSON.stringify(eventContext) }]
      }
    ],
    generationConfig: {
      temperature: 0.2
    }
  };

  for (const model of WATCHDOG_GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000)
      });

      if (!resp.ok) {
        if ([401, 402, 403].includes(resp.status)) {
          const errBody = await resp.json().catch(() => ({}));
          console.warn(
            `Gemini briefing skipped (HTTP ${resp.status}): ${
              errBody?.error?.message || 'Check GEMINI_API_KEY tier/billing.'
            }`
          );
          geminiDisabledForRun = true;
          return '';
        }
        if ([400, 404, 429, 500, 502, 503, 504].includes(resp.status)) {
          continue;
        }
        return '';
      }

      const data = await resp.json().catch(() => ({}));
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const textParts = parts.filter((p) => !p.thought && typeof p.text === 'string');
      const rawText = (textParts.length > 0 ? textParts : parts)
        .map((p) => p.text || '')
        .join(' ')
        .replace(/[*#_`]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (rawText) {
        return rawText.slice(0, 420);
      }
    } catch (err) {
      console.warn(`Gemini briefing timeout/network error on ${model}: ${err.message}`);
      return '';
    }
  }

  return '';
}

async function buildAiBriefingHtml(eventContext) {
  const briefing = await generateAiWatchdogBriefing(eventContext);
  if (!briefing) return '';
  return `
    <div style="margin:14px 0;padding:12px 14px;border-radius:8px;background-color:#fff7ed;border-left:4px solid #ea580c;color:#1e293b;font-size:13.5px;line-height:1.55;">
      <strong style="display:block;color:#c2410c;font-size:11.5px;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:4px;">Vande Sisters AI Concierge Briefing</strong>
      ${escHtml(briefing)}
    </div>`;
}

async function fetchLiveStatus(trainNo, originDate, fromStation = '') {
  const apiKey = (process.env.RAILRADAR_API_KEY || '').trim();
  if (!apiKey) return { delayMins: null, locationSummary: '' };

  const customBase = (process.env.RAILRADAR_LIVE_URL || '').trim();
  let url;
  if (customBase) {
    if (customBase.includes('{trainNo}')) {
      url = customBase
        .replace('{trainNo}', encodeURIComponent(trainNo))
        .replace('{startDate}', encodeURIComponent(originDate))
        .replace('{date}', encodeURIComponent(originDate));
    } else {
      const sep = customBase.includes('?') ? '&' : '?';
      url = `${customBase}${sep}date=${encodeURIComponent(originDate)}`;
    }
  } else {
    url = `https://api.railradar.in/v1/trains/${encodeURIComponent(trainNo)}/live?date=${encodeURIComponent(originDate)}&haltsOnly=true`;
  }

  let res;
  try {
    res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(15000)
    });
  } catch (err) {
    console.warn(`RailRadar live fetch failed for train ${trainNo} (${originDate}): ${err.message}`);
    return { delayMins: null, locationSummary: '' };
  }

  if (!res.ok) {
    console.warn(`RailRadar live status HTTP ${res.status} for train ${trainNo} (${originDate})`);
    return { delayMins: null, locationSummary: '' };
  }

  const payload = await res.json().catch(() => ({}));
  const inner = payload?.data || payload || {};
  const locationSummary = extractLiveLocationSummary(inner);
  const targetStn = String(fromStation || '').trim().toUpperCase();

  const stops = Array.isArray(inner.route)
    ? inner.route
    : Array.isArray(inner.stops)
    ? inner.stops
    : Array.isArray(inner.liveRoute)
    ? inner.liveRoute
    : [];

  if (targetStn && stops.length > 0) {
    const match = stops.find((s) => {
      const code = String(s?.stationCode || s?.station_code || s?.code || '').trim().toUpperCase();
      return code === targetStn;
    });
    if (match) {
      for (const val of [
        match.departureDelayMinutes,
        match.delayDeparture,
        match.arrivalDelayMinutes,
        match.delayArrival,
        match.delayMinutes,
        match.delay
      ]) {
        const parsed = parseDelayNumber(val);
        if (parsed !== null) return { delayMins: parsed, locationSummary };
      }
    }
  }

  const candidates = [
    inner.delayMinutes,
    inner.delayMins,
    inner.overallDelayMinutes,
    inner.currentDelay,
    inner.delay,
    inner.currentLocation?.delayMinutes,
    inner.currentLocation?.delay,
    inner.liveData?.overallDelayMinutes,
    inner.liveData?.delayMinutes,
    inner.currentStation?.delayMinutes,
    inner.currentStation?.delay
  ];
  for (const val of candidates) {
    const parsed = parseDelayNumber(val);
    if (parsed !== null) return { delayMins: parsed, locationSummary };
  }
  return { delayMins: null, locationSummary };
}

async function readVault() {
  const res = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
    headers: {
      Authorization: `Bearer ${GIST_TOKEN}`,
      Accept: 'application/vnd.github+json'
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`Failed to fetch Gist (${res.status})`);
  const gist = await res.json();
  const raw = gist.files?.[GIST_FILENAME]?.content || '{"trips":[]}';
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed.trips) ? parsed : { trips: [] };
}

async function writeVault(vault) {
  const res = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${GIST_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      files: { [GIST_FILENAME]: { content: JSON.stringify(vault, null, 2) } }
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`Failed to update Gist (${res.status})`);
}

async function run() {
  if (!GIST_ID || !GIST_TOKEN) throw new Error('Missing GIST_ID or GIST_TOKEN.');

  const vault = await readVault();
  const activeCount = vault.trips.filter((t) => t.status === 'active').length;

  if (process.env.SEND_TEST_EMAIL === 'true') {
    const testRecipient = (process.env.TEST_EMAIL || FALLBACK_EMAILS || GMAIL_USER).trim();
    const testAiHtml = await buildAiBriefingHtml({
      alertType: 'TEST',
      activeWatchedTripsCount: activeCount,
      checkedAtIst: `${fmtIST(Date.now())} IST`
    });
    const aiStatusLabel = testAiHtml
      ? 'Connected &amp; Generating Briefings'
      : GEMINI_API_KEY
      ? 'Fallback Mode (Check GEMINI_API_KEY quota/billing — standard alerts active)'
      : 'Optional (Add GEMINI_API_KEY in GitHub Secrets to enable AI briefings)';

    await sendEmail(
      testRecipient,
      '[Vande Sisters] Cloud Watchdog Test Successful',
      `<p>Your automatic Vande Sisters Rail Watchdog is connected and working.</p>
       <ul>
         <li><strong>Secret Gist Vault:</strong> Connected (${activeCount} active trip(s))</li>
         <li><strong>AI Concierge Briefings:</strong> ${aiStatusLabel}</li>
         <li><strong>Checked At:</strong> ${fmtIST(Date.now())} IST</li>
       </ul>
       ${testAiHtml}`
    );
    console.log(`Test email sent successfully to ${testRecipient}.`);
    return;
  }

  const now = Date.now();
  let dirty = false;
  let failedTrips = 0;

  for (const trip of vault.trips) {
    if (trip.status !== 'active') continue;

    try {
      const recipient = (trip.alertEmail || FALLBACK_EMAILS || GMAIL_USER).trim();
      if (!recipient) {
        console.warn(`Skipping trip ${trip.id} (Train ${trip.trainNo}): no alertEmail set.`);
        continue;
      }

      const safeTrainNo = escHtml(trip.trainNo);
      const safeTrainName = escHtml(trip.trainName || '');
      const safeFrom = escHtml(trip.from);
      const safeTo = escHtml(trip.to);
      const safeClass = escHtml(trip.travelClass);

      const boardingDayNum = Number(trip.boardingDayNumber) || 1;
      const isShifted = boardingDayNum > 1;
      const shiftNote = isShifted
        ? `<p style="color:#b45309;"><strong>Date-Shift Notice (Day-${boardingDayNum} Train):</strong> You board at ${safeFrom} on <strong>${fmtDateOnly(trip.boardingDate)}</strong>, so this train starts from its origin on <strong>${fmtDateOnly(trip.originDate)}</strong>. All IRCTC booking windows and live tracking follow ${fmtDateOnly(trip.originDate)}.</p>`
        : '';

      const pairedConnection = findPairedConnection(vault.trips, trip);

      const baseTripAiContext = {
        trainNo: trip.trainNo,
        trainName: trip.trainName || '',
        from: trip.from,
        to: trip.to,
        travelClass: trip.travelClass,
        quota: trip.quota,
        boardingDate: fmtDateOnly(trip.boardingDate),
        boardingTimeIst: `${trip.boardingTime || '00:00'} IST`,
        boardingDayNumber: boardingDayNum,
        trainOriginDate: fmtDateOnly(trip.originDate),
        leaveLeadMins: Number(trip.leaveLeadMins || 45),
        pairedConnection
      };

      const FIRST_ALERT_MAX_MINS = 72;
      const FINAL_ALERT_MAX_MINS = 38;
      const LATE_CRON_GRACE_MINS = -20;

      const arpOpenMs = toISTMs(trip.arpDate, '08:00');
      const arpMinsLeft = (arpOpenMs - now) / 60000;
      const tatkalOpenMs = toISTMs(trip.tatkalDate, trip.tatkalTime);
      const tatkalMinsLeft = (tatkalOpenMs - now) / 60000;
      const tatkalSlot = getTatkalSlotInfo(trip.tatkalTime);

      const inLiveArpWindow =
        trip.quota === 'ARP' &&
        !trip.arpAlertSent &&
        arpMinsLeft <= FIRST_ALERT_MAX_MINS &&
        arpMinsLeft >= LATE_CRON_GRACE_MINS;
      const inLiveTatkalWindow =
        trip.quota === 'TATKAL' &&
        !trip.tatkalAlertSent &&
        tatkalMinsLeft <= FIRST_ALERT_MAX_MINS &&
        tatkalMinsLeft >= LATE_CRON_GRACE_MINS;
      const inLiveBookingWindow = inLiveArpWindow || inLiveTatkalWindow;
      const armedDuringLiveWindow = !trip.confirmationSent && inLiveBookingWindow;
      const combinedArmedBanner = armedDuringLiveWindow
        ? `<p style="margin:0 0 10px;padding:8px 11px;border-radius:6px;background-color:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;font-weight:700;">✓ Cloud Watchdog Armed &amp; Active — jumping straight to your live booking wakeup:</p>`
        : '';

      // 1. 60-Day ARP 2-Stage Reminders (widened 72m..38m & 38m..-20m windows so off-peak & delayed GitHub crons always deliver)
      if (trip.quota === 'ARP' && !trip.arpAlertSent) {
        if (
          !trip.arpAlert1Sent &&
          !trip.arpAlert2Sent &&
          arpMinsLeft <= FIRST_ALERT_MAX_MINS &&
          arpMinsLeft > FINAL_ALERT_MAX_MINS
        ) {
          const minsLeft = Math.max(1, Math.round(arpMinsLeft));
          const aiBriefingHtml = await buildAiBriefingHtml({
            ...baseTripAiContext,
            alertType: 'ARP_FIRST_ALERT',
            minutesUntilArpOpens: minsLeft,
            arpOpenTimeIst: '08:00 IST'
          });

          await sendEmail(
            recipient,
            `[ARP 1st Alert — 07:00 IST] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) opens at 08:00 IST`,
            `${combinedArmedBanner}
             <p><strong>60-Day ARP booking opens in ~${minsLeft} minutes (08:00 IST)!</strong></p>
             ${shiftNote}
             <ul>
               <li><strong>Train:</strong> ${safeTrainNo} ${safeTrainName} (${safeClass})</li>
               <li><strong>Boarding:</strong> ${safeFrom} on ${fmtDateOnly(trip.boardingDate)} (Day ${boardingDayNum})</li>
               <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)}</li>
             </ul>
             ${aiBriefingHtml}
             <p>Get ready now: check your IRCTC login, Aadhaar authentication, and Vande Sisters extension connection. A final reminder will arrive around 07:30 IST.</p>`
          );
          trip.arpAlert1Sent = true;
          trip.confirmationSent = true;
          dirty = true;
        } else if (
          !trip.arpAlert2Sent &&
          arpMinsLeft <= FINAL_ALERT_MAX_MINS &&
          arpMinsLeft >= LATE_CRON_GRACE_MINS
        ) {
          const isAlreadyOpen = arpMinsLeft <= 0;
          const minsLeft = Math.max(1, Math.round(arpMinsLeft));
          const minsAgo = Math.abs(Math.round(arpMinsLeft));
          const aiBriefingHtml = await buildAiBriefingHtml({
            ...baseTripAiContext,
            alertType: 'ARP_FINAL_ALERT',
            minutesUntilArpOpens: isAlreadyOpen ? 0 : minsLeft,
            arpOpenTimeIst: '08:00 IST'
          });

          const subj = isAlreadyOpen
            ? `[ARP OPEN NOW — 08:00 IST] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) booking is live!`
            : `[ARP Final Alert — 07:30 IST] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) opens in ~${minsLeft} mins!`;
          const leadHtml = isAlreadyOpen
            ? `<p><strong>Urgent Wakeup: 60-Day ARP booking opened at 08:00 IST${minsAgo > 0 ? ` (~${minsAgo} min ago)` : ''} — book immediately!</strong></p>`
            : `<p><strong>Final Call: 60-Day ARP booking opens in ~${minsLeft} minutes (08:00 IST)!</strong></p>`;

          await sendEmail(
            recipient,
            subj,
            `${combinedArmedBanner}
             ${leadHtml}
             ${shiftNote}
             <ul>
               <li><strong>Train:</strong> ${safeTrainNo} ${safeTrainName} (${safeClass})</li>
               <li><strong>Boarding:</strong> ${safeFrom} on ${fmtDateOnly(trip.boardingDate)} (Day ${boardingDayNum})</li>
               <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)}</li>
             </ul>
             ${aiBriefingHtml}
             <p>Open Chrome, verify your IRCTC session, and arm Vande Sisters now.</p>`
          );
          trip.arpAlert2Sent = true;
          trip.arpAlertSent = true;
          trip.confirmationSent = true;
          dirty = true;
        }
      }

      // 2. Tatkal 2-Stage Reminders: AC at 09:00 & 09:30 IST (opens 10:00); Sleeper/Non-AC at 10:00 & 10:30 IST (opens 11:00)
      if (trip.quota === 'TATKAL' && !trip.tatkalAlertSent) {
        if (
          !trip.tatkalAlert1Sent &&
          !trip.tatkalAlert2Sent &&
          tatkalMinsLeft <= FIRST_ALERT_MAX_MINS &&
          tatkalMinsLeft > FINAL_ALERT_MAX_MINS
        ) {
          const minsLeft = Math.max(1, Math.round(tatkalMinsLeft));
          const aiBriefingHtml = await buildAiBriefingHtml({
            ...baseTripAiContext,
            alertType: 'TATKAL_FIRST_ALERT',
            tatkalCategory: tatkalSlot.label,
            minutesUntilTatkalOpens: minsLeft,
            tatkalOpenTimeIst: tatkalSlot.openLabel
          });

          await sendEmail(
            recipient,
            `[${tatkalSlot.label} 1st Alert — ${tatkalSlot.firstLabel}] Train ${trip.trainNo} (${trip.travelClass}) opens at ${tatkalSlot.openLabel}`,
            `${combinedArmedBanner}
             <p><strong>${tatkalSlot.label} booking opens in ~${minsLeft} minutes (${tatkalSlot.openLabel})!</strong></p>
             ${shiftNote}
             <ul>
               <li><strong>Train:</strong> ${safeTrainNo} ${safeTrainName} (${safeClass})</li>
               <li><strong>Boarding:</strong> ${safeFrom} on ${fmtDateOnly(trip.boardingDate)} (Day ${boardingDayNum})</li>
               <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)} (Tatkal Date: ${fmtDateOnly(trip.tatkalDate)})</li>
             </ul>
             ${aiBriefingHtml}
             <p>Check your IRCTC account, payment balance, and Vande Sisters form now. A final reminder will arrive around ${tatkalSlot.secondLabel}.</p>`
          );
          trip.tatkalAlert1Sent = true;
          trip.confirmationSent = true;
          dirty = true;
        } else if (
          !trip.tatkalAlert2Sent &&
          tatkalMinsLeft <= FINAL_ALERT_MAX_MINS &&
          tatkalMinsLeft >= LATE_CRON_GRACE_MINS
        ) {
          const isAlreadyOpen = tatkalMinsLeft <= 0;
          const minsLeft = Math.max(1, Math.round(tatkalMinsLeft));
          const minsAgo = Math.abs(Math.round(tatkalMinsLeft));
          const aiBriefingHtml = await buildAiBriefingHtml({
            ...baseTripAiContext,
            alertType: 'TATKAL_FINAL_ALERT',
            tatkalCategory: tatkalSlot.label,
            minutesUntilTatkalOpens: isAlreadyOpen ? 0 : minsLeft,
            tatkalOpenTimeIst: tatkalSlot.openLabel
          });

          const subj = isAlreadyOpen
            ? `[${tatkalSlot.label} OPEN NOW — ${tatkalSlot.openLabel}] Train ${trip.trainNo} (${trip.travelClass}) booking is live!`
            : `[${tatkalSlot.label} Final Alert — ${tatkalSlot.secondLabel}] Train ${trip.trainNo} (${trip.travelClass}) opens in ~${minsLeft} mins!`;
          const leadHtml = isAlreadyOpen
            ? `<p><strong>Urgent Wakeup: ${tatkalSlot.label} booking opened at ${tatkalSlot.openLabel}${minsAgo > 0 ? ` (~${minsAgo} min ago)` : ''} — open IRCTC &amp; Vande Sisters immediately!</strong></p>`
            : `<p><strong>Final Call: ${tatkalSlot.label} opens in ~${minsLeft} minutes (${tatkalSlot.openLabel})!</strong></p>`;

          await sendEmail(
            recipient,
            subj,
            `${combinedArmedBanner}
             ${leadHtml}
             ${shiftNote}
             <ul>
               <li><strong>Train:</strong> ${safeTrainNo} ${safeTrainName} (${safeClass})</li>
               <li><strong>Boarding:</strong> ${safeFrom} on ${fmtDateOnly(trip.boardingDate)} (Day ${boardingDayNum})</li>
               <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)} (Tatkal Date: ${fmtDateOnly(trip.tatkalDate)})</li>
             </ul>
             ${aiBriefingHtml}
             <p>Open Vande Sisters and log in to IRCTC now so you are ready for ${tatkalSlot.openLabel}.</p>`
          );
          trip.tatkalAlert2Sent = true;
          trip.tatkalAlertSent = true;
          trip.confirmationSent = true;
          dirty = true;
        }
      }

      // 0. One-Time "Alert Armed" Confirmation Email (runs whenever no live reminder already confirmed the trip on this tick)
      if (!trip.confirmationSent) {
        let scheduleSummary = `<li><strong>Alert Type:</strong> Travel-Day Delay &amp; Leave-Home Monitor (starts ${fmtDateOnly(trip.originDate)})</li>`;
        if (trip.quota === 'ARP') {
          scheduleSummary =
            arpMinsLeft < LATE_CRON_GRACE_MINS
              ? `<li><strong>Alert Type:</strong> 60-Day ARP window (${fmtDateOnly(trip.arpDate)} 08:00 IST) already opened — monitoring Travel-Day Delays</li>`
              : `
              <li><strong>Alert Type:</strong> 60-Day ARP Booking + Travel-Day Delay</li>
              <li><strong>ARP Booking Opens:</strong> ${fmtDateOnly(trip.arpDate)} at 08:00 IST</li>
              <li><strong>1st Email Alert:</strong> ${fmtDateOnly(trip.arpDate)} around 07:00 IST</li>
              <li><strong>2nd Email Alert:</strong> ${fmtDateOnly(trip.arpDate)} around 07:30 IST</li>`;
        } else if (trip.quota === 'TATKAL') {
          scheduleSummary =
            tatkalMinsLeft < LATE_CRON_GRACE_MINS
              ? `<li><strong>Alert Type:</strong> ${tatkalSlot.label} window (${fmtDateOnly(trip.tatkalDate)} ${tatkalSlot.openLabel}) already opened — monitoring Travel-Day Delays</li>`
              : `
              <li><strong>Alert Type:</strong> ${tatkalSlot.label} Booking + Travel-Day Delay</li>
              <li><strong>Tatkal Booking Opens:</strong> ${fmtDateOnly(trip.tatkalDate)} at ${tatkalSlot.openLabel}</li>
              <li><strong>1st Email Alert:</strong> ${fmtDateOnly(trip.tatkalDate)} around ${tatkalSlot.firstLabel}</li>
              <li><strong>2nd Email Alert:</strong> ${fmtDateOnly(trip.tatkalDate)} around ${tatkalSlot.secondLabel}</li>`;
        }

        const aiBriefingHtml = await buildAiBriefingHtml({
          ...baseTripAiContext,
          alertType: 'CONFIRMATION',
          arpOpensOn: trip.quota === 'ARP' ? `${fmtDateOnly(trip.arpDate)} 08:00 IST` : null,
          tatkalOpensOn:
            trip.quota === 'TATKAL'
              ? `${fmtDateOnly(trip.tatkalDate)} ${tatkalSlot.openLabel}`
              : null
        });

        await sendEmail(
          recipient,
          `[Alert Armed] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) · ${trip.quota} Watchdog Active`,
          `<p><strong>Your Vande Sisters Cloud Watchdog alert is confirmed and active.</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${safeTrainNo} ${safeTrainName} (${safeClass})</li>
             <li><strong>Route &amp; Boarding:</strong> ${safeFrom} → ${safeTo} on ${fmtDateOnly(trip.boardingDate)} (${escHtml(trip.boardingTime || '00:00')} IST)</li>
             <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)}</li>
             ${scheduleSummary}
           </ul>
           ${aiBriefingHtml}
           <p>You can disarm this alert anytime from the Active Cloud Alerts panel on Vande Sisters.</p>`
        );
        trip.confirmationSent = true;
        dirty = true;
      }

      // 3. Travel-Day Delay Watchdog (sleeps until originDate; extends cutoff if train is delayed)
      const originWakeMs = toISTMs(trip.originDate, '00:00');
      const boardingMs = toISTMs(trip.boardingDate, trip.boardingTime);
      const lastAlerted = Number(trip.lastAlertedDelayMins || 0);
      const effectiveBoardingMs = boardingMs + Math.min(Math.max(0, lastAlerted), 960) * 60000;
      const cutoffMs = effectiveBoardingMs + 2 * 3600000;

      if (now > cutoffMs) {
        trip.status = 'completed';
        dirty = true;
        continue;
      }

      if (now >= originWakeMs && now <= cutoffMs) {
        const { delayMins, locationSummary } = await fetchLiveStatus(
          trip.trainNo,
          trip.originDate,
          trip.from
        );
        if (delayMins !== null) {
          const significantJump =
            delayMins >= 20 && (lastAlerted === 0 || Math.abs(delayMins - lastAlerted) >= 15);
          const recovered = lastAlerted >= 20 && delayMins < 10;

          if (significantJump || recovered) {
            const revisedDepMs = boardingMs + delayMins * 60000;
            const leaveHomeMs = revisedDepMs - (trip.leaveLeadMins || 45) * 60000;

            const aiBriefingHtml = await buildAiBriefingHtml({
              ...baseTripAiContext,
              alertType: recovered ? 'DELAY_RECOVERED' : 'DELAY_ALERT',
              currentDelayMins: delayMins,
              previousDelayMins: lastAlerted,
              currentTrainLocation: locationSummary || null,
              revisedDepartureAtFromIst: `${fmtIST(revisedDepMs)} IST`,
              suggestedLeaveHomeIst: `${fmtIST(leaveHomeMs)} IST`
            });

            const locationBullet = locationSummary
              ? `<li><strong>Last Reported Position:</strong> ${escHtml(locationSummary)}</li>`
              : '';

            await sendEmail(
              recipient,
              recovered
                ? `[On Time] Train ${trip.trainNo} recovered delay`
                : `[Delay Alert] Train ${trip.trainNo} running ${delayMins} min late`,
              `<p><strong>Live status for Train ${safeTrainNo} (originated ${fmtDateOnly(trip.originDate)}):</strong></p>
               <ul>
                 <li><strong>Current Delay:</strong> ${delayMins} minutes</li>
                 ${locationBullet}
                 <li><strong>Revised Departure at ${safeFrom}:</strong> ${fmtIST(revisedDepMs)} IST</li>
                 <li><strong>Suggested Time to Leave Home:</strong> ${fmtIST(leaveHomeMs)} IST</li>
               </ul>
               ${aiBriefingHtml}`
            );
            trip.lastAlertedDelayMins = delayMins;
            dirty = true;
          }
        }
      }
    } catch (tripErr) {
      failedTrips++;
      console.error(`Error processing trip ${trip.id} (Train ${trip.trainNo}):`, tripErr);
    }
  }

  if (dirty) {
    await writeVault(vault);
  }

  console.log(`Watchdog complete. Active trips checked: ${activeCount}, failures: ${failedTrips}`);
  if (failedTrips > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
import nodemailer from 'nodemailer';

const GIST_ID = (process.env.GIST_ID || '').trim();
const GIST_TOKEN = (process.env.GIST_TOKEN || '').trim();
const GMAIL_USER = (process.env.GMAIL_USER || '').trim();
const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || '').trim();
const FALLBACK_EMAILS = (process.env.FAMILY_ALERT_EMAILS || '').trim();
const GIST_FILENAME = 'vande-trips.json';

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
    hour12: true
  }).format(new Date(ms));
}

function htmlToPlainText(html) {
  return String(html || '')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|ul|li|div|br)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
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
    from: `"Vande Sister Rail Agent" <${GMAIL_USER}>`,
    to,
    subject,
    text: htmlToPlainText(html),
    html
  });
}

async function fetchLiveDelayMins(trainNo, originDate, fromStation = '') {
  const apiKey = (process.env.RAILRADAR_API_KEY || '').trim();
  if (!apiKey) return null;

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

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json'
    }
  });
  if (!res.ok) {
    console.warn(`RailRadar live status HTTP ${res.status} for train ${trainNo} (${originDate})`);
    return null;
  }

  const payload = await res.json().catch(() => ({}));
  const inner = payload?.data || payload || {};
  const targetStn = String(fromStation || '').trim().toUpperCase();

  // 1. Prefer delay at the user's boarding station if present in the live route array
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
        const n = Number(val);
        if (Number.isFinite(n)) return Math.max(0, Math.round(n));
      }
    }
  }

  // 2. Fall back to the train's current overall delay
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
    const n = Number(val);
    if (Number.isFinite(n)) return Math.max(0, Math.round(n));
  }
  return null;
}

async function readVault() {
  const res = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
    headers: {
      Authorization: `Bearer ${GIST_TOKEN}`,
      Accept: 'application/vnd.github+json'
    }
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
    })
  });
  if (!res.ok) throw new Error(`Failed to update Gist (${res.status})`);
}

async function run() {
  if (!GIST_ID || !GIST_TOKEN) throw new Error('Missing GIST_ID or GIST_TOKEN.');

  const vault = await readVault();
  const activeCount = vault.trips.filter((t) => t.status === 'active').length;

  if (process.env.SEND_TEST_EMAIL === 'true') {
    const testRecipient = (process.env.TEST_EMAIL || FALLBACK_EMAILS || GMAIL_USER).trim();
    await sendEmail(
      testRecipient,
      '[Vande Sister] Cloud Watchdog Test Successful',
      `<p>Your automatic Vande Sister Rail Watchdog is connected and working.</p>
       <ul>
         <li><strong>Secret Gist Vault:</strong> Connected (${activeCount} active trip(s))</li>
         <li><strong>Checked At:</strong> ${fmtIST(Date.now())} IST</li>
       </ul>`
    );
    console.log(`Test email sent successfully to ${testRecipient}.`);
    return;
  }

  const now = Date.now();
  let dirty = false;

  for (const trip of vault.trips) {
    if (trip.status !== 'active') continue;

    const recipient = (trip.alertEmail || FALLBACK_EMAILS).trim();
    if (!recipient) {
      console.warn(`Skipping trip ${trip.id} (Train ${trip.trainNo}): no alertEmail set.`);
      continue;
    }

    const isShifted = Number(trip.boardingDayNumber) > 1;
    const shiftNote = isShifted
      ? `<p style="color:#b45309;"><strong>Date-Shift Notice (Day-${trip.boardingDayNumber} Train):</strong> You board at ${trip.from} on <strong>${trip.boardingDate}</strong>, so this train starts from its origin on <strong>${trip.originDate}</strong>. All IRCTC booking windows and live tracking follow ${trip.originDate}.</p>`
      : '';

    // 1. 60-Day ARP Reminder (within 30 mins before 08:00 IST on originDate - 60 days)
    if (trip.quota === 'ARP' && !trip.arpAlertSent) {
      const arpOpenMs = toISTMs(trip.arpDate, '08:00');
      const minsLeft = (arpOpenMs - now) / 60000;
      if (minsLeft > 0 && minsLeft <= 30) {
        await sendEmail(
          recipient,
          `[ARP Alert] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) opens at 8:00 AM IST`,
          `<p><strong>60-Day ARP booking opens in ~${Math.round(minsLeft)} minutes!</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${trip.trainNo} ${trip.trainName} (${trip.travelClass})</li>
             <li><strong>Boarding:</strong> ${trip.from} on ${trip.boardingDate} (Day ${trip.boardingDayNumber})</li>
             <li><strong>Train Origin Date:</strong> ${trip.originDate}</li>
           </ul>
           <p>Open Chrome, verify your IRCTC login session, and confirm Vande Sister shows Extension Connected.</p>`
        );
        trip.arpAlertSent = true;
        dirty = true;
      }
    }

    // 2. Tatkal Reminder (within 30 mins before 10:00/11:00 IST on originDate - 1 day)
    if (trip.quota === 'TATKAL' && !trip.tatkalAlertSent) {
      const tatkalOpenMs = toISTMs(trip.tatkalDate, trip.tatkalTime);
      const minsLeft = (tatkalOpenMs - now) / 60000;
      if (minsLeft > 0 && minsLeft <= 30) {
        await sendEmail(
          recipient,
          `[Tatkal Alert] Train ${trip.trainNo} (${trip.travelClass}) opens at ${trip.tatkalTime} IST`,
          `<p><strong>Tatkal opens in ~${Math.round(minsLeft)} minutes!</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${trip.trainNo} ${trip.trainName} (${trip.travelClass})</li>
             <li><strong>Boarding:</strong> ${trip.from} on ${trip.boardingDate} (Day ${trip.boardingDayNumber})</li>
             <li><strong>Train Origin Date:</strong> ${trip.originDate} (Tatkal date: ${trip.tatkalDate})</li>
           </ul>
           <p>Open Vande Sister and log in to IRCTC now so you are ready before the window opens.</p>`
        );
        trip.tatkalAlertSent = true;
        dirty = true;
      }
    }

    // 3. Travel-Day Delay Watchdog (sleeps until originDate)
    const originWakeMs = toISTMs(trip.originDate, '00:00');
    const boardingMs = toISTMs(trip.boardingDate, trip.boardingTime);

    if (now > boardingMs + 2 * 3600000) {
      trip.status = 'completed';
      dirty = true;
      continue;
    }

    if (now >= originWakeMs && now <= boardingMs + 2 * 3600000) {
      const delayMins = await fetchLiveDelayMins(trip.trainNo, trip.originDate, trip.from);
      if (delayMins !== null) {
        const lastAlerted = Number(trip.lastAlertedDelayMins || 0);
        const significantJump =
          delayMins >= 20 && (lastAlerted === 0 || Math.abs(delayMins - lastAlerted) >= 15);
        const recovered = lastAlerted >= 20 && delayMins < 10;

        if (significantJump || recovered) {
          const revisedDepMs = boardingMs + delayMins * 60000;
          const leaveHomeMs = revisedDepMs - (trip.leaveLeadMins || 45) * 60000;

          await sendEmail(
            recipient,
            recovered
              ? `[On Time] Train ${trip.trainNo} recovered delay`
              : `[Delay Alert] Train ${trip.trainNo} running ${delayMins} min late`,
            `<p><strong>Live status for Train ${trip.trainNo} (originated ${trip.originDate}):</strong></p>
             <ul>
               <li><strong>Current Delay:</strong> ${delayMins} minutes</li>
               <li><strong>Revised Departure at ${trip.from}:</strong> ${fmtIST(revisedDepMs)}</li>
               <li><strong>Suggested Time to Leave Home:</strong> ${fmtIST(leaveHomeMs)}</li>
             </ul>`
          );
          trip.lastAlertedDelayMins = delayMins;
          dirty = true;
        }
      }
    }
  }

  if (dirty) {
    await writeVault(vault);
  }

  console.log(`Watchdog complete. Active trips checked: ${activeCount}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
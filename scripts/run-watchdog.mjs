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
      openLabel: '10:00 AM IST',
      firstLabel: '09:00 AM IST',
      secondLabel: '09:30 AM IST'
    };
  }
  return {
    label: 'Tatkal Sleeper / Non-AC',
    openLabel: '11:00 AM IST',
    firstLabel: '10:00 AM IST',
    secondLabel: '10:30 AM IST'
  };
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
      ? `<p style="color:#b45309;"><strong>Date-Shift Notice (Day-${trip.boardingDayNumber} Train):</strong> You board at ${trip.from} on <strong>${fmtDateOnly(trip.boardingDate)}</strong>, so this train starts from its origin on <strong>${fmtDateOnly(trip.originDate)}</strong>. All IRCTC booking windows and live tracking follow ${fmtDateOnly(trip.originDate)}.</p>`
      : '';

    const arpOpenMs = toISTMs(trip.arpDate, '08:00');
    const arpMinsLeft = (arpOpenMs - now) / 60000;
    const tatkalOpenMs = toISTMs(trip.tatkalDate, trip.tatkalTime);
    const tatkalMinsLeft = (tatkalOpenMs - now) / 60000;
    const tatkalSlot = getTatkalSlotInfo(trip.tatkalTime);

    const inLiveBookingWindow =
      (trip.quota === 'ARP' && arpMinsLeft > 0 && arpMinsLeft <= 62) ||
      (trip.quota === 'TATKAL' && tatkalMinsLeft > 0 && tatkalMinsLeft <= 62);

    // 0. One-Time "Alert Armed" Confirmation Email (proves email & vault work immediately)
    if (!trip.confirmationSent) {
      if (inLiveBookingWindow) {
        // Already inside the actual booking alert window — skip confirmation to avoid double email
        trip.confirmationSent = true;
        dirty = true;
      } else {
        let scheduleSummary = `<li><strong>Alert Type:</strong> Travel-Day Delay &amp; Leave-Home Monitor (starts ${fmtDateOnly(trip.originDate)})</li>`;
        if (trip.quota === 'ARP') {
          scheduleSummary = `
            <li><strong>Alert Type:</strong> 60-Day ARP Booking + Travel-Day Delay</li>
            <li><strong>ARP Booking Opens:</strong> ${fmtDateOnly(trip.arpDate)} at 08:00 AM IST</li>
            <li><strong>1st Email Alert:</strong> ${fmtDateOnly(trip.arpDate)} at 07:00 AM IST</li>
            <li><strong>2nd Email Alert:</strong> ${fmtDateOnly(trip.arpDate)} at 07:30 AM IST</li>`;
        } else if (trip.quota === 'TATKAL') {
          scheduleSummary = `
            <li><strong>Alert Type:</strong> ${tatkalSlot.label} Booking + Travel-Day Delay</li>
            <li><strong>Tatkal Booking Opens:</strong> ${fmtDateOnly(trip.tatkalDate)} at ${tatkalSlot.openLabel}</li>
            <li><strong>1st Email Alert:</strong> ${fmtDateOnly(trip.tatkalDate)} at ${tatkalSlot.firstLabel}</li>
            <li><strong>2nd Email Alert:</strong> ${fmtDateOnly(trip.tatkalDate)} at ${tatkalSlot.secondLabel}</li>`;
        }

        await sendEmail(
          recipient,
          `[Alert Armed] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) · ${trip.quota} Watchdog Active`,
          `<p><strong>Your Vande Sister Cloud Watchdog alert is confirmed and active.</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${trip.trainNo} ${trip.trainName || ''} (${trip.travelClass})</li>
             <li><strong>Route &amp; Boarding:</strong> ${trip.from} → ${trip.to} on ${fmtDateOnly(trip.boardingDate)} (${trip.boardingTime || '08:00'} IST)</li>
             <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)}</li>
             ${scheduleSummary}
           </ul>
           <p>You can disarm this alert anytime from the Active Cloud Alerts panel on Vande Sister.</p>`
        );
        trip.confirmationSent = true;
        dirty = true;
      }
    }

    // 1. 60-Day ARP 2-Stage Reminders: 1st at 07:00 AM IST, 2nd at 07:30 AM IST (opens 08:00 AM IST)
    if (trip.quota === 'ARP' && !trip.arpAlertSent) {
      if (!trip.arpAlert1Sent && arpMinsLeft <= 62 && arpMinsLeft > 32) {
        await sendEmail(
          recipient,
          `[ARP 1st Alert — 7:00 AM] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) opens at 8:00 AM IST`,
          `<p><strong>60-Day ARP booking opens in ~${Math.round(arpMinsLeft)} minutes (08:00 AM IST)!</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${trip.trainNo} ${trip.trainName || ''} (${trip.travelClass})</li>
             <li><strong>Boarding:</strong> ${trip.from} on ${fmtDateOnly(trip.boardingDate)} (Day ${trip.boardingDayNumber})</li>
             <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)}</li>
           </ul>
           <p>Get ready now: check your IRCTC login, Aadhaar authentication, and Vande Sister extension connection. A final reminder will arrive at 7:30 AM IST.</p>`
        );
        trip.arpAlert1Sent = true;
        dirty = true;
      } else if (!trip.arpAlert2Sent && arpMinsLeft <= 32 && arpMinsLeft > 0) {
        await sendEmail(
          recipient,
          `[ARP Final Alert — 7:30 AM] Train ${trip.trainNo} (${trip.from} -> ${trip.to}) opens in ~${Math.round(arpMinsLeft)} mins!`,
          `<p><strong>Final Call: 60-Day ARP booking opens in ~${Math.round(arpMinsLeft)} minutes (08:00 AM IST)!</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${trip.trainNo} ${trip.trainName || ''} (${trip.travelClass})</li>
             <li><strong>Boarding:</strong> ${trip.from} on ${fmtDateOnly(trip.boardingDate)} (Day ${trip.boardingDayNumber})</li>
             <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)}</li>
           </ul>
           <p>Open Chrome, verify your IRCTC session, and arm Vande Sister now so you are ready for 08:00 AM sharp.</p>`
        );
        trip.arpAlert2Sent = true;
        trip.arpAlertSent = true;
        dirty = true;
      }
    }

    // 2. Tatkal 2-Stage Reminders: AC at 09:00 & 09:30 AM IST; Sleeper/Non-AC at 10:00 & 10:30 AM IST
    if (trip.quota === 'TATKAL' && !trip.tatkalAlertSent) {
      if (!trip.tatkalAlert1Sent && tatkalMinsLeft <= 62 && tatkalMinsLeft > 32) {
        await sendEmail(
          recipient,
          `[${tatkalSlot.label} 1st Alert — ${tatkalSlot.firstLabel}] Train ${trip.trainNo} (${trip.travelClass}) opens at ${tatkalSlot.openLabel}`,
          `<p><strong>${tatkalSlot.label} booking opens in ~${Math.round(tatkalMinsLeft)} minutes (${tatkalSlot.openLabel})!</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${trip.trainNo} ${trip.trainName || ''} (${trip.travelClass})</li>
             <li><strong>Boarding:</strong> ${trip.from} on ${fmtDateOnly(trip.boardingDate)} (Day ${trip.boardingDayNumber})</li>
             <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)} (Tatkal Date: ${fmtDateOnly(trip.tatkalDate)})</li>
           </ul>
           <p>Check your IRCTC account, payment balance, and Vande Sister form now. A final reminder will arrive at ${tatkalSlot.secondLabel}.</p>`
        );
        trip.tatkalAlert1Sent = true;
        dirty = true;
      } else if (!trip.tatkalAlert2Sent && tatkalMinsLeft <= 32 && tatkalMinsLeft > 0) {
        await sendEmail(
          recipient,
          `[${tatkalSlot.label} Final Alert — ${tatkalSlot.secondLabel}] Train ${trip.trainNo} (${trip.travelClass}) opens in ~${Math.round(tatkalMinsLeft)} mins!`,
          `<p><strong>Final Call: ${tatkalSlot.label} opens in ~${Math.round(tatkalMinsLeft)} minutes (${tatkalSlot.openLabel})!</strong></p>
           ${shiftNote}
           <ul>
             <li><strong>Train:</strong> ${trip.trainNo} ${trip.trainName || ''} (${trip.travelClass})</li>
             <li><strong>Boarding:</strong> ${trip.from} on ${fmtDateOnly(trip.boardingDate)} (Day ${trip.boardingDayNumber})</li>
             <li><strong>Train Origin Date:</strong> ${fmtDateOnly(trip.originDate)} (Tatkal Date: ${fmtDateOnly(trip.tatkalDate)})</li>
           </ul>
           <p>Open Vande Sister and log in to IRCTC now so you are ready before ${tatkalSlot.openLabel}.</p>`
        );
        trip.tatkalAlert2Sent = true;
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
            `<p><strong>Live status for Train ${trip.trainNo} (originated ${fmtDateOnly(trip.originDate)}):</strong></p>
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
(function initVandeWatchdogUI() {
  const WATCHDOG_EMAIL_STORAGE = 'vande_watchdog_email_v31';
  const FAMILY_PASSCODE_STORAGE = 'vande_family_passcode_v31';
  const AC_CLASSES = new Set(['1A', '2A', '3A', '3E', 'CC', 'EC', 'EV']);
  const IS_LOCAL_DEV =
    window.location.protocol === 'file:' ||
    ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

  let selectedTrainMeta = {
    trainNumber: '',
    trainName: '',
    depTime: '',
    boardingDayNumber: 1
  };
  let activeCloudTrips = [];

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

  function computeDualDate(boardingIso, boardingDayNumber, travelClass) {
    const dayNum = Math.max(1, Number(boardingDayNumber) || 1);
    const originDate = addDaysISO(boardingIso, -(dayNum - 1));
    const cls = String(travelClass || '3A').toUpperCase();
    const isAC = AC_CLASSES.has(cls);
    return {
      boardingDate: boardingIso,
      boardingDayNumber: dayNum,
      isShifted: dayNum > 1,
      originDate,
      arpDate: addDaysISO(originDate, -60),
      tatkalDate: addDaysISO(originDate, -1),
      tatkalTime: isAC ? '10:00' : '11:00'
    };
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
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin-top: 8px;
        font-family: var(--font-mono);
        font-size: 11px;
      }
      @media (max-width: 520px) { .wd-dual-grid { grid-template-columns: 1fr; } }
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
        max-height: 190px;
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
        margin-top: 2px;
        font-size: 11px;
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
          <label for="wdBoardingTimeInput">Dep. Time (IST)</label>
          <input id="wdBoardingTimeInput" type="time" value="08:00" />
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

      <div id="wdDualDateBox" class="wd-dual-box">Select a journey date to calculate exact ARP &amp; Tatkal windows.</div>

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
            <option value="AUTO">Auto (from Quota/Mode)</option>
            <option value="ARP">60-Day ARP + Delay</option>
            <option value="TATKAL">Tatkal + Delay</option>
            <option value="BOOKED">Booked (Delay Only)</option>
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

    ['dateInput', 'classSelect', 'quotaSelect', 'modeSelect', 'fromInput', 'trainInput', 'wdBoardingDaySelect'].forEach(
      (id) => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('input', renderDualDateCard);
          el.addEventListener('change', renderDualDateCard);
        }
      }
    );

    document.getElementById('wdArmCloudBtn').addEventListener('click', armCurrentFormTrip);
    document.getElementById('wdRefreshBtn').addEventListener('click', () => refreshCloudTrips(true));

    renderDualDateCard();
    refreshCloudTrips(false);
  }

  function renderDualDateCard() {
    const box = document.getElementById('wdDualDateBox');
    if (!box) return;

    const dateEl = document.getElementById('dateInput');
    const classEl = document.getElementById('classSelect');
    const fromEl = document.getElementById('fromInput');
    const dayEl = document.getElementById('wdBoardingDaySelect');

    const boardingIso = (dateEl && dateEl.value) || '';
    const travelClass = (classEl && classEl.value) || '3A';
    const fromCode = ((fromEl && fromEl.value) || 'your station').trim().toUpperCase() || 'your station';
    const dayNum = Number((dayEl && dayEl.value) || 1);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(boardingIso)) {
      box.className = 'wd-dual-box';
      box.textContent = 'Select a journey date to calculate exact IRCTC 60-Day ARP & Tatkal windows.';
      return;
    }

    const d = computeDualDate(boardingIso, dayNum, travelClass);
    box.className = d.isShifted ? 'wd-dual-box shifted' : 'wd-dual-box';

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

    box.innerHTML = `
      ${headerHtml}
      <div class="wd-dual-grid">
        <div class="wd-dual-pill"><strong>60-Day ARP</strong>${formatPrettyISO(d.arpDate)} · 08:00 IST</div>
        <div class="wd-dual-pill"><strong>Tatkal (${travelClass})</strong>${formatPrettyISO(d.tatkalDate)} · ${d.tatkalTime} IST</div>
      </div>
    `;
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

  async function armCurrentFormTrip() {
    const email = resolveAlertEmailOrPrompt();
    if (!email) return;

    const trainNo = (document.getElementById('trainInput')?.value || '').trim();
    const from = (document.getElementById('fromInput')?.value || '').trim().toUpperCase();
    const to = (document.getElementById('toInput')?.value || '').trim().toUpperCase();
    const boardingDate = (document.getElementById('dateInput')?.value || '').trim();
    const travelClass = (document.getElementById('classSelect')?.value || '3A').toUpperCase();
    const formQuota = (document.getElementById('quotaSelect')?.value || 'GENERAL').toUpperCase();
    const formMode = (document.getElementById('modeSelect')?.value || 'NORMAL').toUpperCase();
    const alertType = document.getElementById('wdAlertTypeSelect')?.value || 'AUTO';

    let quota = alertType;
    if (quota === 'AUTO') {
      if (formQuota.includes('TATKAL')) quota = 'TATKAL';
      else if (formMode === 'ARP') quota = 'ARP';
      else quota = 'BOOKED';
    }

    if (!trainNo || !from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(boardingDate)) {
      if (typeof showToast === 'function') showToast('Fill From, To, Journey Date, and Train No. before arming Cloud Watchdog.', true);
      return;
    }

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
        boardingTime: (document.getElementById('wdBoardingTimeInput')?.value || '08:00').trim(),
        boardingDayNumber: Number(document.getElementById('wdBoardingDaySelect')?.value || 1),
        leaveLeadMins: Number(document.getElementById('wdLeadMinsSelect')?.value || 45)
      });

      if (typeof showToast === 'function') {
        showToast(`Cloud Watchdog armed for ${trip.trainNo} (${trip.quota}) → ${trip.alertEmail}`);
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

    const formQuota = (document.getElementById('quotaSelect')?.value || 'GENERAL').toUpperCase();
    const formMode = (document.getElementById('modeSelect')?.value || 'NORMAL').toUpperCase();
    const inferredQuota =
      opts.quota ||
      (formQuota.includes('TATKAL') ? 'TATKAL' : formMode === 'ARP' ? 'ARP' : 'TATKAL');

    const trip = await postWatchdogTrip({
      trainNo: opts.trainNumber,
      trainName: opts.trainName || '',
      from: opts.fromStation,
      to: opts.toStation,
      travelClass: opts.travelClass || document.getElementById('classSelect')?.value || '3A',
      quota: inferredQuota,
      alertEmail: email,
      boardingDate: opts.boardingDate,
      boardingTime: opts.depTime && opts.depTime !== '--:--' ? opts.depTime : '08:00',
      boardingDayNumber: Number(opts.boardingDayNumber) || 1,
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
      const windowNote =
        t.quota === 'ARP'
          ? `ARP: ${t.arpDate} 08:00 IST`
          : t.quota === 'TATKAL'
          ? `Tatkal: ${t.tatkalDate} ${t.tatkalTime} IST`
          : `Delay Watch: ${t.originDate}`;

      info.innerHTML = `
        <div class="wd-trip-title">${t.trainNo} · ${t.from} → ${t.to} (${t.travelClass} · ${t.quota})${shiftTag}</div>
        <div class="wd-trip-sub">Board ${t.boardingDate} ${t.boardingTime || ''} · ${windowNote} · ✉ ${t.alertEmail || 'default'}</div>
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
    } catch (err) {
      if (showErrorToast && typeof showToast === 'function') showToast(err.message, true);
    }
  }

  function setSelectedTrainMeta(meta) {
    selectedTrainMeta = {
      trainNumber: String(meta?.trainNumber || ''),
      trainName: String(meta?.trainName || ''),
      depTime: String(meta?.depTime || ''),
      boardingDayNumber: Math.max(1, Number(meta?.boardingDayNumber) || 1)
    };

    const daySel = document.getElementById('wdBoardingDaySelect');
    const timeInp = document.getElementById('wdBoardingTimeInput');
    if (daySel) daySel.value = String(Math.min(4, selectedTrainMeta.boardingDayNumber));
    if (timeInp && /^\d{2}:\d{2}$/.test(selectedTrainMeta.depTime)) {
      timeInp.value = selectedTrainMeta.depTime;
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
      unlockBtn.addEventListener('click', () => setTimeout(() => refreshCloudTrips(false), 1200));
    }
  }, 600);
})();
(function initVandeFeedbackAndBookingSync() {
  const FAMILY_PASSCODE_STORAGE = 'vande_family_passcode_v31';
  let lastSyncedToken = '';
  let fallbackSendingKey = '';

  function getPasscode() {
    return (localStorage.getItem(FAMILY_PASSCODE_STORAGE) || '').trim();
  }

  function syncNotifyAuthToExtension() {
    if (window.location.protocol === 'file:') return;
    const passcode = getPasscode();
    if (!passcode) return;
    const token = `${window.location.origin}|${passcode}`;
    if (token === lastSyncedToken) return;
    lastSyncedToken = token;

    window.postMessage(
      {
        source: 'VANDE_WEB_31',
        action: 'SYNC_NOTIFY_AUTH',
        apiOrigin: window.location.origin,
        familyPasscode: passcode
      },
      window.location.origin
    );
  }

  async function sendPendingBookingAlertFallback(pending) {
    if (!pending || typeof pending !== 'object') return;
    const passcode = getPasscode();
    if (!passcode) return;

    const key = pending.dedupeKey || pending.pnr || `${pending.trainNumber}|${pending.travelDate}`;
    if (!key || fallbackSendingKey === key) return;
    fallbackSendingKey = key;

    try {
      const resp = await fetch('/api/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-family-passcode': passcode
        },
        body: JSON.stringify({
          kind: 'booking_success',
          ...pending
        })
      });

      if (resp.ok) {
        window.postMessage(
          {
            source: 'VANDE_WEB_31',
            action: 'ACK_BOOKING_ALERT',
            dedupeKey: key
          },
          window.location.origin
        );
        if (typeof showToast === 'function') {
          showToast(`Ticket booked alert sent${pending.pnr ? ` (PNR ${pending.pnr})` : ''}!`);
        }
      }
    } catch (_) {
    } finally {
      setTimeout(() => {
        if (fallbackSendingKey === key) fallbackSendingKey = '';
      }, 4000);
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;
    if (event.data.type !== 'STATE_SYNC') return;

    syncNotifyAuthToExtension();
    const payload = event.data.payload || {};
    if (payload.pendingBookingAlert) {
      sendPendingBookingAlertFallback(payload.pendingBookingAlert);
    }
  });

  function injectFeedbackStyles() {
    if (document.getElementById('vandeFbStyles')) return;
    const style = document.createElement('style');
    style.id = 'vandeFbStyles';
    style.textContent = `
      .vande-fb-trigger {
        position: fixed;
        right: 22px;
        bottom: 22px;
        z-index: 9990;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 42px;
        padding: 0 16px;
        border-radius: 999px;
        border: 1px solid rgba(96, 165, 250, 0.45);
        background: linear-gradient(135deg, rgba(15, 34, 72, 0.94) 0%, rgba(15, 23, 42, 0.96) 100%);
        color: #f8fafc;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        box-shadow: 0 12px 28px -8px rgba(2, 6, 23, 0.75);
        transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
      }
      .vande-fb-trigger:hover {
        transform: translateY(-2px);
        border-color: rgba(251, 146, 60, 0.7);
        box-shadow: 0 16px 32px -8px rgba(2, 6, 23, 0.85);
      }
      .vande-fb-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9999;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: rgba(2, 6, 23, 0.72);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
      }
      .vande-fb-backdrop.open { display: flex; }
      .vande-fb-modal {
        width: 100%;
        max-width: 440px;
        padding: 22px;
        border-radius: 18px;
        background: linear-gradient(155deg, rgba(15, 23, 42, 0.97) 0%, rgba(11, 24, 52, 0.97) 100%);
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: 0 24px 60px -16px rgba(2, 6, 23, 0.9);
        color: #f8fafc;
        animation: vandeFbIn 0.18s ease-out;
      }
      @keyframes vandeFbIn {
        from { opacity: 0; transform: translateY(10px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .vande-fb-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 14px;
      }
      .vande-fb-title { margin: 0; font-size: 16px; font-weight: 800; color: #ffffff; }
      .vande-fb-sub { margin: 2px 0 0; font-size: 12px; color: #94a3b8; }
      .vande-fb-close {
        width: 32px;
        height: 32px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(30, 41, 59, 0.7);
        color: #cbd5e1;
        cursor: pointer;
      }
      .vande-fb-close:hover { color: #ffffff; border-color: rgba(248, 250, 252, 0.4); }
      .vande-fb-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
      .vande-fb-field label {
        font-size: 11.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #cbd5e1;
      }
      .vande-fb-field input,
      .vande-fb-field select,
      .vande-fb-field textarea {
        width: 100%;
        box-sizing: border-box;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(15, 23, 42, 0.85);
        color: #f8fafc;
        font-family: inherit;
        font-size: 13px;
        outline: none;
      }
      .vande-fb-field input:focus,
      .vande-fb-field select:focus,
      .vande-fb-field textarea:focus { border-color: rgba(96, 165, 250, 0.75); }
      .vande-fb-field textarea { min-height: 96px; resize: vertical; }
      .vande-fb-status {
        display: none;
        margin-bottom: 12px;
        padding: 10px 12px;
        border-radius: 10px;
        font-size: 12.5px;
        line-height: 1.45;
      }
      .vande-fb-status.success {
        display: block;
        background: rgba(20, 83, 45, 0.65);
        border: 1px solid rgba(74, 222, 128, 0.45);
        color: #dcfce7;
      }
      .vande-fb-status.error {
        display: block;
        background: rgba(127, 29, 29, 0.7);
        border: 1px solid rgba(248, 113, 113, 0.45);
        color: #fee2e2;
      }
      .vande-fb-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
      .vande-fb-submit {
        height: 38px;
        padding: 0 18px;
        border-radius: 10px;
        border: 1px solid rgba(253, 186, 116, 0.48);
        background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
        color: #ffffff;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
      }
      .vande-fb-submit:hover:not(:disabled) { background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%); }
      .vande-fb-submit:disabled { opacity: 0.6; cursor: not-allowed; }
      .vande-fb-cancel {
        height: 38px;
        padding: 0 14px;
        border-radius: 10px;
        border: 1px solid rgba(148, 163, 184, 0.28);
        background: rgba(30, 41, 59, 0.75);
        color: #e2e8f0;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function buildFeedbackUI() {
    if (document.getElementById('vandeFbTrigger')) return;

    const trigger = document.createElement('button');
    trigger.id = 'vandeFbTrigger';
    trigger.type = 'button';
    trigger.className = 'vande-fb-trigger';
    trigger.textContent = '💬 Feedback';

    const backdrop = document.createElement('div');
    backdrop.id = 'vandeFbBackdrop';
    backdrop.className = 'vande-fb-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'vandeFbHeading');

    backdrop.innerHTML = `
      <div class="vande-fb-modal">
        <div class="vande-fb-head">
          <div>
            <h3 id="vandeFbHeading" class="vande-fb-title">Send Feedback</h3>
            <p class="vande-fb-sub">Sent directly to vandesister.alerts@gmail.com</p>
          </div>
          <button type="button" class="vande-fb-close" id="vandeFbClose" aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form id="vandeFbForm">
          <div class="vande-fb-field">
            <label for="vandeFbName">Your Name</label>
            <input id="vandeFbName" name="name" type="text" placeholder="e.g., Papa, Didi, Nirmit" required />
          </div>

          <div class="vande-fb-field">
            <label for="vandeFbType">Category</label>
            <select id="vandeFbType" name="category">
              <option value="IRCTC Autofill Issue">IRCTC Autofill Issue</option>
              <option value="Website / AI Bug">Website / AI Bug</option>
              <option value="Feature Suggestion">Feature Suggestion</option>
              <option value="General Feedback">General Feedback</option>
            </select>
          </div>

          <div class="vande-fb-field">
            <label for="vandeFbMessage">Message</label>
            <textarea id="vandeFbMessage" name="message" placeholder="Tell me what happened or what you'd like added..." required></textarea>
          </div>

          <div id="vandeFbStatus" class="vande-fb-status"></div>

          <div class="vande-fb-actions">
            <button type="button" class="vande-fb-cancel" id="vandeFbCancel">Cancel</button>
            <button type="submit" class="vande-fb-submit" id="vandeFbSubmit">Send Feedback</button>
          </div>
        </form>
      </div>
    `;

    document.body.append(trigger, backdrop);

    const form = document.getElementById('vandeFbForm');
    const statusBox = document.getElementById('vandeFbStatus');
    const submitBtn = document.getElementById('vandeFbSubmit');
    const closeBtn = document.getElementById('vandeFbClose');
    const cancelBtn = document.getElementById('vandeFbCancel');
    const nameInput = document.getElementById('vandeFbName');

    function setStatus(type, msg) {
      statusBox.className = 'vande-fb-status' + (type ? ' ' + type : '');
      statusBox.textContent = msg || '';
    }

    function openModal() {
      setStatus('', '');
      backdrop.classList.add('open');
      setTimeout(() => nameInput && nameInput.focus(), 40);
    }

    function closeModal() {
      backdrop.classList.remove('open');
    }

    trigger.addEventListener('click', openModal);
    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) closeModal();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const passcode = getPasscode();
      if (!passcode) {
        setStatus('error', 'Unlock the family portal first before sending feedback.');
        return;
      }

      const extBadge = document.getElementById('extConnBadge');
      const payload = {
        kind: 'feedback',
        name: form.name.value.trim(),
        category: form.category.value,
        message: form.message.value.trim(),
        extensionStatus: extBadge ? extBadge.textContent.trim() : 'Unknown',
        pageUrl: window.location.href
      };

      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending...';
      setStatus('', '');

      try {
        const res = await fetch('/api/notify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-family-passcode': passcode
          },
          body: JSON.stringify(payload)
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          form.reset();
          setStatus('success', 'Feedback sent directly to vandesister.alerts@gmail.com!');
          setTimeout(closeModal, 1600);
        } else {
          setStatus('error', (data.error && data.error.message) || 'Could not send feedback. Please try again.');
        }
      } catch (_) {
        setStatus('error', 'Network error. Make sure you are on the hosted Vercel site and try again.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send Feedback';
      }
    });
  }

  window.VandeNotify = {
    syncNotifyAuthToExtension,
    async sendTestBookingAlert() {
      const passcode = getPasscode();
      const res = await fetch('/api/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-family-passcode': passcode
        },
        body: JSON.stringify({
          kind: 'booking_success',
          pnr: 'TEST123456',
          trainNumber: document.getElementById('trainInput')?.value || '12956',
          fromStation: document.getElementById('fromInput')?.value || 'JP',
          toStation: document.getElementById('toInput')?.value || 'MMCT',
          travelDate: document.getElementById('dateInput')?.value || '2027-02-12',
          travelClass: document.getElementById('classSelect')?.value || '3A',
          quota: document.getElementById('quotaSelect')?.value || 'GENERAL',
          bookingStatus: 'CNF/B2/36/LB (Test Verification)',
          passengers: ['TEST PASSENGER']
        })
      });
      return res.json();
    }
  };

  injectFeedbackStyles();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      buildFeedbackUI();
      syncNotifyAuthToExtension();
    });
  } else {
    buildFeedbackUI();
    syncNotifyAuthToExtension();
  }
  setInterval(syncNotifyAuthToExtension, 4000);
})();
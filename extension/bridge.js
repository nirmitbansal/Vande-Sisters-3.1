const EXT_VERSION = chrome.runtime.getManifest().version;

function stampVersion() {
  if (document.documentElement) {
    document.documentElement.dataset.vandeSisterExt = EXT_VERSION;
  }
}
stampVersion();

const ALLOWED_STORAGE_KEYS = ['bookingPlan', 'savedTrips', 'familyAliases', 'familyEpisodicMemory'];

function rememberDashboardUrl() {
  try {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      chrome.storage.local.set({ dashboardUrl: window.location.href });
    }
  } catch (_) {}
}

function broadcastStateToWebApp() {
  try {
    chrome.storage.local.get(
      [
        'armed',
        'bookingPlan',
        'agentAlert',
        'paymentStarted',
        'savedTrips',
        'familyAliases',
        'familyEpisodicMemory',
        'pendingBookingAlert',
        'lastSystem2Heal'
      ],
      (data) => {
        if (chrome.runtime.lastError) return;
        window.postMessage(
          {
            source: 'VANDE_EXT_31',
            type: 'STATE_SYNC',
            version: EXT_VERSION,
            payload: data || {}
          },
          window.location.origin
        );
      }
    );
  } catch (_) {}
}

window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data || event.data.source !== 'VANDE_WEB_31') return;
  const { action, plan, storagePatch, apiOrigin, familyPasscode, localGeminiKey, dedupeKey } = event.data;

  try {
    if (action === 'GET_STATE') {
      rememberDashboardUrl();
      broadcastStateToWebApp();
      return;
    }

    if (action === 'SYNC_NOTIFY_AUTH' && (apiOrigin || familyPasscode || localGeminiKey !== undefined)) {
      chrome.storage.local.get(['notifyConfig'], (prev) => {
        const existing = (prev && prev.notifyConfig) || {};
        const nextCfg = { ...existing };
        if (apiOrigin) nextCfg.apiOrigin = String(apiOrigin).replace(/\/+$/, '');
        if (typeof familyPasscode === 'string' && familyPasscode.trim()) {
          nextCfg.familyPasscode = familyPasscode.trim();
        }
        if (typeof localGeminiKey === 'string') {
          nextCfg.localGeminiKey = localGeminiKey.trim();
        }
        chrome.storage.local.set({ notifyConfig: nextCfg });
      });
      return;
    }

    if (action === 'ACK_BOOKING_ALERT') {
      chrome.storage.local.get(['sentBookingKeys'], (d) => {
        const list = Array.isArray(d.sentBookingKeys) ? d.sentBookingKeys : [];
        if (dedupeKey && !list.includes(dedupeKey)) list.push(dedupeKey);
        chrome.storage.local.set(
          {
            pendingBookingAlert: null,
            sentBookingKeys: list.slice(-40)
          },
          () => broadcastStateToWebApp()
        );
      });
      return;
    }

    if (action === 'ARM_AGENT' && plan) {
      chrome.storage.local.set(
        {
          bookingPlan: plan,
          armed: true,
          paymentStarted: false,
          agentAlert: null,
          needsReSearch: true
        },
        () => broadcastStateToWebApp()
      );
      return;
    }

    if (action === 'STOP_AGENT') {
      chrome.storage.local.set(
        {
          armed: false,
          paymentStarted: false,
          agentAlert: null,
          needsReSearch: false
        },
        () => broadcastStateToWebApp()
      );
      return;
    }

    if (action === 'PROBE_IRCTC_SEATS') {
      const requestId = String(event.data.requestId || '');
      const probePayload = event.data.probePayload || {};
      try {
        chrome.runtime.sendMessage(
          { type: 'PROBE_IRCTC_SEATS', ...probePayload },
          (resp) => {
            const err = chrome.runtime.lastError ? chrome.runtime.lastError.message : '';
            window.postMessage(
              {
                source: 'VANDE_EXT_31',
                type: 'PROBE_IRCTC_SEATS_RESULT',
                requestId,
                payload: resp || { ok: false, error: err || 'No response from extension.' }
              },
              window.location.origin
            );
          }
        );
      } catch (e) {
        window.postMessage(
          {
            source: 'VANDE_EXT_31',
            type: 'PROBE_IRCTC_SEATS_RESULT',
            requestId,
            payload: { ok: false, error: (e && e.message) || 'Relay failed.' }
          },
          window.location.origin
        );
      }
      return;
    }

    if (action === 'SAVE_DATA' && storagePatch && typeof storagePatch === 'object') {
      chrome.storage.local.get(['armed'], (cur) => {
        const cleanPatch = {};
        for (const key of ALLOWED_STORAGE_KEYS) {
          // Never overwrite bookingPlan from background draft syncs while the agent is actively ARMED
          if (key === 'bookingPlan' && cur && cur.armed) continue;
          if (key in storagePatch) cleanPatch[key] = storagePatch[key];
        }
        if (Object.keys(cleanPatch).length > 0) {
          chrome.storage.local.set(cleanPatch, () => broadcastStateToWebApp());
        }
      });
    }
  } catch (_) {}
});

try {
  chrome.storage.onChanged.addListener(() => broadcastStateToWebApp());
} catch (_) {}

window.addEventListener('DOMContentLoaded', () => {
  stampVersion();
  rememberDashboardUrl();
  broadcastStateToWebApp();
});

(function initVandeSistersBridge() {
function isRuntimeAlive() {
  try {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
  } catch (_) {
    return false;
  }
}

if (window.__vandeSistersBridgeActive && isRuntimeAlive()) {
  return;
}
window.__vandeSistersBridgeActive = true;

const EXT_VERSION = chrome.runtime.getManifest().version;

function stampVersion() {
  if (document.documentElement) {
    document.documentElement.dataset.vandeSisterExt = EXT_VERSION;
  }
}
stampVersion();

const ALLOWED_STORAGE_KEYS = ['bookingPlan', 'savedTrips', 'familyAliases', 'familyEpisodicMemory'];

function maskIrctcUsername(rawUser) {
  const s = String(rawUser || '').trim();
  if (!s) return '';
  if (s.length <= 2) return `${s[0]}***`;
  if (s.length <= 4) return `${s.slice(0, 1)}***${s.slice(-1)}`;
  return `${s.slice(0, 2)}***${s.slice(-2)}`;
}

function rememberDashboardUrl() {
  if (!isRuntimeAlive()) return;
  try {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      chrome.storage.local.set({ dashboardUrl: window.location.href });
    }
  } catch (_) {}
}

function broadcastStateToWebApp() {
  if (!isRuntimeAlive()) return;
  try {
    chrome.storage.local.get(
      [
        'armed',
        'warmupActive',
        'bookingPlan',
        'agentAlert',
        'paymentStarted',
        'savedTrips',
        'familyAliases',
        'familyEpisodicMemory',
        'pendingBookingAlert',
        'lastSystem2Heal',
        'irctcCredentials'
      ],
      (data) => {
        if (!isRuntimeAlive() || chrome.runtime.lastError) return;
        const raw = data || {};
        const creds = raw.irctcCredentials && typeof raw.irctcCredentials === 'object' ? raw.irctcCredentials : null;
        const hasCredentials = Boolean(
          creds &&
            typeof creds.username === 'string' &&
            creds.username.trim() &&
            typeof creds.password === 'string' &&
            creds.password.length > 0
        );
        const safePayload = {
          armed: Boolean(raw.armed),
          warmupActive: Boolean(raw.warmupActive),
          bookingPlan: raw.bookingPlan || null,
          agentAlert: raw.agentAlert || null,
          paymentStarted: Boolean(raw.paymentStarted),
          savedTrips: Array.isArray(raw.savedTrips) ? raw.savedTrips : [],
          familyAliases: Array.isArray(raw.familyAliases) ? raw.familyAliases : [],
          familyEpisodicMemory: Array.isArray(raw.familyEpisodicMemory) ? raw.familyEpisodicMemory : [],
          pendingBookingAlert: raw.pendingBookingAlert || null,
          lastSystem2Heal: raw.lastSystem2Heal || null,
          irctcCredStatus: {
            hasCredentials,
            maskedUser: hasCredentials ? maskIrctcUsername(creds.username) : '',
            updatedAt: (hasCredentials && Number(creds.updatedAt)) || 0
          }
        };
        window.postMessage(
          {
            source: 'VANDE_EXT_31',
            type: 'STATE_SYNC',
            version: EXT_VERSION,
            payload: safePayload
          },
          window.location.origin
        );
      }
    );
  } catch (_) {}
}

function onDashboardWindowMessage(event) {
  if (!isRuntimeAlive()) {
    window.removeEventListener('message', onDashboardWindowMessage);
    return;
  }
  if (event.source !== window || !event.data || event.data.source !== 'VANDE_WEB_31') return;
  const {
    action,
    plan,
    openIrctcTab,
    storagePatch,
    apiOrigin,
    familyPasscode,
    localGeminiKey,
    dedupeKey,
    username,
    password
  } = event.data;

  try {
    if (action === 'GET_STATE') {
      rememberDashboardUrl();
      broadcastStateToWebApp();
      return;
    }

    if (action === 'SAVE_IRCTC_CREDENTIALS') {
      const cleanUser = String(username || '').trim();
      const rawPass = typeof password === 'string' ? password : '';
      if (!cleanUser || !rawPass) return;
      chrome.storage.local.set(
        {
          irctcCredentials: {
            username: cleanUser,
            password: rawPass,
            updatedAt: Date.now()
          }
        },
        () => broadcastStateToWebApp()
      );
      return;
    }

    if (action === 'CLEAR_IRCTC_CREDENTIALS') {
      chrome.storage.local.remove(['irctcCredentials'], () => broadcastStateToWebApp());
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
          warmupActive: false,
          paymentStarted: false,
          agentAlert: null,
          needsReSearch: true
        },
        () => {
          broadcastStateToWebApp();
          if (openIrctcTab) {
            try {
              chrome.runtime.sendMessage({ type: 'OPEN_OR_FOCUS_IRCTC' }, () => {
                void chrome.runtime.lastError;
              });
            } catch (_) {}
          }
        }
      );
      return;
    }

    if (action === 'WARMUP_IRCTC') {
      const nextPatch = {
        armed: false,
        warmupActive: true,
        paymentStarted: false,
        agentAlert: null,
        needsReSearch: Boolean(plan && plan.fromStation && plan.toStation && plan.travelDate)
      };
      if (plan && typeof plan === 'object') {
        nextPatch.bookingPlan = plan;
      }
      chrome.storage.local.set(nextPatch, () => {
        broadcastStateToWebApp();
        try {
          chrome.runtime.sendMessage({ type: 'OPEN_OR_FOCUS_IRCTC' }, () => {
            void chrome.runtime.lastError;
          });
        } catch (_) {}
      });
      return;
    }

    if (action === 'STOP_AGENT') {
      chrome.storage.local.set(
        {
          armed: false,
          warmupActive: false,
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
            const err = isRuntimeAlive() && chrome.runtime.lastError ? chrome.runtime.lastError.message : '';
            window.postMessage(
              {
                source: 'VANDE_EXT_31',
                type: 'PROBE_IRCTC_SEATS_RESULT',
                requestId,
                payload: resp || {
                  ok: false,
                  skippedReason: 'BRIDGE_ERROR',
                  error: err || 'Extension service worker did not respond — refresh this page once.'
                }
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
            payload: {
              ok: false,
              skippedReason: 'BRIDGE_ERROR',
              error: (e && e.message) || 'Extension reloaded — refresh this page once.'
            }
          },
          window.location.origin
        );
      }
      return;
    }

    if (action === 'SCOUT_IRCTC_TRAINS') {
      const requestId = String(event.data.requestId || '');
      const scoutPayload = event.data.scoutPayload || {};
      try {
        chrome.runtime.sendMessage(
          { type: 'SCOUT_IRCTC_TRAINS', ...scoutPayload },
          (resp) => {
            const err = isRuntimeAlive() && chrome.runtime.lastError ? chrome.runtime.lastError.message : '';
            window.postMessage(
              {
                source: 'VANDE_EXT_31',
                type: 'SCOUT_IRCTC_TRAINS_RESULT',
                requestId,
                payload: resp || {
                  ok: false,
                  skippedReason: 'BRIDGE_ERROR',
                  error: err || 'Extension service worker did not respond — refresh this page once.'
                }
              },
              window.location.origin
            );
          }
        );
      } catch (e) {
        window.postMessage(
          {
            source: 'VANDE_EXT_31',
            type: 'SCOUT_IRCTC_TRAINS_RESULT',
            requestId,
            payload: {
              ok: false,
              skippedReason: 'BRIDGE_ERROR',
              error: (e && e.message) || 'Extension reloaded — refresh this page once.'
            }
          },
          window.location.origin
        );
      }
      return;
    }

    if (action === 'SAVE_DATA' && storagePatch && typeof storagePatch === 'object') {
      chrome.storage.local.get(['armed', 'warmupActive'], (cur) => {
        const cleanPatch = {};
        for (const key of ALLOWED_STORAGE_KEYS) {
          if (key === 'bookingPlan' && cur && (cur.armed || cur.warmupActive)) continue;
          if (key in storagePatch) cleanPatch[key] = storagePatch[key];
        }
        if (Object.keys(cleanPatch).length > 0) {
          chrome.storage.local.set(cleanPatch, () => broadcastStateToWebApp());
        }
      });
    }
  } catch (_) {}
}

window.addEventListener('message', onDashboardWindowMessage);

try {
  chrome.storage.onChanged.addListener(() => {
    if (isRuntimeAlive()) broadcastStateToWebApp();
  });
} catch (_) {}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    stampVersion();
    rememberDashboardUrl();
    broadcastStateToWebApp();
  });
} else {
  stampVersion();
  rememberDashboardUrl();
  broadcastStateToWebApp();
}
})();

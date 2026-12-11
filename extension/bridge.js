const EXT_VERSION = chrome.runtime.getManifest().version;

function stampVersion() {
  if (document.documentElement) {
    document.documentElement.dataset.vandeSisterExt = EXT_VERSION;
  }
}
stampVersion();

const ALLOWED_STORAGE_KEYS = ['bookingPlan', 'savedTrips', 'familyAliases'];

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
      ['armed', 'bookingPlan', 'agentAlert', 'paymentStarted', 'savedTrips', 'familyAliases'],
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
  const { action, plan, storagePatch } = event.data;

  try {
    if (action === 'GET_STATE') {
      rememberDashboardUrl();
      broadcastStateToWebApp();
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

    if (action === 'SAVE_DATA' && storagePatch && typeof storagePatch === 'object') {
      const cleanPatch = {};
      for (const key of ALLOWED_STORAGE_KEYS) {
        if (key in storagePatch) cleanPatch[key] = storagePatch[key];
      }
      if (Object.keys(cleanPatch).length > 0) {
        chrome.storage.local.set(cleanPatch, () => broadcastStateToWebApp());
      }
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
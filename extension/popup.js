const verText = document.getElementById('verText');
const statusPill = document.getElementById('statusPill');
const alertBox = document.getElementById('alertBox');
const planSummary = document.getElementById('planSummary');
const openDashboardBtn = document.getElementById('openDashboardBtn');
const stopBtn = document.getElementById('stopBtn');

const DEFAULT_DASHBOARD_URL = 'https://vande-sisters-31-webapp.vercel.app';
let savedDashboardUrl = DEFAULT_DASHBOARD_URL;

verText.textContent = `v${chrome.runtime.getManifest().version}`;

function renderMiniStatus(data) {
  const armed = Boolean(data.armed);
  const plan = data.bookingPlan || null;
  const alertObj = data.agentAlert && data.agentAlert.message ? data.agentAlert : null;
  if (data.dashboardUrl && /^https:\/\//i.test(data.dashboardUrl)) {
    savedDashboardUrl = data.dashboardUrl;
  }

  if (armed) {
    statusPill.textContent = 'ARMED';
    statusPill.className = 'pill armed';
  } else if (alertObj) {
    statusPill.textContent = 'CHECK DETAILS';
    statusPill.className = 'pill attention';
  } else {
    statusPill.textContent = 'STOPPED';
    statusPill.className = 'pill stopped';
  }

  stopBtn.disabled = !armed;

  if (alertObj) {
    alertBox.textContent = alertObj.message;
    alertBox.classList.add('open');
  } else {
    alertBox.textContent = '';
    alertBox.classList.remove('open');
  }

  if (plan && (plan.fromStation || plan.trainNumber)) {
    const psgnCount = Array.isArray(plan.passengers) ? plan.passengers.length : 0;
    const quotaLabel = plan.mode === 'ARP' && plan.quota === 'GENERAL' ? 'GENERAL (ARP)' : (plan.quota || 'GENERAL');
    planSummary.innerHTML =
      `<strong>Train ${plan.trainNumber || '--'}</strong> · ${plan.fromStation || '?'} → ${plan.toStation || '?'}<br>` +
      `${plan.travelDate || '--'} · ${plan.travelClass || '--'} · ${quotaLabel} · ${psgnCount} passenger(s)`;
  } else {
    planSummary.textContent = 'No booking loaded yet. Open the Web Dashboard to plan a trip.';
  }
}

openDashboardBtn.addEventListener('click', () => {
  const targetUrl = savedDashboardUrl || DEFAULT_DASHBOARD_URL;
  chrome.tabs.query({}, (tabs) => {
    const existing = tabs.find((t) => t.url && t.url.startsWith(targetUrl.split('?')[0]));
    if (existing && existing.id) {
      chrome.tabs.update(existing.id, { active: true });
      if (existing.windowId) chrome.windows.update(existing.windowId, { focused: true });
    } else {
      chrome.tabs.create({ url: targetUrl });
    }
    window.close();
  });
});

stopBtn.addEventListener('click', () => {
  chrome.storage.local.set({
    armed: false,
    paymentStarted: false,
    agentAlert: null,
    needsReSearch: false
  });
});

function refreshFromStorage() {
  chrome.storage.local.get(['armed', 'bookingPlan', 'agentAlert', 'dashboardUrl'], renderMiniStatus);
}

chrome.storage.onChanged.addListener(refreshFromStorage);
refreshFromStorage();
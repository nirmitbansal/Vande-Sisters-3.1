(function initVandeUpdater() {
  // =========================================================================
  // WEB APP RELEASE NOTES (Optional — only edit to show a blue What's New card)
  // Extension version is read automatically from extension/manifest.json
  // =========================================================================
  const RELEASE_CONFIG = {
    webAppVersion: '3.1.0',
    whatsNewTitle: 'Vande Sister 3.1 is Live',
    whatsNewPoints: [
      'Private family portal with zero-setup server-side Gemini & RailRadar keys.',
      'Full chronological train schedules including special & festival trains.',
      'Hover any destination station code to inspect full station names.'
    ],

    manifestUrl: 'https://raw.githubusercontent.com/nirmitbansal/Vande-Sisters-3.1/main/extension/manifest.json',
    extensionDownloadUrl: 'https://github.com/nirmitbansal/Vande-Sisters-3.1/releases/download/latest-extension/vande-sister-extension.zip',
    extensionNotes: 'A newer version of the Vande Sister extension is ready.'
  };
  // =========================================================================

  const SEEN_WEBAPP_KEY = 'vande_seen_webapp_version_v31';
  const SNOOZE_EXT_SESSION_KEY = 'vande_snoozed_ext_version_v31';

  let latestExtensionVersion = '';

  function compareSemver(a, b) {
    const pa = String(a || '')
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '')
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const na = pa[i] || 0;
      const nb = pb[i] || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  function injectUpdaterStyles() {
    if (document.getElementById('vandeUpdaterStyles')) return;
    const style = document.createElement('style');
    style.id = 'vandeUpdaterStyles';
    style.textContent = `
      .vande-update-stack {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-bottom: 18px;
      }
      .vande-update-stack:empty {
        display: none;
      }
      .vande-notice {
        position: relative;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        padding: 14px 18px;
        border-radius: 15px;
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        box-shadow: 0 14px 34px -12px rgba(2, 6, 23, 0.6);
        color: #f8fafc;
        animation: vandeNoticeIn 0.22s ease-out;
      }
      @keyframes vandeNoticeIn {
        from { opacity: 0; transform: translateY(-6px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .vande-notice.ext-update {
        background: linear-gradient(135deg, rgba(124, 45, 18, 0.88) 0%, rgba(154, 52, 18, 0.84) 55%, rgba(15, 23, 42, 0.92) 100%);
        border: 1px solid rgba(251, 146, 60, 0.55);
      }
      .vande-notice.web-whatsnew {
        background: linear-gradient(135deg, rgba(15, 34, 72, 0.9) 0%, rgba(11, 24, 52, 0.92) 100%);
        border: 1px solid rgba(96, 165, 250, 0.42);
      }
      .vande-notice-body {
        flex: 1;
        min-width: 240px;
      }
      .vande-notice-head {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 5px;
      }
      .vande-notice-title {
        font-size: 13.5px;
        font-weight: 800;
        color: #ffffff;
        letter-spacing: -0.01em;
      }
      .vande-ver-chip {
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-size: 10.5px;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
      }
      .vande-notice.ext-update .vande-ver-chip {
        background: rgba(251, 146, 60, 0.25);
        color: #ffedd5;
        border: 1px solid rgba(253, 186, 116, 0.5);
      }
      .vande-notice.web-whatsnew .vande-ver-chip {
        background: rgba(59, 130, 246, 0.25);
        color: #dbeafe;
        border: 1px solid rgba(147, 197, 253, 0.45);
      }
      .vande-notice-desc {
        font-size: 12.5px;
        color: #e2e8f0;
        line-height: 1.5;
      }
      .vande-notice-steps {
        margin: 6px 0 0;
        padding-left: 18px;
        font-size: 12px;
        color: #fed7aa;
        line-height: 1.5;
      }
      .vande-notice.web-whatsnew .vande-notice-steps {
        color: #cbd5e1;
      }
      .vande-notice-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      .vande-download-link {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 36px;
        padding: 0 14px;
        border-radius: 9px;
        background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 800;
        text-decoration: none;
        border: 1px solid rgba(253, 186, 116, 0.48);
        box-shadow: 0 4px 14px rgba(234, 88, 12, 0.4);
      }
      .vande-download-link:hover {
        background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%);
      }
    `;
    document.head.appendChild(style);
  }

  function getBannerContainer() {
    let stack = document.getElementById('vandeUpdateStack');
    if (stack) return stack;

    const workspace = document.getElementById('bookingWorkspace');
    if (!workspace) return null;

    stack = document.createElement('div');
    stack.id = 'vandeUpdateStack';
    stack.className = 'vande-update-stack';

    const alertBanner = document.getElementById('alertBanner');
    if (alertBanner && alertBanner.parentNode === workspace) {
      alertBanner.insertAdjacentElement('afterend', stack);
    } else {
      workspace.prepend(stack);
    }
    return stack;
  }

  // --- 1. One-Time "What's New" Banner for Web App Updates ---
  function renderWhatsNewBanner() {
    const version = (RELEASE_CONFIG.webAppVersion || '').trim();
    const points = Array.isArray(RELEASE_CONFIG.whatsNewPoints) ? RELEASE_CONFIG.whatsNewPoints : [];
    if (!version || points.length === 0) return;

    try {
      if (localStorage.getItem(SEEN_WEBAPP_KEY) === version) return;
    } catch (_) {}

    const stack = getBannerContainer();
    if (!stack || document.getElementById('vandeWhatsNewBanner')) return;

    const card = document.createElement('div');
    card.id = 'vandeWhatsNewBanner';
    card.className = 'vande-notice web-whatsnew';

    const body = document.createElement('div');
    body.className = 'vande-notice-body';

    const head = document.createElement('div');
    head.className = 'vande-notice-head';

    const title = document.createElement('span');
    title.className = 'vande-notice-title';
    title.textContent = RELEASE_CONFIG.whatsNewTitle || `What's New in v${version}`;

    const chip = document.createElement('span');
    chip.className = 'vande-ver-chip';
    chip.textContent = `WEB v${version}`;

    head.append(title, chip);

    const list = document.createElement('ul');
    list.className = 'vande-notice-steps';
    for (const pt of points) {
      const li = document.createElement('li');
      li.textContent = pt;
      list.appendChild(li);
    }

    body.append(head, list);

    const actions = document.createElement('div');
    actions.className = 'vande-notice-actions';

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'btn-sm btn-blue';
    dismissBtn.style.height = '34px';
    dismissBtn.textContent = 'Got it';
    dismissBtn.addEventListener('click', () => {
      try {
        localStorage.setItem(SEEN_WEBAPP_KEY, version);
      } catch (_) {}
      card.remove();
    });

    actions.appendChild(dismissBtn);
    card.append(body, actions);
    stack.appendChild(card);
  }

  // --- 2. Automatic Chrome Extension Version Checker (Reads extension/manifest.json) ---
  async function loadLatestExtensionVersion() {
    const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const urls = isLocal
      ? ['../extension/manifest.json', RELEASE_CONFIG.manifestUrl]
      : [RELEASE_CONFIG.manifestUrl];

    for (const url of urls) {
      if (!url) continue;
      try {
        const resp = await fetch(url, { cache: 'no-store' });
        if (!resp.ok) continue;
        const manifest = await resp.json();
        if (manifest && manifest.version) {
          latestExtensionVersion = String(manifest.version).trim();
          inspectExtensionBadge();
          return;
        }
      } catch (_) {}
    }
  }

  function renderExtensionUpdateBanner(installedVer) {
    const latestVer = latestExtensionVersion;
    const existing = document.getElementById('vandeExtUpdateBanner');

    if (!installedVer || !latestVer || compareSemver(installedVer, latestVer) >= 0) {
      if (existing) existing.remove();
      return;
    }

    try {
      if (sessionStorage.getItem(SNOOZE_EXT_SESSION_KEY) === latestVer) return;
    } catch (_) {}

    if (existing) return;
    const stack = getBannerContainer();
    if (!stack) return;

    const card = document.createElement('div');
    card.id = 'vandeExtUpdateBanner';
    card.className = 'vande-notice ext-update';

    const body = document.createElement('div');
    body.className = 'vande-notice-body';

    const head = document.createElement('div');
    head.className = 'vande-notice-head';

    const title = document.createElement('span');
    title.className = 'vande-notice-title';
    title.textContent = 'Chrome Extension Update Available';

    const chip = document.createElement('span');
    chip.className = 'vande-ver-chip';
    chip.textContent = `v${installedVer} → v${latestVer}`;

    head.append(title, chip);

    const desc = document.createElement('div');
    desc.className = 'vande-notice-desc';
    desc.textContent = RELEASE_CONFIG.extensionNotes || 'A newer extension version is ready.';

    const steps = document.createElement('ol');
    steps.className = 'vande-notice-steps';
    [
      'Click Download (.zip) and extract the files into your existing Vande Sister extension folder (replace all).',
      'Open chrome://extensions in a new tab and click Reload (↻) on Vande Sister.',
      'Refresh this page to connect to the new version.'
    ].forEach((stepText) => {
      const li = document.createElement('li');
      li.textContent = stepText;
      steps.appendChild(li);
    });

    body.append(head, desc, steps);

    const actions = document.createElement('div');
    actions.className = 'vande-notice-actions';

    const dlLink = document.createElement('a');
    dlLink.className = 'vande-download-link';
    dlLink.href = RELEASE_CONFIG.extensionDownloadUrl || '/vande-sister-extension.zip';
    dlLink.setAttribute('download', `vande-sister-extension-v${latestVer}.zip`);
    dlLink.textContent = `Download v${latestVer} (.zip)`;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-sm btn-light';
    copyBtn.style.height = '36px';
    copyBtn.textContent = 'Copy chrome://extensions';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText('chrome://extensions');
        copyBtn.textContent = 'Copied! Paste in new tab';
        setTimeout(() => {
          copyBtn.textContent = 'Copy chrome://extensions';
        }, 2500);
      } catch (_) {
        copyBtn.textContent = 'Type chrome://extensions';
      }
    });

    const laterBtn = document.createElement('button');
    laterBtn.type = 'button';
    laterBtn.className = 'btn-sm btn-light';
    laterBtn.style.height = '36px';
    laterBtn.textContent = 'Later';
    laterBtn.title = 'Hide for this tab session (will remind again next time)';
    laterBtn.addEventListener('click', () => {
      try {
        sessionStorage.setItem(SNOOZE_EXT_SESSION_KEY, latestVer);
      } catch (_) {}
      card.remove();
    });

    actions.append(dlLink, copyBtn, laterBtn);
    card.append(body, actions);
    stack.prepend(card);
  }

  function inspectExtensionBadge() {
    if (!latestExtensionVersion) return;
    const badge = document.getElementById('extConnBadge');
    if (!badge) return;
    const text = (badge.textContent || '').trim();
    if (!/connected/i.test(text)) return;

    const match = text.match(/\bv?(\d+\.\d+(?:\.\d+)*)\b/i);
    if (match && match[1]) {
      renderExtensionUpdateBanner(match[1]);
    }
  }

  injectUpdaterStyles();
  renderWhatsNewBanner();
  loadLatestExtensionVersion();

  const badgeEl = document.getElementById('extConnBadge');
  if (badgeEl && typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(inspectExtensionBadge);
    observer.observe(badgeEl, { childList: true, characterData: true, subtree: true });
  }
  setInterval(inspectExtensionBadge, 3000);
})();
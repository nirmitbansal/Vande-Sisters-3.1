(function initVandeHeaderTickerAndVersionCheck() {
  const GITHUB_RELEASE_API =
    'https://api.github.com/repos/nirmitbansal/Vande-Sisters-3.1/releases/tags/latest-extension';
  const RAW_MANIFEST_URL =
    'https://raw.githubusercontent.com/nirmitbansal/Vande-Sisters-3.1/main/extension/manifest.json';
  const DEFAULT_DOWNLOAD_URL =
    'https://github.com/nirmitbansal/Vande-Sisters-3.1/releases/download/latest-extension/Vande-Sisters-3.1-extension.zip';
  const TICKER_LABEL = 'IRCTC RULE';
  const TICKER_MESSAGE =
    'Aadhaar authentication on your IRCTC account is mandatory for booking opening-day ARP (60-day advance) and Tatkal train tickets — verify in IRCTC under My Account → Authenticate User before booking.';

  if (document.getElementById('vandeIrctcTicker')) return;

  let latestExtVersion = '';
  let latestDownloadUrl = DEFAULT_DOWNLOAD_URL;
  let lastKnownInstalledVersion = '';

  const style = document.createElement('style');
  style.id = 'vandeIrctcTickerStyles';
  style.textContent = `
    .vande-ticker-bar {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 12px;
      height: 36px;
      padding: 0 20px;
      overflow: hidden;
      background: linear-gradient(90deg, rgba(11, 18, 36, 0.98) 0%, rgba(124, 45, 18, 0.62) 50%, rgba(11, 18, 36, 0.98) 100%);
      border-bottom: 1px solid rgba(251, 146, 60, 0.38);
      font-size: 12.5px;
      font-weight: 600;
      z-index: 90;
    }
    .vande-ticker-pill {
      flex-shrink: 0;
      padding: 2px 9px;
      border-radius: 999px;
      background: rgba(249, 115, 22, 0.24);
      border: 1px solid rgba(251, 146, 60, 0.6);
      color: #ffedd5;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .vande-ticker-viewport {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      mask-image: linear-gradient(90deg, transparent 0%, #000 2.5%, #000 97.5%, transparent 100%);
      -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 2.5%, #000 97.5%, transparent 100%);
    }
    .vande-ticker-track {
      display: inline-flex;
      align-items: center;
      width: max-content;
      animation: vandeHeaderSlide 32s linear infinite;
    }
    .vande-ticker-bar:hover .vande-ticker-track {
      animation-play-state: paused;
    }
    .vande-ticker-item {
      display: inline-flex;
      align-items: center;
      color: #f8fafc;
    }
    .vande-ticker-dot {
      margin: 0 12px;
      color: #fb923c;
      font-weight: 800;
    }
    .vande-ext-update-bar {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 10px;
      padding: 8px 20px;
      background: linear-gradient(90deg, rgba(15, 23, 42, 0.96) 0%, rgba(30, 58, 138, 0.86) 50%, rgba(15, 23, 42, 0.96) 100%);
      border-bottom: 1px solid rgba(96, 165, 250, 0.45);
      color: #e2e8f0;
      font-size: 12.5px;
      font-weight: 600;
      z-index: 89;
    }
    .vande-ext-update-btn {
      padding: 4px 12px;
      border-radius: 999px;
      border: 1px solid rgba(147, 197, 253, 0.65);
      background: #2563eb;
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
    }
    .vande-ext-update-btn:hover {
      background: #1d4ed8;
    }
    .vande-ext-update-dismiss {
      background: transparent;
      border: none;
      color: #94a3b8;
      font-size: 16px;
      line-height: 1;
      cursor: pointer;
      padding: 2px 6px;
    }
    .vande-ext-update-dismiss:hover {
      color: #ffffff;
    }
    .vande-ext-update-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
      padding: 5px 11px;
      border-radius: 999px;
      border: 1px solid rgba(96, 165, 250, 0.7);
      background: rgba(37, 99, 235, 0.28);
      color: #dbeafe;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .vande-ext-update-pill:hover {
      background: #2563eb;
      border-color: #93c5fd;
      color: #ffffff;
    }
    @keyframes vandeHeaderSlide {
      from { transform: translateX(0); }
      to { transform: translateX(-50%); }
    }
    @media (prefers-reduced-motion: reduce) {
      .vande-ticker-track { animation: none; }
      .vande-ticker-viewport { overflow-x: auto; }
    }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'vandeIrctcTicker';
  bar.className = 'vande-ticker-bar';

  const pill = document.createElement('span');
  pill.className = 'vande-ticker-pill';
  pill.textContent = TICKER_LABEL;

  const viewport = document.createElement('div');
  viewport.className = 'vande-ticker-viewport';

  const track = document.createElement('div');
  track.className = 'vande-ticker-track';

  for (let i = 0; i < 4; i++) {
    const item = document.createElement('span');
    item.className = 'vande-ticker-item';
    item.textContent = TICKER_MESSAGE;

    const dot = document.createElement('span');
    dot.className = 'vande-ticker-dot';
    dot.textContent = '•';

    item.appendChild(dot);
    track.appendChild(item);
  }

  viewport.appendChild(track);
  bar.append(pill, viewport);

  function isVersionOlder(installed, latest) {
    const a = String(installed || '').split('.').map((n) => parseInt(n, 10) || 0);
    const b = String(latest || '').split('.').map((n) => parseInt(n, 10) || 0);
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i++) {
      if ((a[i] || 0) < (b[i] || 0)) return true;
      if ((a[i] || 0) > (b[i] || 0)) return false;
    }
    return false;
  }

  function findExtensionDownloadHref() {
    const link = document.querySelector(
      'a[href*="Vande-Sisters-3.1-extension.zip"], a[href*="releases/download/latest-extension"]'
    );
    return (link ? link.getAttribute('href') : '') || latestDownloadUrl;
  }

  function removeHeaderUpdatePill() {
    const existingPill = document.getElementById('vandeExtUpdatePill');
    if (existingPill) existingPill.remove();
  }

  function renderHeaderUpdatePill(currentInstalled) {
    const existingPill = document.getElementById('vandeExtUpdatePill');
    if (existingPill) {
      if (existingPill.dataset.version === latestExtVersion) return;
      existingPill.remove();
    }

    const headerPill = document.createElement('a');
    headerPill.id = 'vandeExtUpdatePill';
    headerPill.className = 'vande-ext-update-pill';
    headerPill.dataset.version = latestExtVersion;
    headerPill.href = findExtensionDownloadHref();
    headerPill.target = '_blank';
    headerPill.rel = 'noopener noreferrer';
    headerPill.title = `You have v${currentInstalled}. Click to download v${latestExtVersion} ZIP.`;
    headerPill.textContent = `⬇ Update v${latestExtVersion}`;

    const extBadge = document.getElementById('extConnBadge');
    if (extBadge && extBadge.parentNode) {
      extBadge.insertAdjacentElement('afterend', headerPill);
    } else if (bar.isConnected) {
      bar.appendChild(headerPill);
    }
  }

  function renderUpdateBanner(installedVersion) {
    if (installedVersion) lastKnownInstalledVersion = installedVersion;
    const currentInstalled = installedVersion || lastKnownInstalledVersion;
    const existingBar = document.getElementById('vandeExtUpdateBar');

    if (!currentInstalled || !latestExtVersion || !isVersionOlder(currentInstalled, latestExtVersion)) {
      if (existingBar) existingBar.remove();
      removeHeaderUpdatePill();
      return;
    }

    if (sessionStorage.getItem('vande_ext_update_dismissed') === latestExtVersion) {
      if (existingBar) existingBar.remove();
      renderHeaderUpdatePill(currentInstalled);
      return;
    }

    removeHeaderUpdatePill();
    if (existingBar) {
      if (existingBar.dataset.version === latestExtVersion) return;
      existingBar.remove();
    }
    if (!bar.isConnected) return;

    const upd = document.createElement('div');
    upd.id = 'vandeExtUpdateBar';
    upd.className = 'vande-ext-update-bar';
    upd.dataset.version = latestExtVersion;

    const text = document.createElement('span');
    text.textContent = `Extension update available: You have v${currentInstalled}, latest is v${latestExtVersion}.`;

    const actionEl = document.createElement('a');
    actionEl.href = findExtensionDownloadHref();
    actionEl.target = '_blank';
    actionEl.rel = 'noopener noreferrer';
    actionEl.className = 'vande-ext-update-btn';
    actionEl.textContent = `Download v${latestExtVersion} ZIP`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'vande-ext-update-dismiss';
    closeBtn.setAttribute('aria-label', 'Minimize update banner to header');
    closeBtn.title = 'Minimize to header';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      sessionStorage.setItem('vande_ext_update_dismissed', latestExtVersion);
      upd.remove();
      renderHeaderUpdatePill(currentInstalled);
    });

    upd.append(text, actionEl, closeBtn);
    bar.insertAdjacentElement('afterend', upd);
  }

  async function syncLatestVersionFromGitHub() {
    try {
      const resp = await fetch(GITHUB_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store'
      });
      if (resp.ok) {
        const data = await resp.json();
        const haystack = `${data.name || ''} ${data.body || ''}`;
        const match =
          haystack.match(/\(v(\d+\.\d+(?:\.\d+)*)\)/i) ||
          haystack.match(/\bv(\d+\.\d+(?:\.\d+)+)\b/i);
        if (match && match[1]) latestExtVersion = match[1];
        if (Array.isArray(data.assets)) {
          const zipAsset = data.assets.find(
            (a) => a && typeof a.browser_download_url === 'string' && /\.zip$/i.test(a.name || '')
          );
          if (zipAsset) latestDownloadUrl = zipAsset.browser_download_url;
        }
      }
    } catch (_) {}

    if (!latestExtVersion) {
      try {
        const resp = await fetch(RAW_MANIFEST_URL, { cache: 'no-store' });
        if (resp.ok) {
          const manifest = await resp.json();
          if (manifest && manifest.version) {
            latestExtVersion = String(manifest.version).trim();
          }
        }
      } catch (_) {}
    }

    if (latestExtVersion && lastKnownInstalledVersion) {
      renderUpdateBanner(lastKnownInstalledVersion);
    }
  }

  function mountUnderHeader() {
    const extBadge = document.getElementById('extConnBadge');
    if (extBadge) {
      let topBar = extBadge;
      while (
        topBar.parentElement &&
        topBar.parentElement !== document.body &&
        !topBar.parentElement.querySelector('#bookingWorkspace') &&
        (topBar.parentElement.offsetHeight === 0 || topBar.parentElement.offsetHeight < 180)
      ) {
        topBar = topBar.parentElement;
      }
      if (topBar.parentNode) {
        topBar.insertAdjacentElement('afterend', bar);
        const initialVersion = lastKnownInstalledVersion || document.documentElement.dataset.vandeSisterExt;
        if (initialVersion) renderUpdateBanner(initialVersion);
        syncLatestVersionFromGitHub();
        return;
      }
    }
    document.body.prepend(bar);
    const initialVersion = lastKnownInstalledVersion || document.documentElement.dataset.vandeSisterExt;
    if (initialVersion) renderUpdateBanner(initialVersion);
    syncLatestVersionFromGitHub();
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;
    if (event.data.type === 'STATE_SYNC' && event.data.version) {
      renderUpdateBanner(event.data.version);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUnderHeader);
  } else {
    mountUnderHeader();
  }
})();
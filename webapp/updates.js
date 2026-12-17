(function initVandeHeaderTickerAndVersionCheck() {
  const GITHUB_RELEASE_API =
    'https://api.github.com/repos/nirmitbansal/Vande-Sisters-3.1/releases/tags/latest-extension';
  const RAW_MANIFEST_URL =
    'https://raw.githubusercontent.com/nirmitbansal/Vande-Sisters-3.1/main/extension/manifest.json';
  const JSDELIVR_MANIFEST_URL =
    'https://cdn.jsdelivr.net/gh/nirmitbansal/Vande-Sisters-3.1@main/extension/manifest.json';
  const DEFAULT_DOWNLOAD_URL =
    'https://github.com/nirmitbansal/Vande-Sisters-3.1/releases/download/latest-extension/Vande-Sisters-3.1-extension.zip';
  const LATEST_META_STORAGE = 'vande_latest_ext_meta_v1';

  const TICKER_LABEL = 'IRCTC RULE';
  const TICKER_MESSAGE =
    'Aadhaar authentication on your IRCTC account is mandatory for booking opening-day ARP (60-day advance) and Tatkal train tickets — verify in IRCTC under My Account → Authenticate User before booking.';

  if (document.getElementById('vandeIrctcTicker')) return;

  let latestExtVersion = '';
  let latestDownloadUrl = DEFAULT_DOWNLOAD_URL;
  let lastKnownInstalledVersion = '';
  let installCheckTimer = null;
  let buildCatchupTimer = null;
  let buildCatchupAttempts = 0;
  let syncInFlight = false;
  let lastSyncAt = 0;
  let lastReleaseApiAt = 0;

  function extractSemver(raw) {
    const m = String(raw || '').match(/\d+\.\d+(?:\.\d+)*/);
    return m ? m[0] : '';
  }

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

  function pickNewerVersion(verA, verB) {
    if (!verA) return verB || '';
    if (!verB) return verA || '';
    return isVersionOlder(verA, verB) ? verB : verA;
  }

  function loadCachedLatestMeta() {
    try {
      const raw = localStorage.getItem(LATEST_META_STORAGE);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const cachedVer = extractSemver(parsed && parsed.version);
      if (cachedVer) latestExtVersion = cachedVer;
      if (parsed && typeof parsed.downloadUrl === 'string' && parsed.downloadUrl.startsWith('https://')) {
        latestDownloadUrl = parsed.downloadUrl;
      }
    } catch (_) {}
  }

  function saveCachedLatestMeta(version, downloadUrl) {
    try {
      localStorage.setItem(
        LATEST_META_STORAGE,
        JSON.stringify({
          version,
          downloadUrl: downloadUrl || DEFAULT_DOWNLOAD_URL,
          savedAt: Date.now()
        })
      );
    } catch (_) {}
  }

  loadCachedLatestMeta();

  // Attach message listener immediately (before DOMContentLoaded) so early STATE_SYNC is never missed
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'VANDE_EXT_31') return;
    if (event.data.version) {
      const cleanVer = extractSemver(event.data.version);
      if (cleanVer) {
        lastKnownInstalledVersion = cleanVer;
        renderUpdateBanner(cleanVer);
      }
    }
  });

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
    .vande-ext-install-bar {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 10px 20px;
      background: linear-gradient(90deg, rgba(15, 23, 42, 0.97) 0%, rgba(120, 53, 15, 0.58) 50%, rgba(15, 23, 42, 0.97) 100%);
      border-bottom: 1px solid rgba(251, 146, 60, 0.45);
      color: #f8fafc;
      font-size: 12.5px;
      font-weight: 600;
      z-index: 89;
    }
    .vande-ext-install-row {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 10px;
      width: 100%;
    }
    .vande-ext-update-btn {
      padding: 5px 13px;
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
    .vande-ext-install-btn {
      padding: 5px 13px;
      border-radius: 999px;
      border: 1px solid rgba(253, 186, 116, 0.75);
      background: #ea580c;
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
    }
    .vande-ext-install-btn:hover {
      background: #c2410c;
    }
    .vande-ext-steps-toggle {
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid rgba(203, 213, 225, 0.35);
      background: rgba(15, 23, 42, 0.65);
      color: #e2e8f0;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .vande-ext-steps-toggle:hover {
      border-color: rgba(251, 146, 60, 0.65);
      color: #ffffff;
    }
    .vande-ext-install-steps {
      width: 100%;
      max-width: 980px;
      box-sizing: border-box;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 8px 18px;
      padding: 8px 14px;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.74);
      border: 1px solid rgba(251, 146, 60, 0.28);
      color: #e2e8f0;
      font-size: 12px;
      font-weight: 500;
      line-height: 1.45;
    }
    .vande-ext-install-steps.is-hidden {
      display: none;
    }
    .vande-ext-step-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .vande-ext-step-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: rgba(249, 115, 22, 0.25);
      border: 1px solid rgba(251, 146, 60, 0.55);
      color: #fed7aa;
      font-size: 11px;
      font-weight: 800;
      flex-shrink: 0;
    }
    .vande-ext-copy-btn {
      padding: 2px 8px;
      border-radius: 6px;
      border: 1px solid rgba(148, 163, 184, 0.45);
      background: rgba(30, 41, 59, 0.9);
      color: #93c5fd;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .vande-ext-copy-btn:hover {
      background: #1e293b;
      border-color: #60a5fa;
      color: #ffffff;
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
    .vande-ext-install-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
      padding: 5px 11px;
      border-radius: 999px;
      border: 1px solid rgba(251, 146, 60, 0.75);
      background: rgba(234, 88, 12, 0.28);
      color: #ffedd5;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .vande-ext-install-pill:hover {
      background: #ea580c;
      border-color: #fdba74;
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

  function withVersionCacheBuster(url, ver) {
    const base = String(url || DEFAULT_DOWNLOAD_URL).split('?')[0];
    return ver ? `${base}?v=${encodeURIComponent(ver)}` : base;
  }

  function findExtensionDownloadHref() {
    const link = document.querySelector(
      'a[href*="Vande-Sisters-3.1-extension.zip"], a[href*="releases/download/latest-extension"]'
    );
    const rawHref = (link ? link.getAttribute('href') : '') || latestDownloadUrl;
    return withVersionCacheBuster(rawHref, latestExtVersion);
  }

  function getInstalledState() {
    let installed = Boolean(lastKnownInstalledVersion);
    let domVersion = '';

    const dsVal = document.documentElement.dataset.vandeSisterExt;
    if (dsVal) {
      installed = true;
      const dsVer = extractSemver(dsVal);
      if (dsVer) domVersion = dsVer;
    }

    const badge = document.getElementById('extConnBadge');
    if (badge) {
      const txt = badge.textContent || '';
      const badgeConnected =
        /\bconnected\b/i.test(txt) && !/\b(?:not|dis)\s*connected\b/i.test(txt);
      if (badgeConnected) {
        installed = true;
        const badgeVer = extractSemver(txt);
        if (badgeVer) domVersion = badgeVer;
      }
    }

    const version = pickNewerVersion(lastKnownInstalledVersion, domVersion);
    if (version) lastKnownInstalledVersion = version;

    return { installed, version };
  }

  function copyChromeExtensionsUrl(btn) {
    const url = 'chrome://extensions';
    const done = () => {
      const original = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(() => {
        btn.textContent = original;
      }, 1500);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        ta.remove();
        done();
      });
    } else {
      done();
    }
  }

  function removeHeaderUpdatePill() {
    const existingPill = document.getElementById('vandeExtUpdatePill');
    if (existingPill) existingPill.remove();
  }

  function removeInstallUI() {
    const existingBar = document.getElementById('vandeExtInstallBar');
    if (existingBar) existingBar.remove();
    const existingPill = document.getElementById('vandeExtInstallPill');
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

  function renderHeaderInstallPill() {
    const existingPill = document.getElementById('vandeExtInstallPill');
    if (existingPill) {
      existingPill.textContent = latestExtVersion
        ? `⬇ Install v${latestExtVersion}`
        : '⬇ Install Extension';
      return;
    }

    const headerPill = document.createElement('button');
    headerPill.type = 'button';
    headerPill.id = 'vandeExtInstallPill';
    headerPill.className = 'vande-ext-install-pill';
    headerPill.title = 'Click to reopen Chrome Extension download and install steps';
    headerPill.textContent = latestExtVersion
      ? `⬇ Install v${latestExtVersion}`
      : '⬇ Install Extension';
    headerPill.addEventListener('click', () => {
      sessionStorage.removeItem('vande_ext_install_minimized');
      headerPill.remove();
      renderInstallBanner();
    });

    const extBadge = document.getElementById('extConnBadge');
    if (extBadge && extBadge.parentNode) {
      extBadge.insertAdjacentElement('afterend', headerPill);
    } else if (bar.isConnected) {
      bar.appendChild(headerPill);
    }
  }

  function updateInstallBannerMetadata() {
    const btn = document.getElementById('vandeExtInstallDownloadBtn');
    if (btn) {
      btn.href = findExtensionDownloadHref();
      btn.textContent = latestExtVersion
        ? `⬇ Download Extension ZIP (v${latestExtVersion})`
        : '⬇ Download Extension ZIP';
    }
    const headerPill = document.getElementById('vandeExtInstallPill');
    if (headerPill) {
      headerPill.textContent = latestExtVersion
        ? `⬇ Install v${latestExtVersion}`
        : '⬇ Install Extension';
    }
  }

  function renderInstallBanner() {
    if (getInstalledState().installed) {
      removeInstallUI();
      return;
    }
    if (!bar.isConnected) return;

    if (sessionStorage.getItem('vande_ext_install_minimized') === '1') {
      const existingBar = document.getElementById('vandeExtInstallBar');
      if (existingBar) existingBar.remove();
      renderHeaderInstallPill();
      return;
    }

    const existingBar = document.getElementById('vandeExtInstallBar');
    if (existingBar) {
      updateInstallBannerMetadata();
      return;
    }

    const wrap = document.createElement('div');
    wrap.id = 'vandeExtInstallBar';
    wrap.className = 'vande-ext-install-bar';

    const topRow = document.createElement('div');
    topRow.className = 'vande-ext-install-row';

    const msg = document.createElement('span');
    msg.textContent =
      'First time here? Install the Vande Sisters Chrome Extension (desktop Chrome) for 1-click IRCTC Express Sync.';

    const downloadBtn = document.createElement('a');
    downloadBtn.id = 'vandeExtInstallDownloadBtn';
    downloadBtn.href = findExtensionDownloadHref();
    downloadBtn.target = '_blank';
    downloadBtn.rel = 'noopener noreferrer';
    downloadBtn.className = 'vande-ext-install-btn';
    downloadBtn.textContent = latestExtVersion
      ? `⬇ Download Extension ZIP (v${latestExtVersion})`
      : '⬇ Download Extension ZIP';

    const stepsBox = document.createElement('div');
    stepsBox.className = 'vande-ext-install-steps';

    const makeStep = (num, parts) => {
      const item = document.createElement('span');
      item.className = 'vande-ext-step-item';
      const badge = document.createElement('span');
      badge.className = 'vande-ext-step-num';
      badge.textContent = String(num);
      item.appendChild(badge);
      parts.forEach((p) => {
        if (typeof p === 'string') item.appendChild(document.createTextNode(p));
        else item.appendChild(p);
      });
      return item;
    };

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'vande-ext-copy-btn';
    copyBtn.textContent = 'chrome://extensions';
    copyBtn.title = 'Click to copy chrome://extensions';
    copyBtn.addEventListener('click', () => copyChromeExtensionsUrl(copyBtn));

    stepsBox.append(
      makeStep(1, ['Download & Extract ZIP to a permanent folder']),
      makeStep(2, ['Open ', copyBtn, ' & turn ON Developer mode (top-right)']),
      makeStep(3, ['Click Load unpacked & select the folder containing manifest.json']),
      makeStep(4, ['Refresh this page — top-right badge turns green (Extension Connected)'])
    );

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'vande-ext-steps-toggle';
    toggleBtn.textContent = 'Hide Steps ▴';
    toggleBtn.addEventListener('click', () => {
      const hidden = stepsBox.classList.toggle('is-hidden');
      toggleBtn.textContent = hidden ? 'How to Install ▾' : 'Hide Steps ▴';
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'vande-ext-update-dismiss';
    closeBtn.setAttribute('aria-label', 'Minimize install banner to header');
    closeBtn.title = 'Minimize to header';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      sessionStorage.setItem('vande_ext_install_minimized', '1');
      wrap.remove();
      renderHeaderInstallPill();
    });

    topRow.append(msg, downloadBtn, toggleBtn, closeBtn);
    wrap.append(topRow, stepsBox);
    bar.insertAdjacentElement('afterend', wrap);
  }

  function renderUpdateBanner(installedVersion) {
    const cleanInput = extractSemver(installedVersion);
    if (cleanInput) {
      lastKnownInstalledVersion = pickNewerVersion(lastKnownInstalledVersion, cleanInput);
    }

    const state = getInstalledState();
    const currentInstalled = cleanInput || state.version;

    if (state.installed) {
      if (installCheckTimer) {
        clearTimeout(installCheckTimer);
        installCheckTimer = null;
      }
      removeInstallUI();
    }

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
      if (
        existingBar.dataset.version === latestExtVersion &&
        existingBar.dataset.installed === currentInstalled
      ) {
        return;
      }
      existingBar.remove();
    }
    if (!bar.isConnected) return;

    const upd = document.createElement('div');
    upd.id = 'vandeExtUpdateBar';
    upd.className = 'vande-ext-update-bar';
    upd.dataset.version = latestExtVersion;
    upd.dataset.installed = currentInstalled;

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

  function applyResolvedLatestVersion(resolvedVer, resolvedUrl) {
    if (!resolvedVer) return;
    if (resolvedUrl) latestDownloadUrl = resolvedUrl;
    latestExtVersion = resolvedVer;
    saveCachedLatestMeta(latestExtVersion, latestDownloadUrl);

    const state = getInstalledState();
    if (state.installed && state.version) {
      renderUpdateBanner(state.version);
    } else {
      updateInstallBannerMetadata();
    }
  }

  async function fetchReleaseMetadata() {
    lastReleaseApiAt = Date.now();
    const resp = await fetch(`${GITHUB_RELEASE_API}?_=${Date.now()}`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store'
    });
    if (!resp.ok) return { ok: false, version: '', downloadUrl: '' };

    const data = await resp.json();
    const haystack = `${data.name || ''} ${data.body || ''}`;
    const match =
      haystack.match(/\(v(\d+\.\d+(?:\.\d+)*)\)/i) ||
      haystack.match(/\bv(\d+\.\d+(?:\.\d+)+)\b/i);
    const version = match && match[1] ? match[1] : '';

    let downloadUrl = '';
    if (Array.isArray(data.assets)) {
      const zipAsset = data.assets.find(
        (a) => a && typeof a.browser_download_url === 'string' && /\.zip$/i.test(a.name || '')
      );
      if (zipAsset) downloadUrl = zipAsset.browser_download_url;
    }
    return { ok: true, version, downloadUrl };
  }

  async function fetchManifestVersion() {
    for (const baseUrl of [RAW_MANIFEST_URL, JSDELIVR_MANIFEST_URL]) {
      try {
        const resp = await fetch(`${baseUrl}?_=${Date.now()}`, { cache: 'no-store' });
        if (resp.ok) {
          const manifest = await resp.json();
          const ver = extractSemver(manifest && manifest.version);
          if (ver) return { ok: true, version: ver };
        }
      } catch (_) {}
    }
    return { ok: false, version: '' };
  }

  function clearBuildCatchupTimer() {
    if (buildCatchupTimer) {
      clearTimeout(buildCatchupTimer);
      buildCatchupTimer = null;
    }
    buildCatchupAttempts = 0;
  }

  function scheduleBuildCatchupPoll(targetManifestVer) {
    if (buildCatchupTimer) return;

    const poll = async () => {
      buildCatchupTimer = null;
      buildCatchupAttempts++;
      try {
        const rel = await fetchReleaseMetadata();
        if (rel.ok && rel.version && !isVersionOlder(rel.version, targetManifestVer)) {
          clearBuildCatchupTimer();
          applyResolvedLatestVersion(rel.version, rel.downloadUrl);
          return;
        }
      } catch (_) {}

      // After ~20s (4 checks), Auto-Zip has finished uploading even if GitHub's API JSON is still edge-cached
      if (buildCatchupAttempts >= 4) {
        clearBuildCatchupTimer();
        applyResolvedLatestVersion(targetManifestVer, latestDownloadUrl);
        return;
      }

      buildCatchupTimer = setTimeout(poll, 5000);
    };

    buildCatchupTimer = setTimeout(poll, 5000);
  }

  async function syncLatestVersionFromGitHub(options = {}) {
    const { checkReleaseApi = true } = options;
    if (syncInFlight) return;
    syncInFlight = true;
    lastSyncAt = Date.now();

    try {
      const tasks = [
        fetchManifestVersion().catch(() => ({ ok: false, version: '' })),
        checkReleaseApi
          ? fetchReleaseMetadata().catch(() => ({ ok: false, version: '', downloadUrl: '' }))
          : Promise.resolve({ ok: false, skipped: true, version: '', downloadUrl: '' })
      ];

      const [manifestRes, releaseRes] = await Promise.all(tasks);
      const manifestVer = manifestRes.version;
      let releaseVer = releaseRes.version;
      let downloadUrl = releaseRes.downloadUrl;

      // If this was a zero-quota background manifest check and manifest bumped, confirm Release API once
      if (!checkReleaseApi && manifestVer && (!latestExtVersion || isVersionOlder(latestExtVersion, manifestVer))) {
        try {
          const freshRel = await fetchReleaseMetadata();
          if (freshRel.ok) {
            releaseVer = freshRel.version;
            downloadUrl = freshRel.downloadUrl;
          }
        } catch (_) {}
      }

      if (releaseRes.ok && releaseVer) {
        if (manifestVer && isVersionOlder(releaseVer, manifestVer)) {
          // A new commit just landed on main and Auto-Zip Action is packaging it right now
          applyResolvedLatestVersion(releaseVer, downloadUrl);
          scheduleBuildCatchupPoll(manifestVer);
        } else {
          clearBuildCatchupTimer();
          applyResolvedLatestVersion(releaseVer, downloadUrl);
        }
      } else if (manifestVer) {
        applyResolvedLatestVersion(pickNewerVersion(latestExtVersion, manifestVer), downloadUrl);
      } else if (latestExtVersion) {
        applyResolvedLatestVersion(latestExtVersion, latestDownloadUrl);
      }
    } finally {
      syncInFlight = false;
    }
  }

  function scheduleInstallCheckIfDisconnected() {
    const state = getInstalledState();
    if (state.installed) {
      renderUpdateBanner(state.version);
      return;
    }
    if (installCheckTimer) clearTimeout(installCheckTimer);
    installCheckTimer = setTimeout(() => {
      installCheckTimer = null;
      const current = getInstalledState();
      if (current.installed) renderUpdateBanner(current.version);
      else renderInstallBanner();
    }, 1200);
  }

  function observeExtensionConnection() {
    if (typeof MutationObserver === 'undefined') return;

    // Keep observers persistent so late badge text ("v3.1.5") or live extension reloads always update immediately
    const attrObserver = new MutationObserver(() => {
      const state = getInstalledState();
      if (state.installed) renderUpdateBanner(state.version);
    });
    attrObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-vande-sister-ext']
    });

    const badge = document.getElementById('extConnBadge');
    if (badge) {
      const badgeObserver = new MutationObserver(() => {
        const state = getInstalledState();
        if (state.installed) renderUpdateBanner(state.version);
      });
      badgeObserver.observe(badge, { childList: true, characterData: true, subtree: true });
    }

    // Boot-time safety checks in case app.js populates #extConnBadge slightly after mount
    for (const delayMs of [350, 1200, 2600]) {
      setTimeout(() => {
        const state = getInstalledState();
        if (state.installed && state.version) renderUpdateBanner(state.version);
      }, delayMs);
    }
  }

  function startBackgroundLiveVersionWatch() {
    // 1. Single post-open catch-up at 20s (catches a GitHub Action finishing right after git push)
    setTimeout(() => {
      if (document.visibilityState === 'visible') {
        syncLatestVersionFromGitHub({ checkReleaseApi: true });
      }
    }, 20000);

    // 2. Zero-API-quota manifest poll every 2 minutes for tabs kept open before ARP / Tatkal
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncLatestVersionFromGitHub({ checkReleaseApi: false });
      }
    }, 120000);

    // 3. Re-check automatically when switching back to the portal tab
    const onTabActive = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSyncAt < 45000) return;
      const shouldHitReleaseApi = Date.now() - lastReleaseApiAt > 90000;
      syncLatestVersionFromGitHub({ checkReleaseApi: shouldHitReleaseApi });
    };

    document.addEventListener('visibilitychange', onTabActive);
    window.addEventListener('focus', onTabActive);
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
        observeExtensionConnection();
        scheduleInstallCheckIfDisconnected();
        syncLatestVersionFromGitHub({ checkReleaseApi: true });
        startBackgroundLiveVersionWatch();
        return;
      }
    }
    document.body.prepend(bar);
    observeExtensionConnection();
    scheduleInstallCheckIfDisconnected();
    syncLatestVersionFromGitHub({ checkReleaseApi: true });
    startBackgroundLiveVersionWatch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUnderHeader);
  } else {
    mountUnderHeader();
  }
})();
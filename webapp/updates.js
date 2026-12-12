(function initVandeHeaderTicker() {
  const TICKER_LABEL = 'IRCTC RULE';
  const TICKER_MESSAGE =
    'Aadhaar authentication on your IRCTC account is mandatory for booking opening-day ARP (60-day advance) and Tatkal train tickets — verify in IRCTC under My Account → Authenticate User before booking.';

  if (document.getElementById('vandeIrctcTicker')) return;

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
      padding-right: 56px;
    }
    .vande-ticker-dot {
      margin-left: 56px;
      color: #fb923c;
      font-weight: 800;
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
        return;
      }
    }
    document.body.prepend(bar);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUnderHeader);
  } else {
    mountUnderHeader();
  }
})();
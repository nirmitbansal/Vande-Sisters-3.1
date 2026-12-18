const attachedTabs = new Set();
const userCanceledTabs = new Set();
const inFlightBookingKeys = new Set();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

chrome.debugger.onDetach.addListener((source, reason) => {
  if (source && typeof source.tabId === 'number') {
    attachedTabs.delete(source.tabId);
    if (reason === 'canceled_by_user') {
      userCanceledTabs.add(source.tabId);
    }
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  attachedTabs.delete(tabId);
  userCanceledTabs.delete(tabId);
});

async function attachTab(tabId) {
  if (typeof tabId !== 'number' || userCanceledTabs.has(tabId)) return false;
  if (attachedTabs.has(tabId)) return true;

  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    attachedTabs.add(tabId);
    return true;
  } catch (err) {
    const msg = String(err && err.message ? err.message : err).toLowerCase();
    if (msg.includes('already attached')) {
      attachedTabs.add(tabId);
      return true;
    }
    return false;
  }
}

async function detachTab(tabId) {
  if (typeof tabId !== 'number') return;
  attachedTabs.delete(tabId);
  try {
    await chrome.debugger.detach({ tabId });
  } catch (_) {}
}

async function detachAllTabs() {
  const ids = new Set(attachedTabs);
  try {
    const targets = await chrome.debugger.getTargets();
    for (const t of targets) {
      if (t.attached && typeof t.tabId === 'number') {
        ids.add(t.tabId);
      }
    }
  } catch (_) {}

  for (const id of ids) {
    await detachTab(id);
  }
}

async function sendCdp(tabId, method, params) {
  const attached = await attachTab(tabId);
  if (!attached) return false;

  try {
    await chrome.debugger.sendCommand({ tabId }, method, params);
    return true;
  } catch (_) {
    attachedTabs.delete(tabId);
    if (userCanceledTabs.has(tabId)) return false;
    const reattached = await attachTab(tabId);
    if (!reattached) return false;
    try {
      await chrome.debugger.sendCommand({ tabId }, method, params);
      return true;
    } catch (_) {
      attachedTabs.delete(tabId);
      return false;
    }
  }
}

async function handleCdpClick(tabId, msg) {
  const x = Math.round(msg.x);
  const y = Math.round(msg.y);
  const holdMs = Math.max(0, Math.round(msg.holdMs || 0));

  if (!msg.skipApproachMove && typeof msg.prevX === 'number' && typeof msg.prevY === 'number') {
    const midX = Math.round((msg.prevX + x) / 2 + randInt(-5, 5));
    const midY = Math.round((msg.prevY + y) / 2 + randInt(-4, 4));
    await sendCdp(tabId, 'Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: midX,
      y: midY,
      button: 'none',
      buttons: 0
    });
    await sleep(randInt(5, 12));
  }

  const moved = await sendCdp(tabId, 'Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x,
    y,
    button: 'none',
    buttons: 0
  });
  if (!moved) return false;

  const pressed = await sendCdp(tabId, 'Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    buttons: 1,
    clickCount: 1
  });
  if (!pressed) return false;

  if (holdMs > 0) await sleep(holdMs);

  const released = await sendCdp(tabId, 'Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    buttons: 0,
    clickCount: 1
  });
  return released;
}

async function handleCdpKey(tabId, msg) {
  const key = msg.key || '';
  const code = msg.code || '';
  const keyCode = msg.keyCode || 0;
  const fast = Boolean(msg.fast);

  if (key === 'Enter') {
    const down = await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Enter',
      code: 'Enter',
      text: '\r',
      unmodifiedText: '\r',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13
    });
    if (!down) return false;
    await sleep(fast ? randInt(2, 5) : randInt(12, 24));
    return sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13
    });
  }

  const down = await sendCdp(tabId, 'Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode
  });
  if (!down) return false;
  await sleep(fast ? randInt(2, 5) : randInt(12, 22));
  return sendCdp(tabId, 'Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode
  });
}

async function handleCdpInsertText(tabId, text) {
  const str = String(text || '');
  if (!str) return true;
  return sendCdp(tabId, 'Input.insertText', { text: str });
}

async function handleCdpTypeText(tabId, text, fast = true) {
  const str = String(text || '');
  if (!str) return true;

  for (const ch of str) {
    let vk = 0;
    let code = '';
    if (/^[a-zA-Z]$/.test(ch)) {
      const upper = ch.toUpperCase();
      vk = upper.charCodeAt(0);
      code = `Key${upper}`;
    } else if (/^[0-9]$/.test(ch)) {
      vk = ch.charCodeAt(0);
      code = `Digit${ch}`;
    } else if (ch === ' ') {
      vk = 32;
      code = 'Space';
    }

    const down = await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: ch,
      code,
      text: ch,
      unmodifiedText: ch,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    if (!down) return false;

    await sleep(fast ? randInt(1, 3) : randInt(12, 24));
    await sendCdp(tabId, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: ch,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    await sleep(fast ? randInt(2, 4) : randInt(16, 34));
  }
  return true;
}

async function handleBookingConfirmedAlert(ticket) {
  if (!ticket || typeof ticket !== 'object') return { ok: false };

  const dedupeKey =
    ticket.dedupeKey ||
    ticket.pnr ||
    `${ticket.trainNumber || ''}|${ticket.travelDate || ''}|${ticket.fromStation || ''}|${ticket.toStation || ''}`;

  if (inFlightBookingKeys.has(dedupeKey)) return { ok: true, deduped: true };
  inFlightBookingKeys.add(dedupeKey);

  try {
    const store = await chrome.storage.local.get(['notifyConfig', 'sentBookingKeys', 'dashboardUrl']);
    const sentList = Array.isArray(store.sentBookingKeys) ? store.sentBookingKeys : [];
    if (sentList.includes(dedupeKey)) {
      return { ok: true, deduped: true };
    }

    const cfg = store.notifyConfig || {};
    let apiOrigin = cfg.apiOrigin || '';
    if (!apiOrigin && store.dashboardUrl) {
      try {
        apiOrigin = new URL(store.dashboardUrl).origin;
      } catch (_) {}
    }

    if (apiOrigin && cfg.familyPasscode && !apiOrigin.includes('localhost') && !apiOrigin.includes('127.0.0.1')) {
      try {
        const resp = await fetch(`${apiOrigin}/api/notify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-family-passcode': cfg.familyPasscode
          },
          body: JSON.stringify({
            kind: 'booking_success',
            ...ticket,
            dedupeKey
          })
        });

        if (resp.ok) {
          sentList.push(dedupeKey);
          await chrome.storage.local.set({
            pendingBookingAlert: null,
            sentBookingKeys: sentList.slice(-40)
          });
          return { ok: true, sentDirect: true };
        }
      } catch (_) {}
    }

    // Queue fallback so the web portal sends it automatically when open
    await chrome.storage.local.set({
      pendingBookingAlert: { ...ticket, dedupeKey }
    });
    return { ok: true, queuedForWebTab: true };
  } finally {
    inFlightBookingKeys.delete(dedupeKey);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender && sender.tab ? sender.tab.id : null;
  if (!msg || !msg.type) return false;

  if (msg.type === 'CDP_ATTACH') {
    attachTab(tabId).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_DETACH') {
    detachTab(tabId).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'CDP_CLICK') {
    handleCdpClick(tabId, msg).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_KEY') {
    handleCdpKey(tabId, msg).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_INSERT_TEXT') {
    handleCdpInsertText(tabId, msg.text).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'CDP_TYPE_TEXT') {
    handleCdpTypeText(tabId, msg.text, msg.fast !== false).then((ok) => sendResponse({ ok }));
    return true;
  }

  if (msg.type === 'BOOKING_CONFIRMED') {
    handleBookingConfirmedAlert(msg.ticket).then((res) => sendResponse(res));
    return true;
  }

  return false;
});

chrome.storage.onChanged.addListener((changes) => {
  if (!changes.armed) return;
  if (changes.armed.newValue) {
    userCanceledTabs.clear();
    chrome.storage.local.set({ paymentStarted: false, agentAlert: null });
  } else {
    detachAllTabs();
  }
});
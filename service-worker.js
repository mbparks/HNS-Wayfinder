import {
  DEFAULT_SETTINGS,
  VERSION,
  isDnsResolutionError,
  isGatewayHostname,
  isHnsCandidateHostname,
  normalizeUserUrl,
  toGatewayUrl
} from "./lib/core.js";
import { CLASSIFICATION, classifyHandshakeName } from "./lib/resolver.js";

const navigationTargets = new Map();
const recentErrors = new Map();
const resolverCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const current = await chrome.storage.local.get(null);
  const missing = Object.fromEntries(
    Object.entries(DEFAULT_SETTINGS).filter(([key]) => current[key] === undefined)
  );
  if (Object.keys(missing).length) {
    await chrome.storage.local.set(missing);
  }

  chrome.omnibox.setDefaultSuggestion({
    description: "Open <match>%s</match> as a Handshake web address"
  });

  if (reason === "install") {
    await chrome.tabs.create({ url: chrome.runtime.getURL("onboarding.html") });
  }
});

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId === 0) {
    navigationTargets.set(details.tabId, details.url);
  }
});

chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId === 0) {
    navigationTargets.set(details.tabId, details.url);
  }
});

chrome.webNavigation.onErrorOccurred.addListener(
  (details) => {
    void handleNavigationError(details);
  },
  { url: [{ schemes: ["http", "https"] }] }
);

chrome.tabs.onRemoved.addListener((tabId) => {
  navigationTargets.delete(tabId);
  void chrome.storage.session.remove(interstitialKey(tabId));
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    void updateBadge(tabId, changeInfo.url);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await updateBadge(tabId, tab.url || "");
  } catch {
    // The tab may have closed between activation and lookup.
  }
});

chrome.omnibox.onInputEntered.addListener((text, disposition) => {
  void openOmniboxUrl(text, disposition);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  void handleMessage(message, sender)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
  return true;
});

async function handleNavigationError(details) {
  if (
    details.frameId !== 0 ||
    details.tabId < 0 ||
    !isDnsResolutionError(details.error) ||
    navigationTargets.get(details.tabId) !== details.url
  ) {
    return;
  }

  const settings = await getSettings();
  if (!settings.enabled) {
    return;
  }

  let failedUrl;
  try {
    failedUrl = normalizeUserUrl(details.url);
  } catch {
    return;
  }
  if (!isHnsCandidateHostname(failedUrl.hostname, settings.gatewayDomain)) {
    return;
  }

  const recentKey = `${details.tabId}:${details.url}`;
  const lastSeen = recentErrors.get(recentKey) || 0;
  if (Date.now() - lastSeen < 1500) {
    return;
  }
  recentErrors.set(recentKey, Date.now());

  const result = await classifyCached(failedUrl.hostname, settings.resolverTimeoutMs);
  if (
    navigationTargets.get(details.tabId) !== details.url ||
    result.classification !== CLASSIFICATION.HNS_ONLY
  ) {
    return;
  }

  if (settings.autoGateway) {
    await chrome.tabs.update(details.tabId, {
      url: toGatewayUrl(failedUrl, settings.gatewayDomain).href
    });
    return;
  }

  await chrome.storage.session.set({
    [interstitialKey(details.tabId)]: {
      originalUrl: failedUrl.href,
      result,
      createdAt: Date.now()
    }
  });
  await chrome.tabs.update(details.tabId, {
    url: chrome.runtime.getURL("interstitial.html")
  });
}

async function handleMessage(message, sender) {
  switch (message?.type) {
    case "CLASSIFY": {
      const url = normalizeUserUrl(message.url);
      const settings = await getSettings();
      if (!isHnsCandidateHostname(url.hostname, settings.gatewayDomain)) {
        throw new Error("That hostname is not eligible for Handshake fallback.");
      }
      return { result: await classifyCached(url.hostname, settings.resolverTimeoutMs) };
    }
    case "VISIT": {
      const url = normalizeUserUrl(message.url);
      await navigateTarget(message.tabId, url.href);
      return { url: url.href };
    }
    case "OPEN_GATEWAY": {
      const settings = await getSettings();
      const source = message.url || (await getInterstitialState(sender, message.tabId))?.originalUrl;
      const gatewayUrl = toGatewayUrl(source, settings.gatewayDomain);
      await navigateTarget(message.tabId ?? sender.tab?.id, gatewayUrl.href);
      return { url: gatewayUrl.href };
    }
    case "GET_INTERSTITIAL": {
      const state = await getInterstitialState(sender, message.tabId);
      if (!state) {
        throw new Error("The Handshake navigation context has expired.");
      }
      return { state };
    }
    case "RETRY_NATIVE": {
      const state = await getInterstitialState(sender, message.tabId);
      if (!state) {
        throw new Error("The Handshake navigation context has expired.");
      }
      await navigateTarget(message.tabId ?? sender.tab?.id, state.originalUrl);
      return { url: state.originalUrl };
    }
    case "OPEN_SECURE_DNS":
      await chrome.tabs.create({ url: "chrome://settings/security" });
      return {};
    case "OPEN_OPTIONS":
      await chrome.runtime.openOptionsPage();
      return {};
    case "GET_VERSION":
      return { version: VERSION };
    case "CLEAR_CACHE":
      resolverCache.clear();
      return {};
    default:
      throw new Error("Unknown extension request.");
  }
}

async function classifyCached(hostname, timeoutMs) {
  const key = hostname.toLowerCase();
  const cached = resolverCache.get(key);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    return cached.result;
  }
  const result = await classifyHandshakeName(key, { timeoutMs });
  resolverCache.set(key, { result, savedAt: Date.now() });
  return result;
}

async function openOmniboxUrl(text, disposition) {
  try {
    const url = normalizeUserUrl(text).href;
    if (disposition === "currentTab") {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      await navigateTarget(tab?.id, url);
    } else {
      await chrome.tabs.create({ url, active: disposition !== "newBackgroundTab" });
    }
  } catch {
    // Chrome retains the current page when invalid omnibox input is submitted.
  }
}

async function navigateTarget(tabId, url) {
  if (Number.isInteger(tabId)) {
    await chrome.tabs.update(tabId, { url });
  } else {
    await chrome.tabs.create({ url });
  }
}

async function getInterstitialState(sender, explicitTabId) {
  const tabId = explicitTabId ?? sender.tab?.id;
  if (!Number.isInteger(tabId)) {
    return null;
  }
  const key = interstitialKey(tabId);
  const stored = await chrome.storage.session.get(key);
  const state = stored[key];
  if (!state || Date.now() - state.createdAt > 15 * 60 * 1000) {
    await chrome.storage.session.remove(key);
    return null;
  }
  return state;
}

async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

async function updateBadge(tabId, url) {
  const settings = await getSettings();
  let text = "";
  let color = "#64748b";
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "chrome-extension:" && parsed.pathname.endsWith("/interstitial.html")) {
      text = "HNS";
      color = "#0f766e";
    } else if (isGatewayHostname(parsed.hostname, settings.gatewayDomain)) {
      text = "HNS";
      color = "#c2410c";
    }
  } catch {
    // Non-URL tabs simply have no badge.
  }
  await chrome.action.setBadgeText({ tabId, text });
  if (text) {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
  }
}

function interstitialKey(tabId) {
  return `interstitial:${tabId}`;
}

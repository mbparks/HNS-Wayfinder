import {
  DEFAULT_SETTINGS,
  HNS_DOH_ENDPOINT,
  normalizeGatewayDomain,
  normalizeUserUrl
} from "./lib/core.js";
import { CLASSIFICATION } from "./lib/resolver.js";

const elements = {
  enabled: document.querySelector("#enabled"),
  autoGateway: document.querySelector("#auto-gateway"),
  gateway: document.querySelector("#gateway-domain"),
  copy: document.querySelector("#copy-doh"),
  dnsSettings: document.querySelector("#open-dns-settings"),
  clearCache: document.querySelector("#clear-cache"),
  testName: document.querySelector("#test-name"),
  testButton: document.querySelector("#test-button"),
  testStatus: document.querySelector("#test-status"),
  testStatusText: document.querySelector("#test-status-text"),
  save: document.querySelector("#save"),
  reset: document.querySelector("#reset"),
  saveState: document.querySelector("#save-state")
};

void loadSettings();

document.querySelector("#version").textContent = `v${chrome.runtime.getManifest().version}`;

elements.save.addEventListener("click", () => void saveSettings());
elements.reset.addEventListener("click", () => void resetSettings());
elements.copy.addEventListener("click", () => void copyEndpoint());
elements.dnsSettings.addEventListener("click", () => void sendMessage({ type: "OPEN_SECURE_DNS" }));
elements.clearCache.addEventListener("click", async () => {
  await sendMessage({ type: "CLEAR_CACHE" });
  showSaveState("Resolver cache cleared.");
});
elements.testButton.addEventListener("click", () => void testName());

async function loadSettings() {
  const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
  elements.enabled.checked = Boolean(settings.enabled);
  elements.autoGateway.checked = Boolean(settings.autoGateway);
  elements.gateway.value = settings.gatewayDomain;
}

async function saveSettings() {
  try {
    const gatewayDomain = normalizeGatewayDomain(elements.gateway.value);
    await chrome.storage.local.set({
      enabled: elements.enabled.checked,
      autoGateway: elements.autoGateway.checked,
      gatewayDomain
    });
    elements.gateway.value = gatewayDomain;
    showSaveState("Settings saved.");
  } catch (error) {
    showSaveState(error.message, true);
  }
}

async function resetSettings() {
  await chrome.storage.local.set(DEFAULT_SETTINGS);
  await loadSettings();
  await sendMessage({ type: "CLEAR_CACHE" });
  showSaveState("Defaults restored.");
}

async function testName() {
  elements.testButton.disabled = true;
  setTestStatus("Checking both DNS roots…", "neutral");
  try {
    normalizeUserUrl(elements.testName.value);
    const response = await sendMessage({ type: "CLASSIFY", url: elements.testName.value });
    const { result } = response;
    if (result.classification === CLASSIFICATION.HNS_ONLY) {
      setTestStatus(`${result.hostname} is confirmed as Handshake-only.`, "good");
    } else if (result.classification === CLASSIFICATION.BOTH_ROOTS) {
      setTestStatus(`${result.hostname} resolves in both roots; automatic routing is blocked.`, "warn");
    } else if (result.classification === CLASSIFICATION.NOT_FOUND) {
      setTestStatus(`${result.hostname} did not return a Handshake web address.`, "bad");
    } else {
      setTestStatus("The result is indeterminate because a resolver was unavailable.", "warn");
    }
  } catch (error) {
    setTestStatus(error.message, "bad");
  } finally {
    elements.testButton.disabled = false;
  }
}

async function copyEndpoint() {
  try {
    await navigator.clipboard.writeText(HNS_DOH_ENDPOINT);
    elements.copy.textContent = "Copied";
  } catch {
    elements.copy.textContent = "Copy failed";
  }
}

function setTestStatus(text, tone) {
  elements.testStatus.dataset.tone = tone;
  elements.testStatusText.textContent = text;
}

function showSaveState(text, isError = false) {
  elements.saveState.textContent = text;
  elements.saveState.style.color = isError ? "var(--danger)" : "var(--muted)";
  window.setTimeout(() => {
    if (elements.saveState.textContent === text) {
      elements.saveState.textContent = "";
    }
  }, 3000);
}

async function sendMessage(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.error || "The extension could not complete that request.");
  }
  return response;
}

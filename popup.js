import {
  DEFAULT_SETTINGS,
  VERSION,
  isGatewayHostname,
  normalizeUserUrl,
  originalUrlFromGateway
} from "./lib/core.js";
import { CLASSIFICATION } from "./lib/resolver.js";

const elements = {
  form: document.querySelector("#address-form"),
  address: document.querySelector("#address"),
  check: document.querySelector("#check-name"),
  gateway: document.querySelector("#open-gateway"),
  options: document.querySelector("#open-options"),
  autoGateway: document.querySelector("#auto-gateway"),
  status: document.querySelector("#status"),
  statusText: document.querySelector("#status-text"),
  version: document.querySelector("#version")
};

let activeTabId;

void initialize();

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  void visitAddress();
});

elements.check.addEventListener("click", () => void checkAddress());
elements.gateway.addEventListener("click", () => void openGateway());
elements.options.addEventListener("click", () => void sendMessage({ type: "OPEN_OPTIONS" }));
elements.autoGateway.addEventListener("change", async () => {
  await chrome.storage.local.set({ autoGateway: elements.autoGateway.checked });
  setStatus(
    elements.autoGateway.checked
      ? "Automatic gateway fallback is on. Gateway traffic is not end-to-end private."
      : "Automatic gateway fallback is off.",
    elements.autoGateway.checked ? "warn" : "good"
  );
});

async function initialize() {
  elements.version.textContent = `v${chrome.runtime.getManifest().version || VERSION}`;
  const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
  elements.autoGateway.checked = Boolean(settings.autoGateway);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab?.id;
  if (!tab?.url) {
    return;
  }

  try {
    const current = new URL(tab.url);
    if (current.protocol === "http:" || current.protocol === "https:") {
      if (isGatewayHostname(current.hostname, settings.gatewayDomain)) {
        elements.address.value = originalUrlFromGateway(current, settings.gatewayDomain)?.href || "par.ks";
        setStatus("This tab is using the configured gateway.", "warn");
      } else {
        elements.address.value = current.href;
      }
    }
  } catch {
    // Restricted and internal pages keep the example address.
  }
}

async function visitAddress() {
  setBusy(true);
  try {
    const url = normalizeUserUrl(elements.address.value);
    await sendMessage({ type: "VISIT", url: url.href, tabId: activeTabId });
    window.close();
  } catch (error) {
    setStatus(error.message, "bad");
  } finally {
    setBusy(false);
  }
}

async function checkAddress() {
  setBusy(true);
  setStatus("Checking both the Handshake and conventional DNS roots…", "neutral");
  try {
    const response = await sendMessage({ type: "CLASSIFY", url: elements.address.value });
    showClassification(response.result);
  } catch (error) {
    setStatus(error.message, "bad");
  } finally {
    setBusy(false);
  }
}

async function openGateway() {
  setBusy(true);
  try {
    const url = normalizeUserUrl(elements.address.value);
    await sendMessage({ type: "OPEN_GATEWAY", url: url.href, tabId: activeTabId });
    window.close();
  } catch (error) {
    setStatus(error.message, "bad");
  } finally {
    setBusy(false);
  }
}

function showClassification(result) {
  switch (result.classification) {
    case CLASSIFICATION.HNS_ONLY:
      setStatus(`${result.hostname} resolves in Handshake and is absent from conventional DNS.`, "good");
      break;
    case CLASSIFICATION.BOTH_ROOTS:
      setStatus(`${result.hostname} resolves in both roots. Wayfinder will not choose between a collision automatically.`, "warn");
      break;
    case CLASSIFICATION.NOT_FOUND:
      setStatus(`${result.hostname} did not return a web address from the Handshake resolver.`, "bad");
      break;
    default:
      setStatus("The resolvers could not establish the namespace safely. Try again later.", "warn");
  }
}

function setStatus(text, tone) {
  elements.status.dataset.tone = tone;
  elements.statusText.textContent = text;
}

function setBusy(busy) {
  elements.check.disabled = busy;
  elements.gateway.disabled = busy;
  elements.form.querySelector("button").disabled = busy;
}

async function sendMessage(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.error || "The extension could not complete that request.");
  }
  return response;
}

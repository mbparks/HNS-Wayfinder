import { DEFAULT_SETTINGS, HNS_DOH_ENDPOINT, getHostnameLabel } from "./lib/core.js";

const elements = {
  content: document.querySelector("#content"),
  errorCard: document.querySelector("#error-card"),
  errorText: document.querySelector("#error-text"),
  headline: document.querySelector("#headline"),
  target: document.querySelector("#target-url"),
  copy: document.querySelector("#copy-doh"),
  dnsSettings: document.querySelector("#open-dns-settings"),
  retry: document.querySelector("#retry-native"),
  gateway: document.querySelector("#continue-gateway"),
  autoGateway: document.querySelector("#auto-gateway"),
  options: document.querySelector("#open-options")
};

void initialize();

document.querySelector("#version").textContent = `v${chrome.runtime.getManifest().version}`;

elements.copy.addEventListener("click", () => void copyEndpoint());
elements.dnsSettings.addEventListener("click", () => void sendMessage({ type: "OPEN_SECURE_DNS" }));
elements.retry.addEventListener("click", () => void act({ type: "RETRY_NATIVE" }));
elements.gateway.addEventListener("click", () => void act({ type: "OPEN_GATEWAY" }));
elements.options.addEventListener("click", () => void sendMessage({ type: "OPEN_OPTIONS" }));
elements.autoGateway.addEventListener("change", () =>
  chrome.storage.local.set({ autoGateway: elements.autoGateway.checked })
);

async function initialize() {
  try {
    const [response, settings] = await Promise.all([
      sendMessage({ type: "GET_INTERSTITIAL" }),
      chrome.storage.local.get(DEFAULT_SETTINGS)
    ]);
    const { originalUrl } = response.state;
    elements.headline.textContent = `${getHostnameLabel(originalUrl)} is a Handshake name.`;
    elements.target.textContent = originalUrl;
    elements.autoGateway.checked = Boolean(settings.autoGateway);
    elements.content.hidden = false;
  } catch (error) {
    elements.errorText.textContent = error.message;
    elements.errorCard.hidden = false;
  }
}

async function act(message) {
  setButtonsDisabled(true);
  try {
    await sendMessage(message);
  } catch (error) {
    elements.errorText.textContent = error.message;
    elements.content.hidden = true;
    elements.errorCard.hidden = false;
  } finally {
    setButtonsDisabled(false);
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

function setButtonsDisabled(disabled) {
  elements.retry.disabled = disabled;
  elements.gateway.disabled = disabled;
}

async function sendMessage(message) {
  const response = await chrome.runtime.sendMessage(message);
  if (!response?.ok) {
    throw new Error(response?.error || "The extension could not complete that request.");
  }
  return response;
}

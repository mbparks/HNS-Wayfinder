import { HNS_DOH_ENDPOINT } from "./lib/core.js";

document.querySelector("#version").textContent = `v${chrome.runtime.getManifest().version}`;

document.querySelector("#copy-doh").addEventListener("click", async (event) => {
  try {
    await navigator.clipboard.writeText(HNS_DOH_ENDPOINT);
    event.currentTarget.textContent = "Copied";
  } catch {
    event.currentTarget.textContent = "Copy failed";
  }
});

document.querySelector("#open-dns-settings").addEventListener("click", () =>
  chrome.runtime.sendMessage({ type: "OPEN_SECURE_DNS" })
);

document.querySelector("#try-example").addEventListener("click", () =>
  chrome.tabs.create({ url: "http://par.ks/" })
);

document.querySelector("#open-options").addEventListener("click", () =>
  chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" })
);

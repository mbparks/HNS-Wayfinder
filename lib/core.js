export const VERSION = "0.1.0";

export const HNS_DOH_ENDPOINT = "https://hnsdoh.com/dns-query";
export const ICANN_DOH_ENDPOINT = "https://cloudflare-dns.com/dns-query";

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  autoGateway: false,
  gatewayDomain: "hns.to",
  resolverTimeoutMs: 5000
});

const BLOCKED_SPECIAL_USE_SUFFIXES = Object.freeze([
  ".example",
  ".invalid",
  ".local",
  ".localhost",
  ".onion",
  ".test"
]);

export function normalizeUserUrl(input) {
  const raw = String(input ?? "").trim();
  if (!raw) {
    throw new Error("Enter a Handshake name or URL.");
  }

  let candidate = raw;
  if (candidate.startsWith("//")) {
    candidate = `http:${candidate}`;
  } else if (!/^[a-z][a-z\d+.-]*:\/\//i.test(candidate)) {
    candidate = `http://${candidate}`;
  }

  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error("That does not look like a valid web address.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS addresses are supported.");
  }
  if (url.username || url.password) {
    throw new Error("Addresses containing usernames or passwords are not supported.");
  }
  if (!isDnsHostname(url.hostname)) {
    throw new Error("Enter a DNS name rather than an IP address or local host.");
  }

  url.hostname = trimTrailingDot(url.hostname.toLowerCase());
  return url;
}

export function normalizeGatewayDomain(value) {
  const raw = trimTrailingDot(String(value ?? "").trim().toLowerCase());
  if (!raw || raw.includes(":") || raw.includes("/") || raw.includes("@")) {
    throw new Error("Enter a gateway host such as hns.to.");
  }
  if (!isDnsHostname(raw) || !raw.includes(".")) {
    throw new Error("The gateway must be a fully qualified DNS hostname.");
  }
  return raw;
}

export function toGatewayUrl(input, gatewayDomain = DEFAULT_SETTINGS.gatewayDomain) {
  const original = input instanceof URL ? new URL(input.href) : normalizeUserUrl(input);
  const gateway = normalizeGatewayDomain(gatewayDomain);

  if (isGatewayHostname(original.hostname, gateway)) {
    return original;
  }
  if (original.port) {
    throw new Error("Gateway fallback does not support custom ports.");
  }

  original.protocol = "https:";
  original.hostname = `${trimTrailingDot(original.hostname)}.${gateway}`;
  original.port = "";
  return original;
}

export function isGatewayHostname(hostname, gatewayDomain = DEFAULT_SETTINGS.gatewayDomain) {
  const host = trimTrailingDot(String(hostname ?? "").toLowerCase());
  const gateway = normalizeGatewayDomain(gatewayDomain);
  return host.length > gateway.length + 1 && host.endsWith(`.${gateway}`);
}

export function originalUrlFromGateway(input, gatewayDomain = DEFAULT_SETTINGS.gatewayDomain) {
  const gatewayUrl = input instanceof URL ? new URL(input.href) : new URL(input);
  const gateway = normalizeGatewayDomain(gatewayDomain);
  if (!isGatewayHostname(gatewayUrl.hostname, gateway)) {
    return null;
  }

  gatewayUrl.hostname = gatewayUrl.hostname.slice(0, -(gateway.length + 1));
  gatewayUrl.protocol = "http:";
  gatewayUrl.port = "";
  return gatewayUrl;
}

export function isHnsCandidateHostname(hostname, gatewayDomain = DEFAULT_SETTINGS.gatewayDomain) {
  const host = trimTrailingDot(String(hostname ?? "").toLowerCase());
  if (!isDnsHostname(host) || isGatewayHostname(host, gatewayDomain)) {
    return false;
  }
  return !BLOCKED_SPECIAL_USE_SUFFIXES.some(
    (suffix) => host === suffix.slice(1) || host.endsWith(suffix)
  );
}

export function isDnsResolutionError(error) {
  return new Set([
    "net::ERR_DNS_MALFORMED_RESPONSE",
    "net::ERR_DNS_TIMED_OUT",
    "net::ERR_NAME_NOT_RESOLVED",
    "net::ERR_NAME_RESOLUTION_FAILED"
  ]).has(String(error ?? ""));
}

export function getHostnameLabel(urlLike) {
  try {
    return trimTrailingDot(new URL(urlLike).hostname);
  } catch {
    return "Handshake name";
  }
}

export function trimTrailingDot(value) {
  return String(value ?? "").replace(/\.+$/, "");
}

function isDnsHostname(hostname) {
  const host = trimTrailingDot(String(hostname ?? "").toLowerCase());
  if (!host || host === "localhost" || host.length > 253 || isIpLiteral(host)) {
    return false;
  }

  const labels = host.split(".");
  return labels.every(
    (label) =>
      label.length >= 1 &&
      label.length <= 63 &&
      /^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(label)
  );
}

function isIpLiteral(hostname) {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return true;
  }
  if (hostname.includes(":")) {
    return true;
  }
  const parts = hostname.split(".");
  return (
    parts.length === 4 &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255)
  );
}

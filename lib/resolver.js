import { buildDnsQuery, hasAddressAnswer, parseDnsResponse } from "./dns-wire.js";
import { HNS_DOH_ENDPOINT, ICANN_DOH_ENDPOINT } from "./core.js";

export const CLASSIFICATION = Object.freeze({
  HNS_ONLY: "hns-only",
  BOTH_ROOTS: "both-roots",
  NOT_FOUND: "not-found",
  INDETERMINATE: "indeterminate"
});

export async function classifyHandshakeName(hostname, options = {}) {
  const timeoutMs = Number(options.timeoutMs) || 5000;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const endpoints = {
    hns: options.hnsEndpoint || HNS_DOH_ENDPOINT,
    icann: options.icannEndpoint || ICANN_DOH_ENDPOINT
  };

  const [hnsResult, icannResult] = await Promise.all([
    resolveAddressRecords(endpoints.hns, hostname, { fetchImpl, timeoutMs }),
    resolveAddressRecords(endpoints.icann, hostname, { fetchImpl, timeoutMs })
  ]);

  let classification = CLASSIFICATION.INDETERMINATE;
  if (hnsResult.positive && icannResult.positive) {
    classification = CLASSIFICATION.BOTH_ROOTS;
  } else if (hnsResult.positive && icannResult.negative) {
    classification = CLASSIFICATION.HNS_ONLY;
  } else if (!hnsResult.positive && hnsResult.negative) {
    classification = CLASSIFICATION.NOT_FOUND;
  }

  return {
    hostname,
    classification,
    hns: summarizeResult(hnsResult),
    icann: summarizeResult(icannResult),
    checkedAt: new Date().toISOString()
  };
}

export async function resolveAddressRecords(endpoint, hostname, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = Number(options.timeoutMs) || 5000;
  const outcomes = await Promise.allSettled(
    ["A", "AAAA"].map((type) => queryDnsOverHttps(endpoint, hostname, type, { fetchImpl, timeoutMs }))
  );

  const responses = [];
  const errors = [];
  outcomes.forEach((outcome, index) => {
    if (outcome.status === "fulfilled") {
      responses.push({ type: index === 0 ? "A" : "AAAA", response: outcome.value });
    } else {
      errors.push(outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason));
    }
  });

  const positive = responses.some(({ type, response }) => hasAddressAnswer(response, type));
  const negative =
    !positive &&
    (responses.some(({ response }) => response.rcode === 3) ||
      (responses.length === 2 && responses.every(({ response }) => response.rcode === 0)));

  return {
    reachable: responses.length > 0,
    positive,
    negative,
    rcodes: responses.map(({ response }) => response.rcode),
    errors
  };
}

export async function queryDnsOverHttps(endpoint, hostname, type, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = Number(options.timeoutMs) || 5000;
  const query = buildDnsQuery(hostname, type);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/dns-message",
        "Content-Type": "application/dns-message"
      },
      body: query,
      cache: "no-store",
      redirect: "error",
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`Resolver returned HTTP ${response.status}.`);
    }
    const contentType = response.headers?.get?.("content-type") || "";
    if (contentType && !contentType.toLowerCase().includes("application/dns-message")) {
      throw new Error("Resolver returned an unexpected content type.");
    }
    const parsed = parseDnsResponse(await response.arrayBuffer());
    const queryId = new DataView(query.buffer, query.byteOffset, query.byteLength).getUint16(0);
    if (!parsed.response || parsed.id !== queryId) {
      throw new Error("Resolver returned a mismatched DNS response.");
    }
    if (parsed.truncated) {
      throw new Error("Resolver returned a truncated DNS response.");
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

function summarizeResult(result) {
  return {
    reachable: result.reachable,
    positive: result.positive,
    negative: result.negative,
    rcodes: result.rcodes,
    error: result.errors[0] || null
  };
}

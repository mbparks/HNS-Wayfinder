import assert from "node:assert/strict";
import test from "node:test";

import {
  isDnsResolutionError,
  isGatewayHostname,
  isHnsCandidateHostname,
  normalizeGatewayDomain,
  normalizeUserUrl,
  originalUrlFromGateway,
  toGatewayUrl
} from "../lib/core.js";

test("normalizes a bare Handshake name and preserves its path", () => {
  const url = normalizeUserUrl("par.ks/about?q=1#map");
  assert.equal(url.href, "http://par.ks/about?q=1#map");
});

test("preserves an explicit HTTPS URL", () => {
  assert.equal(normalizeUserUrl("https://par.ks/").href, "https://par.ks/");
});

test("rejects unsupported schemes, credentials, and IP literals", () => {
  assert.throws(() => normalizeUserUrl("ftp://par.ks"), /HTTP and HTTPS/);
  assert.throws(() => normalizeUserUrl("http://user:pass@par.ks"), /usernames or passwords/);
  assert.throws(() => normalizeUserUrl("127.0.0.1"), /DNS name/);
});

test("converts a Handshake URL to a gateway URL", () => {
  const result = toGatewayUrl("http://par.ks/about?q=1#map", "hns.to");
  assert.equal(result.href, "https://par.ks.hns.to/about?q=1#map");
  assert.equal(isGatewayHostname(result.hostname, "hns.to"), true);
});

test("does not add the gateway suffix twice", () => {
  assert.equal(toGatewayUrl("https://par.ks.hns.to/a").href, "https://par.ks.hns.to/a");
});

test("recovers the original HTTP address from a gateway address", () => {
  const original = originalUrlFromGateway("https://par.ks.hns.to/about", "hns.to");
  assert.equal(original?.href, "http://par.ks/about");
});

test("validates gateway hostnames", () => {
  assert.equal(normalizeGatewayDomain("HNS.TO."), "hns.to");
  assert.throws(() => normalizeGatewayDomain("https://hns.to/path"), /gateway host/);
});

test("filters special-use and gateway names from Handshake fallback", () => {
  assert.equal(isHnsCandidateHostname("par.ks"), true);
  assert.equal(isHnsCandidateHostname("printer.local"), false);
  assert.equal(isHnsCandidateHostname("par.ks.hns.to"), false);
});

test("recognizes only DNS navigation errors", () => {
  assert.equal(isDnsResolutionError("net::ERR_NAME_NOT_RESOLVED"), true);
  assert.equal(isDnsResolutionError("net::ERR_CONNECTION_REFUSED"), false);
});

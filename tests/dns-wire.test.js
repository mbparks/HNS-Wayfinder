import assert from "node:assert/strict";
import test from "node:test";

import { buildDnsQuery, hasAddressAnswer, parseDnsResponse } from "../lib/dns-wire.js";
import { makeDnsResponse } from "./helpers.js";

test("builds a recursive A query", () => {
  const query = buildDnsQuery("par.ks", "A", 0x1234);
  const view = new DataView(query.buffer, query.byteOffset, query.byteLength);
  assert.equal(view.getUint16(0), 0x1234);
  assert.equal(view.getUint16(2), 0x0100);
  assert.equal(view.getUint16(4), 1);
  assert.deepEqual([...query.slice(12, 20)], [3, 112, 97, 114, 2, 107, 115, 0]);
  assert.equal(view.getUint16(query.length - 4), 1);
});

test("parses a compressed positive A response", () => {
  const query = buildDnsQuery("par.ks", "A", 0x4242);
  const response = parseDnsResponse(makeDnsResponse(query, { type: 1 }));
  assert.equal(response.id, 0x4242);
  assert.equal(response.rcode, 0);
  assert.equal(response.answers.length, 1);
  assert.equal(response.answers[0].name, "par.ks");
  assert.equal(hasAddressAnswer(response, "A"), true);
  assert.equal(hasAddressAnswer(response, "AAAA"), false);
});

test("parses an NXDOMAIN response", () => {
  const query = buildDnsQuery("missing.ks", "A", 9);
  const response = parseDnsResponse(makeDnsResponse(query, { rcode: 3, answer: false }));
  assert.equal(response.rcode, 3);
  assert.equal(response.answers.length, 0);
});

test("rejects malformed and truncated DNS messages", () => {
  assert.throws(() => parseDnsResponse(new Uint8Array([1, 2, 3])), /shorter than/);
  const query = buildDnsQuery("par.ks", "A", 2);
  const response = makeDnsResponse(query, { type: 1 });
  assert.throws(() => parseDnsResponse(response.slice(0, response.length - 2)), /ended unexpectedly/);
});

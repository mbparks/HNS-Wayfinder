import assert from "node:assert/strict";
import test from "node:test";

import { CLASSIFICATION, classifyHandshakeName } from "../lib/resolver.js";
import { makeDnsResponse } from "./helpers.js";

test("classifies a Handshake-only result", async () => {
  const result = await classifyHandshakeName("par.ks", {
    hnsEndpoint: "https://hns.test/dns-query",
    icannEndpoint: "https://icann.test/dns-query",
    fetchImpl: resolverFetch({ hns: true, icann: false })
  });
  assert.equal(result.classification, CLASSIFICATION.HNS_ONLY);
  assert.equal(result.hns.positive, true);
  assert.equal(result.icann.positive, false);
});

test("classifies a name found in both roots as a collision", async () => {
  const result = await classifyHandshakeName("collision.example", {
    hnsEndpoint: "https://hns.test/dns-query",
    icannEndpoint: "https://icann.test/dns-query",
    fetchImpl: resolverFetch({ hns: true, icann: true })
  });
  assert.equal(result.classification, CLASSIFICATION.BOTH_ROOTS);
});

test("does not classify an unavailable conventional resolver as HNS-only", async () => {
  const result = await classifyHandshakeName("par.ks", {
    hnsEndpoint: "https://hns.test/dns-query",
    icannEndpoint: "https://icann.test/dns-query",
    fetchImpl: resolverFetch({ hns: true, icann: "error" })
  });
  assert.equal(result.classification, CLASSIFICATION.INDETERMINATE);
});

test("does not treat a partial no-data conventional result as proven absence", async () => {
  const result = await classifyHandshakeName("par.ks", {
    hnsEndpoint: "https://hns.test/dns-query",
    icannEndpoint: "https://icann.test/dns-query",
    fetchImpl: resolverFetch({ hns: true, icann: "partial" })
  });
  assert.equal(result.classification, CLASSIFICATION.INDETERMINATE);
});

test("classifies an absent Handshake address as not found", async () => {
  const result = await classifyHandshakeName("missing.ks", {
    hnsEndpoint: "https://hns.test/dns-query",
    icannEndpoint: "https://icann.test/dns-query",
    fetchImpl: resolverFetch({ hns: false, icann: false })
  });
  assert.equal(result.classification, CLASSIFICATION.NOT_FOUND);
});

function resolverFetch(state) {
  return async (endpoint, request) => {
    const root = endpoint.includes("hns.test") ? "hns" : "icann";
    const query = request.body;
    const type = new DataView(query.buffer, query.byteOffset, query.byteLength).getUint16(query.length - 4);
    if (state[root] === "error" || (state[root] === "partial" && type === 28)) {
      throw new Error("resolver unavailable");
    }
    const positive = state[root] === true && type === 1;
    const body = makeDnsResponse(
      query,
      positive
        ? { type: 1 }
        : state[root] === "partial"
          ? { rcode: 0, answer: false }
          : { rcode: 3, answer: false }
    );
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/dns-message" },
      arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)
    };
  };
}

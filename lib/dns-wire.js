const RECORD_TYPES = Object.freeze({
  A: 1,
  NS: 2,
  CNAME: 5,
  SOA: 6,
  AAAA: 28
});

export function dnsTypeCode(type) {
  const code = typeof type === "number" ? type : RECORD_TYPES[String(type).toUpperCase()];
  if (!Number.isInteger(code) || code < 1 || code > 65535) {
    throw new Error(`Unsupported DNS record type: ${type}`);
  }
  return code;
}

export function buildDnsQuery(hostname, type = "A", id = randomQueryId()) {
  const name = encodeDnsName(hostname);
  const bytes = new Uint8Array(12 + name.length + 4);
  const view = new DataView(bytes.buffer);

  view.setUint16(0, id);
  view.setUint16(2, 0x0100);
  view.setUint16(4, 1);
  bytes.set(name, 12);
  view.setUint16(12 + name.length, dnsTypeCode(type));
  view.setUint16(14 + name.length, 1);
  return bytes;
}

export function parseDnsResponse(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 12) {
    throw new Error("DNS response is shorter than its header.");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = view.getUint16(2);
  const counts = {
    questions: view.getUint16(4),
    answers: view.getUint16(6),
    authorities: view.getUint16(8),
    additionals: view.getUint16(10)
  };
  let offset = 12;

  for (let index = 0; index < counts.questions; index += 1) {
    offset = readDnsName(bytes, offset).nextOffset;
    assertAvailable(bytes, offset, 4);
    offset += 4;
  }

  const answers = [];
  const authorities = [];
  const additionals = [];
  offset = readRecords(bytes, view, offset, counts.answers, answers);
  offset = readRecords(bytes, view, offset, counts.authorities, authorities);
  readRecords(bytes, view, offset, counts.additionals, additionals);

  return {
    id: view.getUint16(0),
    rcode: flags & 0x000f,
    response: Boolean(flags & 0x8000),
    truncated: Boolean(flags & 0x0200),
    authenticatedData: Boolean(flags & 0x0020),
    counts,
    answers,
    authorities,
    additionals
  };
}

export function hasAddressAnswer(response, type) {
  const expected = dnsTypeCode(type);
  return response.rcode === 0 && response.answers.some((answer) => answer.type === expected);
}

function encodeDnsName(hostname) {
  const normalized = String(hostname ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!normalized) {
    throw new Error("DNS hostname is empty.");
  }

  const labels = normalized.split(".");
  const octets = [];
  for (const label of labels) {
    if (!/^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(label) || label.length > 63) {
      throw new Error(`Invalid DNS label: ${label}`);
    }
    octets.push(label.length);
    for (let index = 0; index < label.length; index += 1) {
      octets.push(label.charCodeAt(index));
    }
  }
  octets.push(0);
  if (octets.length > 255) {
    throw new Error("DNS hostname is too long.");
  }
  return Uint8Array.from(octets);
}

function readRecords(bytes, view, initialOffset, count, output) {
  let offset = initialOffset;
  for (let index = 0; index < count; index += 1) {
    const name = readDnsName(bytes, offset);
    offset = name.nextOffset;
    assertAvailable(bytes, offset, 10);
    const type = view.getUint16(offset);
    const recordClass = view.getUint16(offset + 2);
    const ttl = view.getUint32(offset + 4);
    const dataLength = view.getUint16(offset + 8);
    offset += 10;
    assertAvailable(bytes, offset, dataLength);
    output.push({
      name: name.name,
      type,
      class: recordClass,
      ttl,
      dataLength
    });
    offset += dataLength;
  }
  return offset;
}

function readDnsName(bytes, startOffset, depth = 0) {
  if (depth > 20) {
    throw new Error("DNS name compression pointer loop detected.");
  }

  const labels = [];
  let offset = startOffset;
  let nextOffset = startOffset;
  let jumped = false;

  while (true) {
    assertAvailable(bytes, offset, 1);
    const length = bytes[offset];

    if ((length & 0xc0) === 0xc0) {
      assertAvailable(bytes, offset, 2);
      const pointer = ((length & 0x3f) << 8) | bytes[offset + 1];
      if (pointer >= bytes.length) {
        throw new Error("DNS compression pointer is out of range.");
      }
      if (!jumped) {
        nextOffset = offset + 2;
      }
      const pointed = readDnsName(bytes, pointer, depth + 1);
      if (pointed.name) {
        labels.push(pointed.name);
      }
      jumped = true;
      break;
    }

    if (length === 0) {
      if (!jumped) {
        nextOffset = offset + 1;
      }
      break;
    }
    if ((length & 0xc0) !== 0 || length > 63) {
      throw new Error("DNS response contains an invalid label length.");
    }

    assertAvailable(bytes, offset + 1, length);
    let label = "";
    for (let index = 0; index < length; index += 1) {
      label += String.fromCharCode(bytes[offset + 1 + index]);
    }
    labels.push(label);
    offset += length + 1;
    if (!jumped) {
      nextOffset = offset;
    }
  }

  return { name: labels.filter(Boolean).join("."), nextOffset };
}

function assertAvailable(bytes, offset, length) {
  if (offset < 0 || length < 0 || offset + length > bytes.length) {
    throw new Error("DNS response ended unexpectedly.");
  }
}

function randomQueryId() {
  const bytes = new Uint16Array(1);
  globalThis.crypto.getRandomValues(bytes);
  return bytes[0];
}

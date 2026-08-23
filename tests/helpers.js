export function makeDnsResponse(queryInput, options = {}) {
  const query = queryInput instanceof Uint8Array ? queryInput : new Uint8Array(queryInput);
  const rcode = options.rcode ?? 0;
  const answer = options.answer ?? rcode === 0;
  const type = options.type ?? 1;
  const rdata = type === 28
    ? Uint8Array.from([0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
    : Uint8Array.from([192, 0, 2, 10]);
  const answerLength = answer ? 12 + rdata.length : 0;
  const response = new Uint8Array(query.length + answerLength);
  const view = new DataView(response.buffer);

  response.set(query);
  view.setUint16(2, 0x8180 | rcode);
  view.setUint16(6, answer ? 1 : 0);
  view.setUint16(8, 0);
  view.setUint16(10, 0);

  if (answer) {
    let offset = query.length;
    view.setUint16(offset, 0xc00c);
    view.setUint16(offset + 2, type);
    view.setUint16(offset + 4, 1);
    view.setUint32(offset + 6, 300);
    view.setUint16(offset + 10, rdata.length);
    response.set(rdata, offset + 12);
  }
  return response;
}

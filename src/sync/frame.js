const sizeBytes = 4;
const nothing = new Uint8Array(0);

/** A message between the phone and the computer: what it says, as JSON, and after it the bytes of a file, if it carries one. @param {object} head */
export function packFrame(head, body = nothing) {
  const text = new TextEncoder().encode(JSON.stringify(head));
  const bytes = new Uint8Array(sizeBytes + text.length + body.length);
  new DataView(bytes.buffer).setUint32(0, text.length);
  bytes.set(text, sizeBytes);
  bytes.set(body, sizeBytes + text.length);
  return bytes;
}

/** @param {Uint8Array} bytes @returns {{ head: any, body: Uint8Array }} */
export function readFrame(bytes) {
  const end = sizeBytes + new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
  if (end > bytes.length) throw new Error('Un mensaje cortado.');
  return { head: JSON.parse(new TextDecoder().decode(bytes.subarray(sizeBytes, end))), body: bytes.subarray(end) };
}

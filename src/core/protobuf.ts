/**
 * Minimal protobuf reader – just enough for the few Anki blobs the import needs
 * (media list, note type kind, card templates, deck → preset, preset FSRS parameters).
 * No schema: callers pick fields by number.
 */

export type PbValue = { field: number; wire: 0; num: number } | { field: number; wire: 2; bytes: Uint8Array } | { field: number; wire: 1 | 5; bytes: Uint8Array };

export function readVarint(buf: Uint8Array, pos: number): [number, number] {
  let result = 0;
  let mul = 1;
  for (;;) {
    if (pos >= buf.length) throw new Error('protobuf: truncated varint');
    const b = buf[pos++]!;
    result += (b & 0x7f) * mul;
    if (b < 0x80) return [result, pos];
    mul *= 128;
  }
}

/** Top-level fields of a message, in order. Throws on malformed input. */
export function readMessage(buf: Uint8Array): PbValue[] {
  const out: PbValue[] = [];
  let pos = 0;
  while (pos < buf.length) {
    const [key, p] = readVarint(buf, pos);
    pos = p;
    const field = Math.floor(key / 8);
    const wire = key & 7;
    if (wire === 0) {
      const [num, p2] = readVarint(buf, pos);
      pos = p2;
      out.push({ field, wire: 0, num });
    } else if (wire === 2) {
      const [len, p2] = readVarint(buf, pos);
      if (p2 + len > buf.length) throw new Error('protobuf: truncated bytes');
      out.push({ field, wire: 2, bytes: buf.subarray(p2, p2 + len) });
      pos = p2 + len;
    } else if (wire === 1 || wire === 5) {
      const n = wire === 1 ? 8 : 4;
      if (pos + n > buf.length) throw new Error('protobuf: truncated fixed');
      out.push({ field, wire, bytes: buf.subarray(pos, pos + n) });
      pos += n;
    } else {
      throw new Error(`protobuf: unsupported wire type ${wire}`);
    }
  }
  return out;
}

/** Like readMessage, but returns [] instead of throwing. */
export function tryReadMessage(buf: Uint8Array): PbValue[] {
  try {
    return readMessage(buf);
  } catch {
    return [];
  }
}

const utf8 = new TextDecoder();

export function pbString(msg: PbValue[], field: number): string | undefined {
  const v = msg.find((m) => m.field === field && m.wire === 2);
  return v && v.wire === 2 ? utf8.decode(v.bytes) : undefined;
}

export function pbNumber(msg: PbValue[], field: number): number | undefined {
  const v = msg.find((m) => m.field === field && m.wire === 0);
  return v && v.wire === 0 ? v.num : undefined;
}

export function pbBytes(msg: PbValue[], field: number): Uint8Array | undefined {
  const v = msg.find((m) => m.field === field && m.wire === 2);
  return v && v.wire === 2 ? v.bytes : undefined;
}

/** Packed little-endian float32s (a `repeated float` field). */
export function packedFloats(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: number[] = [];
  for (let i = 0; i + 4 <= bytes.length; i += 4) out.push(view.getFloat32(i, true));
  return out;
}

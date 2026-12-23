/** Minimal SCALE reader for Finney `subnetInfo_getAllDynamicInfo`. */

export class ScaleReader {
  readonly bytes: Uint8Array;
  pos = 0;

  constructor(bytes: Uint8Array | number[]) {
    this.bytes = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  }

  get remaining(): number {
    return this.bytes.length - this.pos;
  }

  readByte(): number {
    if (this.pos >= this.bytes.length) throw new RangeError("SCALE EOF");
    return this.bytes[this.pos++];
  }

  readBytes(len: number): Uint8Array {
    if (this.pos + len > this.bytes.length) throw new RangeError("SCALE EOF");
    const slice = this.bytes.subarray(this.pos, this.pos + len);
    this.pos += len;
    return slice;
  }

  readCompact(): number {
    const b0 = this.readByte();
    const mode = b0 & 0x03;
    if (mode === 0) return b0 >>> 2;
    if (mode === 1) {
      const b1 = this.readByte();
      return (b0 | (b1 << 8)) >>> 2;
    }
    if (mode === 2) {
      const b1 = this.readByte();
      const b2 = this.readByte();
      const b3 = this.readByte();
      return ((b0 >>> 2) | (b1 << 6) | (b2 << 14) | (b3 << 22)) >>> 0;
    }
    const byteLen = (b0 >>> 2) + 4;
    const raw = this.readBytes(byteLen);
    let value = 0;
    for (let i = byteLen - 1; i >= 0; i--) value = value * 256 + raw[i];
    return value;
  }

  readString(): string {
    const len = this.readCompact();
    return new TextDecoder().decode(this.readBytes(len));
  }

  /** DynamicInfo stores subnet names as Vec<Compact<u8>>, not plain Vec<u8>. */
  readCompactByteString(): string {
    const len = this.readCompact();
    const raw = new Uint8Array(len);
    for (let i = 0; i < len; i++) raw[i] = this.readCompact();
    return new TextDecoder().decode(raw);
  }
}

export interface ChainSubnetIdentity {
  name: string;
  github: string;
  url: string;
  description: string;
}

export interface ChainSubnet {
  netuid: number;
  name: string;
  tokenSymbol: string;
  identity: ChainSubnetIdentity | null;
}

function readIdentity(reader: ScaleReader): ChainSubnetIdentity {
  const name = reader.readString().trim();
  const github = reader.readString().trim();
  reader.readString(); // contact — omitted from the public directory
  const url = reader.readString().trim();
  reader.readString(); // discord
  const description = reader.readString().trim();
  reader.readString(); // logo
  reader.readString(); // additional
  return { name, github, url, description };
}

function readDynamicInfo(reader: ScaleReader): ChainSubnet {
  const netuid = reader.readCompact();
  reader.readBytes(64); // owner hotkey + coldkey
  const name = reader.readCompactByteString().trim();
  const tokenSymbol = reader.readCompactByteString().trim();
  for (let i = 0; i < 14; i++) reader.readCompact();
  const flag = reader.readByte();
  let identity: ChainSubnetIdentity | null = null;
  if (flag === 1) identity = readIdentity(reader);
  else if (flag !== 0) throw new Error("Invalid identity option " + flag);
  reader.readBytes(16); // moving price I96F32
  return { netuid, name, tokenSymbol, identity };
}

export function decodeAllDynamicInfo(bytes: Uint8Array | number[]): ChainSubnet[] {
  const reader = new ScaleReader(bytes);
  const count = reader.readCompact();
  const out: ChainSubnet[] = [];
  for (let i = 0; i < count; i++) {
    const flag = reader.readByte();
    if (flag === 0) continue;
    if (flag !== 1) throw new Error("Invalid dynamic-info option " + flag);
    out.push(readDynamicInfo(reader));
  }
  if (reader.remaining !== 0) {
    throw new Error("DynamicInfo trailing bytes: " + reader.remaining);
  }
  return out;
}

export function displayName(subnet: ChainSubnet): string {
  return subnet.identity?.name || subnet.name || "Unknown";
}

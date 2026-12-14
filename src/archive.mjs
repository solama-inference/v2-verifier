import assert from "node:assert/strict";
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

export const root = "6c6ed67c20e924933e8f32d72a0ecc0259ab31ac5a47e67622c09aeba704271f";
export const weightHash = "03747b53515a4d4eee0966f34764c5e8fc3400e2398920d9b59e2dee5013cde2";
const indexHash = "760682dfcaa1f5d566b21d739ca6636213cb819760edc445af15f87ab6a4639d";
const hash = (data) => createHash("sha256").update(data).digest("hex");
export const fixture = (name) => readFile(new URL("../fixtures/" + name, import.meta.url));
function decode(s) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  assert(typeof s === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,88}$/.test(s), "Invalid base58");
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(alphabet.indexOf(c));
  const bytes = [];
  while (n) {
    bytes.push(Number(n % 256n));
    n /= 256n;
  }
  for (const c of s) {
    if (c !== "1") break;
    bytes.push(0);
  }
  return Buffer.from(bytes.reverse());
}
const publisher = decode("8YbGGpfJXfnJhRLmWBcSyqwQECr6yvyGFfWFX2UhD3pY");
const noop = decode("noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV");
const signer = createPublicKey({
  key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), publisher]),
  format: "der",
  type: "spki",
});
export function loadIndex(raw, indexBytes) {
  assert(hash(raw) === root, "Manifest hash mismatch");
  assert(hash(indexBytes) === indexHash, "Index hash mismatch");
  const manifest = JSON.parse(raw);
  assert(manifest.weightHash === weightHash && manifest.version === 2);
  const parts = [
    ...manifest.parts,
    { id: 65, hash: root, bytes: raw.length, packets: Math.ceil(raw.length / 1000) },
  ];
  const index = JSON.parse(indexBytes);
  const seen = new Set();
  assert(index.length === 65 && parts.length === 65);
  for (const [i, spec] of parts.entries()) {
    assert(
      spec.id === i + 1 &&
        spec.packets === index[i].length &&
        spec.packets === Math.ceil(spec.bytes / 1000),
    );
    for (const [sig, slot] of index[i]) {
      assert(
        Number.isSafeInteger(slot) && slot > 0 && !seen.has(sig) && decode(sig).length === 64,
        "Invalid receipt",
      );
      seen.add(sig);
    }
  }
  assert(seen.size === 84872);
  return { parts, index, files: manifest.files };
}
export async function archive() {
  return loadIndex(...(await Promise.all([fixture("manifest.json"), fixture("index.json")])));
}
export function packet(bytes, signature, id, j) {
  assert(
    bytes.length >= 212 && bytes.length <= 1232 && bytes[0] === 1,
    "Unexpected wire format",
  );
  const msg = bytes.subarray(65),
    sig = bytes.subarray(1, 65);
  assert(sig.equals(decode(signature)), "Wrong signature");
  assert(
    msg.readUInt32BE(0) === 0x01000102 &&
      msg.subarray(4, 36).equals(publisher) &&
      msg.subarray(36, 68).equals(noop),
    "Unexpected signer or program",
  );
  assert(
    msg.subarray(100, 103).toString("hex") === "010100",
    "Expected a single Noop instruction",
  );
  const wide = msg[103] >= 128;
  assert(!wide || (msg[104] > 0 && msg[104] < 128), "Invalid length encoding");
  const n = wide ? (msg[103] & 127) + 128 * msg[104] : msg[103];
  const data = msg.subarray(wide ? 105 : 104);
  assert(data.length === n && n > 42 && n <= 1042, "Wrong payload length");
  assert(
    data.subarray(0, 7).equals(Buffer.from("SOLAMA2")) &&
      data.subarray(7, 39).toString("hex") === root,
    "Wrong archive",
  );
  assert(data[39] === id && data.readUInt16LE(40) === j, "Wrong packet coordinate");
  assert(verify(null, msg, signer, sig), "Invalid Ed25519 signature");
  return data.subarray(42);
}
export function assemble(a, id, wires) {
  const spec = a.parts[id - 1];
  assert(wires.length === spec.packets, "Unexpected packet count");
  const bytes = Buffer.concat(
    wires.map((wire, j) => packet(Buffer.from(wire, "base64"), a.index[id - 1][j][0], id, j)),
  );
  assert(bytes.length === spec.bytes && hash(bytes) === spec.hash, "Piece hash mismatch");
  if (id >= 62 && id <= 64) {
    const group = gunzipSync(bytes, { maxOutputLength: 64000000 });
    for (const f of a.files.filter((f) => f.id === id)) {
      const b = group.subarray(f.offset, f.offset + f.bytes);
      assert(b.length === f.bytes && hash(b) === f.hash, "Embedded file hash mismatch");
    }
  }
  return bytes;
}
export function weights(parts) {
  assert(parts.length === 61, "Expected 61 weight pieces");
  const result = Buffer.concat(parts);
  assert(result.length === 84190464 && hash(result) === weightHash, "Weight hash mismatch");
  return result;
}

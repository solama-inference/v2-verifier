import test from "node:test";
import assert from "node:assert/strict";
import { fixture, loadIndex, packet, assemble, weights } from "../src/archive.mjs";
const [raw, index, first, data] = await Promise.all(
  ["manifest.json", "index.json", "first.bin", "manifest-wires.json"].map(fixture),
);
const a = loadIndex(raw, index),
  wires = JSON.parse(data),
  sig = a.index[0][0][0];
test("all index rows correspond to manifest packet counts", () =>
  assert.equal(a.index.flat().length, 84872));
test("piece 65 reconstructs the exact manifest", () =>
  assert.deepEqual(assemble(a, 65, wires), raw));
test("first weight packet carries 1000 bytes", () =>
  assert.equal(packet(first, sig, 1, 0).length, 1000));
test("rejects altered index", () =>
  assert.throws(() => loadIndex(raw, index.subarray(1)), /Index hash/));
test("rejects altered manifest", () =>
  assert.throws(() => loadIndex(raw.subarray(1), index), /Manifest hash/));
test("rejects substitutions", () =>
  assert.throws(() => packet(first, a.index[0][1][0], 1, 0), /Wrong signature/));
test("rejects a bit flip", () => {
  const b = Buffer.from(first);
  b[400] ^= 1;
  assert.throws(() => packet(b, sig, 1, 0), /Ed25519/);
});
test("rejects a wrong packet coordinate", () =>
  assert.throws(() => packet(first, sig, 1, 256), /coordinate/));
test("rejects reordered packets", () =>
  assert.throws(() => assemble(a, 65, wires.toReversed()), /signature/));
test("rejects missing packets", () =>
  assert.throws(() => assemble(a, 65, wires.slice(1)), /packet count/));
test("rejects incomplete weights", () => assert.throws(() => weights([first]), /61/));

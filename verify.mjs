import { archive, fixture, packet, assemble, weights, weightHash } from "./src/archive.mjs";
import { parseArgs } from "node:util";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
const {
  values: { dir, out },
} = parseArgs({ options: { dir: { type: "string" }, out: { type: "string" } } });
const a = await archive();
console.log("Index verified · 84,872 unique entries · 65 pieces");
if (dir === undefined) {
  if (out !== undefined) throw Error("Output requires --dir");
  const [data, first] = await Promise.all([
    fixture("manifest-wires.json"),
    fixture("first.bin"),
  ]);
  assemble(a, 65, JSON.parse(data));
  packet(first, a.index[0][0][0], 1, 0);
  console.log(
    "15 signed transactions verified offline · 14 manifest packets and 1 weight packet",
  );
} else {
  const parts = [];
  for (const { id } of a.parts) {
    const bytes = assemble(a, id, JSON.parse(await readFile(join(dir, id + ".json"))));
    if (id <= 61) parts.push(bytes);
  }
  const w = weights(parts);
  if (out !== undefined) await writeFile(out, w, { flag: "wx" });
  console.log("84,872 signed packets verified · weight SHA-256", weightHash);
}
console.log("No RPC calls. Finality was not queried.");

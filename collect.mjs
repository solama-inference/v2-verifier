// Opt-in collection only. Read a user-selected endpoint from stdin, never from ambient configuration.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { archive, packet } from "./src/archive.mjs";
const {
  values: { dir, budget },
} = parseArgs({
  args: process.argv.slice(2),
  options: { dir: { type: "string" }, budget: { type: "string" } },
});
const cap = Number(budget);
if (!dir || !Number.isSafeInteger(cap) || cap < 2 || cap > 84873 || process.stdin.isTTY)
  throw Error(
    "Requires --dir, --budget 2..84873 and a piped archival RPC URL. See README for costs.",
  );
let input = "";
for await (const b of process.stdin) {
  input += b;
  if (input.length > 2048) throw Error("Unexpected input");
}
assert(/^https:\/\/\S+$/.test(input.trim()), "HTTPS endpoint required");
const index = (await archive()).index;
let used = 0;
async function query(method, params = []) {
  assert(used < cap, "Request budget exhausted");
  used++;
  await sleep(200);
  try {
    const res = await fetch(input.trim(), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method, params, id: used }),
    });
    if (res.ok) {
      const body = await res.json();
      if (body.result != null) return body.result;
    }
  } catch {}
  throw Error(
    "No valid result for " + method + " after " + used + " requests. Retry manually to resume.",
  );
}
assert(
  (await query("getGenesisHash")) === "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
  "Wrong cluster",
);
await mkdir(dir, { recursive: true });
async function cached(file) {
  try {
    return await readFile(file, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}
for (const [p, rows] of index.entries()) {
  const id = p + 1,
    path = join(dir, id + ".json"),
    existing = await cached(path);
  const wires = existing === undefined ? [] : JSON.parse(existing);
  assert(
    Array.isArray(wires) && (!existing || wires.length === rows.length),
    "Invalid cached bundle",
  );
  for (const [j, [sig, slot]] of rows.entries()) {
    const file = join(dir, id + "-" + j + ".wire");
    let wire = wires[j] ?? (await cached(file));
    if (wire === undefined) {
      if (used >= cap) {
        console.log("Stopped at request cap", used, "Resume with the same directory.");
        process.exit(0);
      }
      const tx = await query("getTransaction", [
        sig,
        { commitment: "finalized", encoding: "base64", maxSupportedTransactionVersion: 0 },
      ]);
      assert(
        tx.meta?.err === null && tx.slot === slot && tx.transaction[1] === "base64",
        "Finality metadata mismatch",
      );
      wire = tx.transaction[0];
      packet(Buffer.from(wire, "base64"), sig, id, j);
      await writeFile(file, wire, { flag: "wx" });
    } else packet(Buffer.from(wire, "base64"), sig, id, j);
    wires[j] = wire;
  }
  if (existing === undefined) await writeFile(path, JSON.stringify(wires), { flag: "wx" });
  console.log("Piece", id, "ready. RPC requests this run", used);
}
console.log("Collection complete. Run node verify.mjs --dir on this directory.");

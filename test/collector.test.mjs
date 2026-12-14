import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Replace fetch inside the child process. This test never contacts a provider.
const simulated = `
import {readFileSync} from "node:fs"
let calls=0
globalThis.fetch=async(url,options)=>{
 calls++
 const {method,params}=JSON.parse(options.body)
 if(url!=="https://mock.invalid"||calls>2)throw Error("unexpected request")
 const result=method==="getGenesisHash"?"5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d":
 {slot:481217782,meta:{err:null},transaction:[readFileSync("fixtures/first.bin").toString("base64"),"base64"]}
 return Response.json({result})
}
process.on('exit',()=>console.log("Count",calls))
process.argv.splice(1,0,"collect.mjs")
await import("./collect.mjs")
`;
test("collection counts the genesis call and enforces the request cap", () => {
  const dir = mkdtempSync(join(tmpdir(), "solama-test-"));
  try {
    const run = (n) =>
      spawnSync(
        process.execPath,
        ["--input-type=module", "-e", simulated, "--", "--dir", dir, "--budget", n],
        { input: "https://mock.invalid", encoding: "utf8" },
      );
    const bad = run("1");
    assert.notEqual(bad.status, 0);
    assert.match(bad.stdout, /Count 0/);
    const ok = run("2");
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /Count 2/);
    assert.equal(
      readFileSync(join(dir, "1-0.wire"), "utf8"),
      readFileSync("fixtures/first.bin").toString("base64"),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

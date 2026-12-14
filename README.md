![SOLAMA AI — V2 Verifier](docs/header.svg)

[![verify](https://github.com/solama-inference/v2-verifier/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/solama-inference/v2-verifier/actions/workflows/verify.yml) [![mainnet](https://github.com/solama-inference/v2-verifier/actions/workflows/mainnet.yml/badge.svg?branch=main)](https://github.com/solama-inference/v2-verifier/actions/workflows/mainnet.yml) · [MIT](LICENSE) · [Releases](https://github.com/solama-inference/v2-verifier/releases)

Verify the V2 retrieval encoder archive. The included index identifies **84,872 transactions across 65 pieces**. The offline test reconstructs the manifest and checks one signed weight packet.

[First transaction](https://solscan.io/tx/2YpWbFoTjRgdVsERMyXKPppLetnZezRaq4YHPkoUKipoFs3haRBwgNaxPfJo3Ut22eoAEZaNXytFzi2HFNq68Eed) · [Manifest](fixtures/manifest.json) · [Model provenance](NOTICE.md)

## Start offline

Use Node.js 24 or later. Both commands run without a wallet, network access or package installation.

```sh
node verify.mjs
node --test
```

The verifier checks the manifest and index hashes, all piece counts, signature lengths and uniqueness. It verifies Ed25519 signatures on **15 transactions** and reconstructs piece 65 from its 14 signed packets. The remaining signed sample is packet 0 of piece 1. An index check alone cannot establish finality.

![V2 archive reconstruction](docs/pipeline.svg)

## Rebuild from local wire bundles

Supply a directory of 65 JSON files named `1.json` through `65.json`. Each contains an ordered array of base64-encoded serialized Solana transactions, one string per packet. The included `fixtures/manifest-wires.json` is a complete example for piece 65.

```sh
node verify.mjs --dir ./packets --out weights.q4
```

The full check verifies all signatures, publisher, SPL Noop program, SOLAMA2 header, manifest root and packet coordinates. It authenticates each assembled piece, checks the embedded files in pieces 62–64 and concatenates the first 61 pieces. It never executes archived files. The optional output must be a new file.

Expected size is 84,190,464 bytes. Expected SHA-256 is

```text
03747b53515a4d4eee0966f34764c5e8fc3400e2398920d9b59e2dee5013cde2
```

## Optional archival collection

**A fresh full collection needs 84,873 RPC requests and may incur charges.** The separate collector never runs in CI. It requires an explicit request cap and an HTTPS archival endpoint piped through standard input. Use a new local directory outside your checkout. Do not commit credentials or cached files.

This shell example caps the entire invocation at two requests, including the genesis check. Supply your own endpoint through an already configured local variable.

```sh
printf '%s' "$ARCHIVE_ENDPOINT" | node collect.mjs --dir ../v2-cache --budget 2
```

Resume with the same directory and an explicit request budget. The collector checks finalized transaction metadata, slot and signature before caching each packet. It does not retry automatically. Cached packets are rechecked locally without a fresh finality lookup. Run the full verifier after all bundles are present. The collector leaves per-packet cache files alongside assembled bundles.


## Check the mainnet sample

Run `node mainnet.mjs` to compare the first weight packet and the last manifest packet with finalized transactions. The command uses the public Solana mainnet endpoint and makes at most three read-only requests, including a genesis check. There are no retries or private RPC settings.

[GitHub Actions results](https://github.com/solama-inference/v2-verifier/actions/workflows/mainnet.yml) show the check time, slot and transaction links in each successful run summary. The workflow runs on pushes to main and by manual request. A public endpoint may be unavailable or rate-limited. A successful sample covers only the two named transactions.

## License

The [MIT license](LICENSE) applies to the original verification code. It does not grant rights to model weights, transaction fixtures, third-party materials or SOLAMA branding. See [NOTICE.md](NOTICE.md) for upstream terms.

# Security policy

## Verification boundary

The expected digests are part of the trust root. Compare them to an independently obtained copy before relying on an unfamiliar checkout. A matching hash authenticates the bytes relative to that reference. Signatures authenticate the signed messages. They do not prove inclusion, transaction success or finality.

The verifier needs no wallet, seed phrase, signing service or personal RPC credentials. Treat recovered files as untrusted data. Review executable material separately before running it.

## Reporting a concern

Use GitHub private vulnerability reporting when enabled. Otherwise open an issue requesting a private contact without sharing exploit details. For a reproducible verification discrepancy include the commit, Node.js version, public packet coordinates and the first failing check. Remove credentials and personal details from logs.

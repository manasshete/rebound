# Checkout security

## Stellar support checked on December 17, 2026

The public Stellar Testnet RPC returned protocol version 30. Protocol 30 exposes ML-DSA verification to Soroban smart accounts through CAP-87. Classic Stellar accounts still use their existing signing path. Protocol 25 provides BN254 and Poseidon host functions that contracts can use to implement proof verification. [Stellar Protocol 30](https://stellar.org/blog/developers/introducing-bell-protocol-30-on-stellar) · [Stellar quantum readiness](https://stellar.org/quantum-readiness) · [Stellar Protocol 25](https://stellar.org/blog/developers/announcing-stellar-x-ray-protocol-25)

## Post-quantum approval

Rebound can require an additional ML-DSA-65 approval over the network, enrolled policy, quote ID, exact transaction hash, owner, payer, asset, and expiration. The transaction body commits to the amount and fee. The server verifies the approval before requesting a wallet signature and again before broadcasting. A changed policy blocks an outstanding quote.

Set `REBOUND_PQ_OWNER` to the enrolled classic Stellar address and `REBOUND_PQ_PUBLIC_KEY` to the approver's ML-DSA-65 SPKI DER public key in unpadded base64url. The approver signs the decoded challenge bytes with pure ML-DSA-65 and no context, then provides the unpadded base64url signature. The signing key stays with the approver. Leaving both settings unset leaves the extra approval unconfigured. Partial or invalid configuration rejects quote creation and submission.

The approval is an off-chain control enforced by Rebound's funding endpoint. Freighter still authorizes the classic Stellar transaction. Direct submission to Stellar bypasses Rebound's endpoint. [Node crypto reference](https://nodejs.org/download/release/v24.22.2/docs/api/crypto.html)

## Zero-knowledge credential proof

The Circom circuit proves knowledge of a private, high-entropy field element whose Poseidon hash equals an enrolled public credential. It forces the prover to commit to the same witness and the exact checkout challenge in a public Poseidon tag. The server computes the challenge from the quote and compares it with the proof's public input. The credential itself is public and linkable. The proof covers credential possession and quote binding. Wallet ownership, balance, fund custody, and payment confirmation remain separate checks.

Enable this control with `REBOUND_ZK_OWNER`, `REBOUND_ZK_CREDENTIAL`, `REBOUND_ZK_VERIFICATION_KEY` (a path to a Groth16 verification-key JSON file), and `REBOUND_ZK_KEY_SHA256` (the exact file's enrolled SHA-256 hex digest). Setup operators must review the circuit and validate the ceremony, circuit hash, and resulting key before enrolling it. The prover keeps the witness local. The wallet page accepts the public `{proof, publicSignals}` output for the displayed challenge. Public signals are ordered as credential, tag, and checkout challenge.

Verification runs in Rebound using Groth16 over BN254. This version has no Soroban verifier contract. BN254 does not provide post-quantum protection. The post-quantum approval is configured and enforced independently.

### Verify with local test keys

Compile `circuits/checkout_credential.circom` with Circom and include `node_modules` for Circomlib. Generate a local BN254 powers-of-tau file with capacity 10 or higher, make a phase-one contribution, and prepare phase two. Run Groth16 setup, make a phase-two contribution, and export the verification key. Keep those artifacts outside source control. The conformance test expects `checkout_credential_js/checkout_credential.wasm`, `local-contributed.zkey`, and `local-verification-key.json` under the directory given by `REBOUND_ZK_TEST_ARTIFACTS`. Run `pnpm test` with that variable set to exercise a genuine proof, altered inputs, and an alternate witness. Local test keys are for cryptographic tests only.

## Acceptance

Cryptographic tests exercise genuine signatures using ephemeral keys. Live wallet acceptance requires an owner-approved Freighter transaction on Stellar Testnet and explorer hashes for the deposit and x402 payment.

**Protected checkout acceptance is pending.** Enroll the owner's public approval key and the proof verifier before opening Wallet in the browser that has Freighter. For the quote, provide the approver signature and credential proof, then approve the wallet deposit in Freighter. After Testnet confirms the deposit, run the live purchase and record the two explorer links and the mission ID.

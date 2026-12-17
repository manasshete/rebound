# Checkout security

## Stellar support checked on December 17, 2026

The public Stellar Testnet RPC returned protocol version 30. Protocol 30 exposes ML-DSA verification to Soroban smart accounts through CAP-87. Classic Stellar accounts still use their existing signing path. Protocol 25 provides BN254 and Poseidon host functions that contracts can use to implement proof verification. [Stellar Protocol 30](https://stellar.org/blog/developers/introducing-bell-protocol-30-on-stellar) · [Stellar quantum readiness](https://stellar.org/quantum-readiness) · [Stellar Protocol 25](https://stellar.org/blog/developers/announcing-stellar-x-ray-protocol-25)

## Post-quantum approval

Rebound can require an additional ML-DSA-65 approval over the network, enrolled policy, quote ID, exact transaction hash, owner, payer, asset, and expiration. The transaction body commits to the amount and fee. The server verifies the approval before requesting a wallet signature and again before broadcasting. A changed policy blocks an outstanding quote.

Set `REBOUND_PQ_OWNER` to the enrolled classic Stellar address and `REBOUND_PQ_PUBLIC_KEY` to the approver's ML-DSA-65 SPKI DER public key in unpadded base64url. The approver signs the decoded challenge bytes with pure ML-DSA-65 and no context, then provides the unpadded base64url signature. The signing key stays with the approver. Leaving both settings unset leaves the extra approval unconfigured. Partial or invalid configuration rejects quote creation and submission.

The approval is an off-chain control enforced by Rebound's funding endpoint. Freighter still authorizes the classic Stellar transaction. Direct submission to Stellar bypasses Rebound's endpoint. [Node crypto reference](https://nodejs.org/download/release/v24.22.2/docs/api/crypto.html)

## Acceptance

Cryptographic tests exercise genuine signatures using ephemeral keys. Live wallet acceptance requires an owner-approved Freighter transaction on Stellar Testnet and explorer hashes for the deposit and x402 payment.

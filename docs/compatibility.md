# Stellar x402 compatibility

Ran a live x402 v2 `exact` payment on `stellar:testnet` from a dedicated classic account. The loopback provider issued a 402 challenge for its fixed catalog, then used the public x402 facilitator to verify and settle the signed transfer. Stellar RPC independently returned one matching contract transfer event in the settlement transaction. Horizon showed the same 0.10-token debit and credit.

| Item | Observed value |
|---|---|
| Asset | REBOUNDTEST, a disposable seven-decimal Testnet demo token |
| Asset issuer | `GAMYBWHY4NGWNPHGABBW5NFYQIGIOULOEXJ7ZG6B66GT76VKW67VOB3P` |
| Asset contract | `CAUNW3UTFPH5JE2YUPBIAJXIQFNFADBHZ4C5RQETNF5SZMIFTGNJC4BK` |
| Payer | `GCPVNMBTEKWJXN6XW4CW3X4N5RHVCUT63E7YTMCSL4VZELEVXG4FRD5O` |
| Merchant | `GBNHTVPXQSQX2BVK5FR6LCMJB3DBYACAIXQU5LZP46AKAK43RCHWNASW` |
| HTTP challenge | 402, Stellar Testnet, version 2, `exact` |
| Payer balance | 1.00 → 0.90 REBOUNDTEST |
| Merchant balance | 0.00 → 0.10 REBOUNDTEST |
| Settlement | [Ledger 6298856, transfer event index 0](https://stellar.expert/explorer/testnet/tx/6b45185eba6baab8157ecdd2f388862f8fdfa55be517c115699ec83918b8b496) |
| Snapshot | `v1`, SHA-256 `01eda60e4c89943977d4a83e43dbe687b8dbd7f429eee617e744260c136c6d3f` |
| Versions | Node 24.20.0, pnpm 10.5.2, x402 2.34.0, Stellar SDK 17.5.0 |

## Live worker restart

The recovery harness adds separate durable SQLite files for the mission and provider. The provider committed the settlement, dropped the paid response and terminated worker 19740 through the supervisor. Worker 26780 retrieved the original order and generated the report. The ledger showed one matching 0.10 REBOUNDTEST event, the merchant gained 0.10, and the payer had 0.90 left. [Recorded receipt](recovery-run.json) · [Testnet transaction](https://stellar.expert/explorer/testnet/tx/0194f2c930717339ba916a3383690cb6d957aba77fd1a506f2ff805e24a07da0)

Recovery covers response loss after the provider commit. If the facilitator may have submitted a payment before the provider saved the final hash, the order stays pending for review. Delegated Soroban enforcement and USDC compatibility remain unverified.

Three of four live crash attempts recovered successfully. The [second recovery](https://stellar.expert/explorer/testnet/tx/8a4b04d4a412da92d0b2fac4b3a43e797e92715a3f4ea5db8796686d273ee07c) and [third recovery](https://stellar.expert/explorer/testnet/tx/d8f3f9c82a0470fba27a97912270ac0fbd196832a746633cdf6e32b84556712a) each verified one matching transfer. The other run received HTTP 502 without a settlement reference. A later lookup returned review required, with the allowance still reserved.

The organizer's Rise In listing gives December 29 as the event end date. The exact submission cutoff and official rules still need confirmation on DoraHacks. [Rise In event listing](https://www.risein.com/programs/stellar-hacks-full-orbit)

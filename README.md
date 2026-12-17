# Rebound

Rebound is a Stellar Testnet prototype for recovering paid API results after a worker restart. It buys a fixed-price fictional catalog, verifies the transfer and builds a report for 1,000 transcription minutes per month.

## Open the operator console

Set `DATABASE_URL` to a PostgreSQL database before starting the console or live worker. You can put it in a Git-ignored `.env.postgres` file. The processes create the `rebound_mission` and `rebound_provider` schemas on first use. An optional `PROVIDER_DATABASE_URL` lets the provider use a separate database.

```powershell
pnpm install --frozen-lockfile
pnpm console
```

Open [the Next.js console](http://127.0.0.1:4323). Overview, Missions, Receipts and Controls are separate pages. The console reads PostgreSQL and shows pending, paid and completed Testnet records. It binds to loopback for local operator use. Run the live commands below to create records.

## Connect a wallet and test a live purchase

1. Switch Freighter to Stellar Testnet. Use [Stellar Lab](https://lab.stellar.org/) to fund your wallet with Testnet XLM for fees and add the USDC trustline for issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. Claim Testnet USDC from the [Circle faucet](https://faucet.circle.com/).
2. Provision a separate payer and merchant. Setup creates and activates both accounts with Friendbot and prepares their USDC trustlines. The payer starts with zero USDC.

   ```powershell
   $env:REBOUND_ENV_FILE = '.env.wallet'
   pnpm setup:live --usdc
   pnpm console
   ```

3. Open [Wallet](http://127.0.0.1:4323/wallet) in the browser where Freighter is installed. Connect, review the 1.00 Testnet USDC deposit and approve the exact transaction in your wallet. Wait until the original funding hash confirms.
4. Choose **Run live purchase**. The dedicated payer spends 0.10 Testnet USDC and leaves 0.90. Select **Restart the worker after settlement** to test recovery from the same order. The mission page links to Stellar Explorer.

The wallet page is loopback-only and never receives your wallet seed. Provision a fresh dedicated payer for each independent run. If a deposit is submitted with an unclear outcome, use **Check funding status** to look up that hash.

To verify the same backend without a browser extension, set `$env:REBOUND_ENV_FILE = '.env.wallet-fixture'` and run `pnpm setup:live --wallet-fixture`. Build with `pnpm build` and start a separate server with `pnpm start --fixture`. In another terminal, run `pnpm test:wallet:live`. This sends real Testnet transactions using a disposable REBOUNDTEST wallet, checks the deposit on the ledger, and verifies that retrying the mission returns the same order.

## Try the wallet-free replay

```powershell
pnpm demo
```

Open [the local demo](http://127.0.0.1:4321) to try a purchase, drop the paid response or test an excessive quote. The page labels its simulated timeline and links to the recorded live transfer separately.

## Run the live payment demo

Use Node.js 24 and pnpm 10.5.2. Setup creates a disposable payer, merchant and asset issuer on Stellar Testnet. It funds the payer with 1.00 REBOUNDTEST and stores its key in a local, Git-ignored `.env`. The merchant and issuer keys are discarded because these accounts are for this demo only.

```powershell
pnpm install --frozen-lockfile
pnpm setup:live
pnpm demo:live --crash
```

The purchase pays 0.10 REBOUNDTEST through the public x402 Testnet facilitator. The provider saves the original result and settlement hash in PostgreSQL. With `--crash`, the supervisor terminates the original worker and drops its response after that commit. A fresh worker retrieves the receipt, verifies the ledger event, and saves the report in the mission schema. Previous SQLite runs remain in `artifacts/` and are outside the PostgreSQL console.

Omit `--crash` to exercise normal delivery with a fresh payer. Use `pnpm demo:live --recover` to retrieve an existing mission. When the provider cannot prove settlement, recovery stops with the allowance reserved. The provider allows one order per payer in this local workspace.

For an independent run you can keep separate Git-ignored environment files. Set `$env:REBOUND_ENV_FILE = '.env.second'`, run `pnpm setup:live`, then run `node --env-file=.env.postgres --env-file=.env.second apps/rail/demo.ts --crash`.

```powershell
pnpm check
pnpm test
```

See [compatibility and live evidence](docs/compatibility.md), the [recorded recovery receipt](docs/recovery-run.json), and the [full project plan](Rebound-Plan.md). This local milestone uses classic Testnet accounts with server-enforced constraints. Delegated Soroban enforcement, the model-driven planner and hosted deployment are remaining work.

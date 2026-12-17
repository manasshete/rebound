import { writeFile } from "node:fs/promises"
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk"
import { ledger, passphrase, prepareTransaction, submitClassic } from "./stellar.ts"

const issuer = Keypair.random()
const payer = Keypair.random()
const merchant = Keypair.random()
const asset = new Asset("REBOUNDTEST", issuer.publicKey())

// Exclusive creation protects any existing environment file.
// Keep the dedicated payer only. The issuer and merchant keys never leave this process.
await writeFile(process.env.REBOUND_ENV_FILE ?? ".env", [
  `PAYER_SECRET=${payer.secret()}`,
  `MERCHANT_ADDRESS=${merchant.publicKey()}`,
  `ASSET_ISSUER=${issuer.publicKey()}`,
  `ASSET_CODE=${asset.getCode()}`,
  "",
].join("\n"), { flag: "wx", mode: 0o600 })

try {
  await Promise.all([issuer, payer, merchant].map(async key => {
    const response = await fetch(`https://friendbot.stellar.org/?addr=${key.publicKey()}`, {
      signal: AbortSignal.timeout(45_000),
    })
    await response.body?.cancel()
    if (!response.ok) throw new Error(`Friendbot returned HTTP ${response.status}`)
  }))
  await Promise.all([payer, merchant].map(key => submitClassic(key, Operation.changeTrust({ asset }))))
  await submitClassic(issuer, Operation.payment({ destination: payer.publicKey(), asset, amount: "1" }))
  const deployment = await ledger.prepareTransaction(
    await prepareTransaction(issuer, Operation.createStellarAssetContract({ asset })),
  )
  deployment.sign(issuer)
  const sent = await ledger.sendTransaction(deployment)
  if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") {
    throw new Error(`Asset deployment returned ${sent.status}`)
  }
  const confirmed = await ledger.pollTransaction(sent.hash)
  if (confirmed.status !== "SUCCESS") throw new Error(`Asset deployment returned ${confirmed.status}`)
  console.log(`Funded demo payer ${payer.publicKey()} with 1 REBOUNDTEST`)
  console.log(`Merchant ${merchant.publicKey()} · asset contract ${asset.contractId(passphrase)}`)
} catch (error) {
  console.error("Testnet setup stopped. The environment file contains the disposable payer key. Setup may be partial.")
  console.error(error instanceof Error ? error.message : "Unknown setup error")
  process.exitCode = 1
}

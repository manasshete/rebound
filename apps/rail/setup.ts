import { writeFile } from "node:fs/promises"
import { Asset, Keypair, Operation } from "@stellar/stellar-sdk"
import { getUsdcAddress } from "@x402/stellar"
import { ledger, network, passphrase, prepareTransaction, submitClassic } from "./stellar.ts"

const usdc = process.argv.includes("--usdc")
const walletFixture = process.argv.includes("--wallet-fixture")
if (process.argv.slice(2).some(flag => flag !== "--usdc" && flag !== "--wallet-fixture") || (usdc && walletFixture)) {
  throw new Error("Use --usdc for wallet-funded USDC or --wallet-fixture for an automated Testnet funding check")
}
const issuer = usdc ? undefined : Keypair.random()
const owner = walletFixture ? Keypair.random() : undefined
const payer = Keypair.random()
const merchant = Keypair.random()
const asset = issuer ? new Asset("REBOUNDTEST", issuer.publicKey()) :
  new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5")
if (usdc && asset.contractId(passphrase) !== getUsdcAddress(network)) {
  throw new Error("The configured Testnet USDC issuer does not match the x402 asset")
}

// Exclusive creation protects any existing environment file.
// Keep the dedicated payer only. The issuer and merchant keys never leave this process.
await writeFile(process.env.REBOUND_ENV_FILE ?? ".env", [
  `PAYER_SECRET=${payer.secret()}`,
  `MERCHANT_ADDRESS=${merchant.publicKey()}`,
  `ASSET_ISSUER=${asset.getIssuer()}`,
  `ASSET_CODE=${asset.getCode()}`,
  ...(owner ? [`TEST_WALLET_SECRET=${owner.secret()}`] : []),
  "",
].join("\n"), { flag: "wx", mode: 0o600 })

try {
  const accounts = [payer, merchant, ...(owner ? [owner] : [])]
  await Promise.all([...accounts, ...(issuer ? [issuer] : [])].map(async key => {
    const response = await fetch(`https://friendbot.stellar.org/?addr=${key.publicKey()}`, {
      signal: AbortSignal.timeout(45_000),
    })
    await response.body?.cancel()
    if (!response.ok) throw new Error(`Friendbot returned HTTP ${response.status}`)
  }))
  await Promise.all(accounts.map(key => submitClassic(key, Operation.changeTrust({ asset }))))
  if (issuer) {
    await submitClassic(issuer, Operation.payment({ destination: (owner ?? payer).publicKey(), asset, amount: "1" }))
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
  }
  console.log(usdc || owner ? `Payer ready for wallet funding at ${payer.publicKey()}` :
    `Funded Testnet payer ${payer.publicKey()} with 1 REBOUNDTEST`)
  console.log(`Merchant ${merchant.publicKey()} · asset contract ${asset.contractId(passphrase)}`)
} catch (error) {
  console.error("Testnet setup stopped. The environment file contains the disposable payer key. Setup may be partial.")
  console.error(error instanceof Error ? error.message : "Unknown setup error")
  process.exitCode = 1
}

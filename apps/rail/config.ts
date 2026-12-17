import { Asset, Keypair } from "@stellar/stellar-sdk"
import { passphrase } from "./stellar.ts"

export function requiredEnv(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name}. Configure a disposable Testnet payer with pnpm setup:live.`)
  return value
}

export function testnetConfig(payer: string) {
  const merchant = Keypair.fromPublicKey(requiredEnv("MERCHANT_ADDRESS")).publicKey()
  const asset = new Asset(requiredEnv("ASSET_CODE"), requiredEnv("ASSET_ISSUER"))
  const contract = asset.contractId(passphrase)
  if (payer === merchant || payer === asset.getIssuer() || merchant === asset.getIssuer()) {
    throw new Error("The payer, merchant and issuer must be distinct accounts")
  }
  return { payer, merchant, asset, contract }
}

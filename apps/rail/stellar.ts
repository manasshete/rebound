import { Asset, Horizon, Networks, TransactionBuilder, rpc } from "@stellar/stellar-sdk"
import type { Keypair } from "@stellar/stellar-sdk"

type TransactionOperation = Parameters<TransactionBuilder["addOperation"]>[0]

export const network = "stellar:testnet"
export const passphrase = Networks.TESTNET
export const horizon = new Horizon.Server("https://horizon-testnet.stellar.org")
export const ledger = new rpc.Server("https://soroban-testnet.stellar.org")
export const amount = "1000000"
export const catalogPath = "/catalog/v1"

export async function prepareTransaction(signer: Keypair, operation: TransactionOperation) {
  const account = await horizon.loadAccount(signer.publicKey())
  return new TransactionBuilder(account, { fee: "10000", networkPassphrase: passphrase })
    .addOperation(operation)
    .setTimeout(60)
    .build()
}

export async function submitClassic(signer: Keypair, operation: TransactionOperation) {
  const transaction = await prepareTransaction(signer, operation)
  transaction.sign(signer)
  return horizon.submitTransaction(transaction)
}

export async function assetBalance(address: string, asset: Asset) {
  const { balances } = await horizon.loadAccount(address)
  const line = balances.find(line => "asset_issuer" in line &&
    line.asset_issuer === asset.getIssuer() && line.asset_code === asset.getCode())
  if (!line) throw new Error("Missing trustline for selected Testnet asset")
  const [whole, fraction = ""] = line.balance.split(".")
  return BigInt(whole + fraction.padEnd(7, "0"))
}

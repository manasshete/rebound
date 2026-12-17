import assert from "node:assert/strict"
import { setTimeout as pause } from "node:timers/promises"
import { Keypair, Transaction, TransactionBuilder } from "@stellar/stellar-sdk"
import { requiredEnv, testnetConfig } from "./config.ts"
import { assetBalance, passphrase } from "./stellar.ts"
import { openMissions } from "./storage.ts"

const origin = "http://127.0.0.1:4324"
const owner = Keypair.fromSecret(requiredEnv("TEST_WALLET_SECRET"))
const payer = Keypair.fromSecret(requiredEnv("PAYER_SECRET")).publicKey()
const { asset } = testnetConfig(payer)
assert.equal(asset.getCode(), "REBOUNDTEST", "Use disposable wallet fixture accounts for this check")

async function call<T>(body: object): Promise<T> {
  const response = await fetch(`${origin}/api/wallet`, {
    method: "POST", headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(120_000),
  })
  const value = await response.json()
  if (!response.ok) throw new Error(value.error ?? `HTTP ${response.status}`)
  return value as T
}

const quote = await call<{ id: string; unsignedXdr: string; payer: string }>({
  action: "quote", owner: owner.publicKey(),
})
assert.equal(quote.payer, payer)
const deposit = TransactionBuilder.fromXDR(quote.unsignedXdr, passphrase)
assert.ok(deposit instanceof Transaction)
deposit.sign(owner)
let status = await call<{ state: string; hash: string }>({
  action: "submit", id: quote.id, signedXdr: deposit.toXDR(),
})
for (let attempt = 0; status.state !== "CONFIRMED" && attempt < 10; attempt++) {
  await pause(1500)
  status = await call({ action: "status", id: quote.id })
}
assert.equal(status.state, "CONFIRMED")
assert.equal(status.hash, Buffer.from(deposit.hash()).toString("hex"))
assert.equal(await assetBalance(payer, asset), 10_000_000n)
console.log(`Verified live Testnet wallet deposit: ${status.hash}`)

const mission = await call<{ id: string; state: string }>({ action: "run", id: quote.id, crash: true })
assert.equal(mission.state, "COMPLETE")
const existing = await call<{ id: string; state: string }>({ action: "run", id: quote.id, crash: true })
assert.deepEqual(existing, mission)
assert.equal(await assetBalance(payer, asset), 9_000_000n)
const database = await openMissions()
const { rows } = await database.query("SELECT evidence FROM rebound_mission.missions WHERE id = $1", [mission.id])
const evidence = JSON.parse(rows[0].evidence)
assert.notEqual(evidence.dispatchedBy, evidence.completedBy)
assert.equal(evidence.matchingTransfers, 1)
assert.equal(evidence.balance.spent, "1000000")
console.log(`Verified live x402 recovery for ${mission.id}: ${evidence.hash}`)

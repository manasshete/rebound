import { randomBytes } from "node:crypto"
import { join } from "node:path"
import { Keypair, humanizeEvents } from "@stellar/stellar-sdk"
import { x402Client } from "@x402/core/client"
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http"
import { createEd25519Signer } from "@x402/stellar"
import { ExactStellarScheme } from "@x402/stellar/exact/client"
import { requiredEnv, testnetConfig } from "./config.ts"
import { amount, assetBalance, ledger, network, passphrase } from "./stellar.ts"
import { bookSettlement, digest, openMissions, readSettlement } from "./storage.ts"
import type { Mission } from "./storage.ts"
import { validateQuote } from "./quote.ts"
import { buildReport } from "./report.ts"

const { payer, merchant, asset, contract } = testnetConfig(requiredEnv("REBOUND_PAYER"))
const directory = requiredEnv("REBOUND_RUN_DIR")
const database = openMissions(join(directory, "missions.sqlite"))
const provider = new URL(requiredEnv("REBOUND_PROVIDER_URL"))
const authorization = `Bearer ${requiredEnv("REBOUND_ACCESS_TOKEN")}`
const mode = process.argv[2]
const missionForPayer = database.prepare("SELECT * FROM missions WHERE payer = ?")
const fetchProvider = (path: URL, headers: Record<string, string> = {}) => fetch(path, {
  headers: { authorization, ...headers }, redirect: "error", signal: AbortSignal.timeout(70_000),
})

async function beginMission() {
  const secret = requiredEnv("PAYER_SECRET")
  if (Keypair.fromSecret(secret).publicKey() !== payer) throw new Error("Unexpected payer key")
  if ((await ledger.getNetwork()).passphrase !== passphrase) throw new Error("Unexpected ledger network")
  const [payerBefore, merchantBefore] = await Promise.all([assetBalance(payer, asset), assetBalance(merchant, asset)])
  if (payerBefore < BigInt(amount) || payerBefore > 10_000_000n) {
    throw new Error("A dedicated Testnet payer must hold between 0.10 and 1.00 tokens")
  }
  const challenge = await fetchProvider(provider)
  const header = challenge.headers.get("payment-required")
  if (challenge.status !== 402 || !header) throw new Error("Provider did not issue an x402 challenge")
  const quote = validateQuote(decodePaymentRequiredHeader(header), { asset: contract, merchant, url: provider.href })
  const client = x402Client.fromConfig({
    schemes: [{ network, client: new ExactStellarScheme(createEd25519Signer(secret, network)) }],
    spendControls: { allowedAssets: [{ network, asset: contract, maxAmountPerPayment: amount }] },
  })
  const signature = encodePaymentSignatureHeader(await client.createPaymentPayload(quote))
  const id = randomBytes(16).toString("hex")
  database.prepare(`
    INSERT INTO missions (id, payer, merchant, asset, state, payer_before, merchant_before, available_before, dispatched_by)
    VALUES (?, ?, ?, ?, 'IN_FLIGHT', ?, ?, ?, ?)
  `).run(id, payer, merchant, contract, String(payerBefore), String(merchantBefore), String(payerBefore), process.pid)
  console.log(`Worker ${process.pid} reserved 0.10 and dispatched order ${id}`)
  const response = await fetchProvider(provider, { "PAYMENT-SIGNATURE": signature, "REBOUND-PAYMENT-ID": id })
  await response.body?.cancel()
  if (!response.ok) throw new Error(`Dispatch returned HTTP ${response.status}. Funds remain reserved.`)
}

async function finishMission(mission: Mission) {
  if (mission.asset !== contract || mission.merchant !== merchant) throw new Error("Mission configuration changed")
  if (mission.state === "COMPLETE") {
    console.log(mission.evidence)
    return
  }
  let settlement = readSettlement(database, mission.id)
  const response = await fetchProvider(new URL(`/receipts/${mission.id}`, provider))
  if (response.status !== 200) {
    throw new Error(settlement
      ? "Payment is booked. Delivery is pending because the provider receipt is unavailable."
      : "Review required. Settlement remains unproven and 0.10 stays reserved.")
  }
  const { paymentId, hash, payload, digest: resultDigest } = await response.json()
  if (paymentId !== mission.id || typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) {
    throw new Error("Invalid receipt. Review required.")
  }
  if (settlement && settlement.hash !== hash) throw new Error("Receipt changed after payment was booked. Review required.")
  if (!settlement) {
    const transfer = await ledger.pollTransaction(hash, { attempts: 10, sleepStrategy: () => 1000 })
    if (transfer.status !== "SUCCESS" || transfer.txHash !== hash) throw new Error("Settlement remains unverified")
    const events = humanizeEvents(transfer.events.contractEventsXdr.flat())
    const transfers = events.flatMap((event, index) =>
      event.contractId === contract && event.topics[0] === "transfer" ? [{ event, index }] : [],
    )
    const [match] = transfers
    if (transfers.length !== 1 || match.event.topics[1] !== payer ||
        match.event.topics[2] !== merchant || match.event.data !== BigInt(amount)) {
      throw new Error("The final transaction does not contain one matching transfer")
    }
    settlement = bookSettlement(database, mission.id, {
      hash, ledger: transfer.ledger, event_index: match.index, amount,
    })
  }
  const [payerAfter, merchantAfter] = await Promise.all([assetBalance(payer, asset), assetBalance(merchant, asset)])
  if (BigInt(mission.payer_before) - payerAfter !== BigInt(amount) ||
      merchantAfter - BigInt(mission.merchant_before) !== BigInt(amount)) {
    throw new Error("Payment is booked. The live account balances need review.")
  }
  if (typeof payload !== "string" || digest(payload) !== resultDigest) {
    throw new Error("Payment is booked. The paid result digest needs review.")
  }
  const evidence = {
    mode: "live-testnet", planner: "scripted", paymentId, network, hash, ledger: settlement.ledger,
    eventIndex: settlement.event_index, matchingTransfers: 1, payer, merchant, contract,
    asset: asset.getCode(), issuer: asset.getIssuer(), digest: resultDigest,
    balance: { available: String(payerAfter), reserved: "0", spent: amount },
    merchantBalance: { before: mission.merchant_before, after: String(merchantAfter) },
    dispatchedBy: mission.dispatched_by, completedBy: process.pid,
    explorer: `https://stellar.expert/explorer/testnet/tx/${hash}`, report: buildReport(payload),
  }
  const content = JSON.stringify(evidence, null, 2)
  database.prepare("UPDATE missions SET state = 'COMPLETE', evidence = ? WHERE id = ? AND state = 'IN_FLIGHT'")
    .run(content, mission.id)
  console.log(content)
}

try {
  const existing = missionForPayer.get(payer) as Mission | undefined
  if (!existing && mode === "pay") await beginMission()
  const mission = missionForPayer.get(payer) as Mission | undefined
  if (!mission) throw new Error("No durable mission to recover")
  await finishMission(mission)
} catch (error) {
  console.error(error instanceof Error ? error.message : "Worker failed")
  process.exitCode = 1
} finally {
  database.close()
}

import { randomBytes } from "node:crypto"
import { Keypair, Operation, Transaction, TransactionBuilder } from "@stellar/stellar-sdk"
import { requiredEnv, testnetConfig } from "./config.ts"
import { assetBalance, horizon, passphrase } from "./stellar.ts"
import { migrate } from "./postgres.ts"
import { openMissions } from "./storage.ts"
import { checkoutPqPolicy, pqChallenge, verifyCheckoutPq } from "./checkout-pq.ts"
import { checkoutZkPolicy, verifyCheckoutZk, zkChallenge } from "./checkout-zk.ts"

export const fundingAmount = "1.00"
const fundingUnits = 10_000_000n
const timeoutSeconds = 180
type Funding = {
  id: string; payer: string; owner: string; asset: string; xdr: string; hash: string
  state: "QUOTED" | "SUBMITTED" | "CONFIRMED"; expires_at: Date; pq_policy: string; zk_policy: string
}

export function fundingConfig() {
  return testnetConfig(Keypair.fromSecret(requiredEnv("PAYER_SECRET")).publicKey())
}

async function fundingDatabase() {
  const database = await openMissions()
  await migrate("mission", `
    CREATE TABLE IF NOT EXISTS rebound_mission.funding (
      id TEXT PRIMARY KEY,
      payer TEXT NOT NULL UNIQUE,
      owner TEXT NOT NULL,
      asset TEXT NOT NULL,
      xdr TEXT NOT NULL,
      hash TEXT NOT NULL UNIQUE,
      state TEXT NOT NULL CHECK (state IN ('QUOTED', 'SUBMITTED', 'CONFIRMED')),
      expires_at TIMESTAMPTZ NOT NULL
    );
    ALTER TABLE rebound_mission.funding ADD COLUMN IF NOT EXISTS pq_policy TEXT NOT NULL DEFAULT 'disabled-v1';
    ALTER TABLE rebound_mission.funding ADD COLUMN IF NOT EXISTS zk_policy TEXT NOT NULL DEFAULT 'disabled-v1';
  `)
  return database
}

function fundingStatus(row: Funding) {
  return { id: row.id, state: row.state, payer: row.payer, hash: row.state === "QUOTED" ? undefined : row.hash }
}

export async function quoteFunding(owner: string) {
  if (!/^G[A-Z2-7]{55}$/.test(owner)) throw new Error("Connect a classic Stellar Testnet account")
  Keypair.fromPublicKey(owner)
  const { payer, merchant, asset, contract } = fundingConfig()
  const pq = checkoutPqPolicy()
  const zk = checkoutZkPolicy()
  if ((pq && pq.owner !== owner) || (zk && zk.owner !== owner)) {
    throw new Error("Checkout security policy is enrolled for a different wallet.")
  }
  if (owner === payer || owner === merchant || owner === asset.getIssuer()) throw new Error("Use a separate Testnet wallet")
  const database = await fundingDatabase()
  if ((await database.query("SELECT 1 FROM rebound_mission.missions WHERE payer = $1", [payer])).rowCount) {
    throw new Error("The configured payer already has an order. Provision a fresh payer for a new mission.")
  }
  const existing = (await database.query<Funding>("SELECT * FROM rebound_mission.funding WHERE payer = $1", [payer])).rows[0]
  const reviewed = (row: Funding) => {
    if (row.pq_policy !== (pq?.id ?? "disabled-v1") || row.zk_policy !== (zk?.id ?? "disabled-v1")) {
      throw new Error("Checkout security policy changed. Request a new quote after this quote expires.")
    }
    return { ...fundingStatus(row), owner, asset: asset.getCode(),
      issuer: asset.getIssuer(), amount: fundingAmount, fee: "0.0010000", unsignedXdr: row.xdr,
      pqChallenge: pq ? pqChallenge(row, pq).toString("base64url") : null,
      zkChallenge: zk ? zkChallenge(row, zk) : null }
  }
  if (existing && existing.state === "QUOTED" && existing.expires_at > new Date()) {
    if (existing.owner !== owner || existing.asset !== contract) throw new Error("This payer already has a funding request")
    return reviewed(existing)
  }
  if (existing && existing.state !== "QUOTED") throw new Error("This payer already has a submitted funding request")
  const [balance, payerBalance, account] = await Promise.all([
    assetBalance(owner, asset), assetBalance(payer, asset), horizon.loadAccount(owner),
  ])
  if (balance < fundingUnits) throw new Error(`Your wallet needs at least 1.00 ${asset.getCode()} on Testnet`)
  if (payerBalance !== 0n) throw new Error("This funding flow requires a fresh payer with a zero token balance")
  const transaction = new TransactionBuilder(account, { fee: "10000", networkPassphrase: passphrase })
    .addOperation(Operation.payment({ destination: payer, asset, amount: fundingAmount }))
    .setTimeout(timeoutSeconds)
    .build()
  const expires = new Date(Number(transaction.timeBounds!.maxTime) * 1000)
  const { rows } = await database.query<Funding>(`
    INSERT INTO rebound_mission.funding (id,payer,owner,asset,xdr,hash,state,expires_at,pq_policy,zk_policy)
    VALUES ($1,$2,$3,$4,$5,$6,'QUOTED',$7,$8,$9)
    ON CONFLICT (payer) DO UPDATE SET
      id = EXCLUDED.id, owner = EXCLUDED.owner, asset = EXCLUDED.asset, xdr = EXCLUDED.xdr,
      hash = EXCLUDED.hash, expires_at = EXCLUDED.expires_at, pq_policy = EXCLUDED.pq_policy, zk_policy = EXCLUDED.zk_policy
    WHERE rebound_mission.funding.state = 'QUOTED' AND rebound_mission.funding.expires_at <= NOW()
    RETURNING *
  `, [randomBytes(16).toString("hex"), payer, owner, contract, transaction.toXDR(), Buffer.from(transaction.hash()).toString("hex"),
    expires, pq?.id ?? "disabled-v1", zk?.id ?? "disabled-v1"])
  if (!rows[0]) throw new Error("Another funding request is already active. Refresh and try again.")
  return reviewed(rows[0])
}

export function validateSignedFunding(signedXdr: string, expectedHash: string, owner: string) {
  const transaction = TransactionBuilder.fromXDR(signedXdr, passphrase)
  if (!(transaction instanceof Transaction) || Buffer.from(transaction.hash()).toString("hex") !== expectedHash ||
      transaction.source !== owner || !transaction.signatures.some(signature =>
        Keypair.fromPublicKey(owner).verify(transaction.hash(), signature.signature.toBytes()),
      )) {
    throw new Error("The wallet response does not match the reviewed Testnet transaction")
  }
  return transaction
}

async function findFunding(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error("Invalid funding request")
  const { payer, contract } = fundingConfig()
  const database = await fundingDatabase()
  const { rows } = await database.query<Funding>(
    "SELECT * FROM rebound_mission.funding WHERE id = $1 AND payer = $2 AND asset = $3", [id, payer, contract],
  )
  if (!rows[0]) throw new Error("Funding request is unavailable for the configured payer")
  return { database, row: rows[0] }
}

export async function checkFunding(id: string) {
  const { database, row } = await findFunding(id)
  if (row.state === "SUBMITTED") {
    try {
      const transfer = await horizon.transactions().transaction(row.hash).call()
      if (transfer.successful && transfer.hash === row.hash) {
        await database.query("UPDATE rebound_mission.funding SET state = 'CONFIRMED' WHERE id = $1", [id])
        row.state = "CONFIRMED"
      }
    } catch {
      // Horizon may lag or time out. Preserve the original hash for the next status check.
    }
  }
  return fundingStatus(row)
}

async function verifyFundingControls(row: Funding, pqSignature: unknown, zkProof: unknown) {
  verifyCheckoutPq(row, row.pq_policy, pqSignature)
  await verifyCheckoutZk(row, row.zk_policy, zkProof)
}

export async function authorizeFunding(id: string, pqSignature: unknown, zkProof: unknown) {
  const { row } = await findFunding(id)
  if (row.state !== "QUOTED" || row.expires_at <= new Date()) throw new Error("Funding quote expired or already submitted.")
  await verifyFundingControls(row, pqSignature, zkProof)
  return { authorized: true }
}

export async function submitFunding(id: string, signedXdr: string, pqSignature?: unknown, zkProof?: unknown) {
  const { database, row } = await findFunding(id)
  if (row.state !== "QUOTED") return checkFunding(id)
  await verifyFundingControls(row, pqSignature, zkProof)
  const transaction = validateSignedFunding(signedXdr, row.hash, row.owner)
  const claim = await database.query(`
    UPDATE rebound_mission.funding SET state = 'SUBMITTED'
    WHERE id = $1 AND state = 'QUOTED' AND expires_at > NOW()
  `, [id])
  if (claim.rowCount !== 1) {
    const status = await checkFunding(id)
    if (status.state === "QUOTED") throw new Error("Funding quote expired. Request a fresh quote before signing.")
    return status
  }
  try {
    await horizon.submitTransaction(transaction)
  } catch {
    // The request may have reached Stellar. Only look up the original hash.
  }
  return checkFunding(id)
}

import { createHash } from "node:crypto"
import { migrate, postgres } from "./postgres.ts"

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex")
}

export async function openOrders() {
  await migrate("provider", `
    CREATE SCHEMA IF NOT EXISTS rebound_provider;
    CREATE TABLE IF NOT EXISTS rebound_provider.orders (
      payment_id TEXT PRIMARY KEY,
      buyer TEXT NOT NULL UNIQUE,
      proof_digest TEXT NOT NULL,
      payload TEXT NOT NULL,
      hash TEXT UNIQUE,
      settlement_header TEXT
    );
  `)
  return postgres("provider")
}

export type Mission = {
  id: string
  payer: string
  merchant: string
  asset: string
  state: "IN_FLIGHT" | "COMPLETE"
  payer_before: string
  merchant_before: string
  available_before: string
  dispatched_by: number
  evidence: string | null
}

export type Settlement = { hash: string; ledger: number; event_index: number; amount: string }
type MissionDatabase = ReturnType<typeof postgres>

export async function readSettlement(database: MissionDatabase, missionId: string) {
  const result = await database.query<Settlement>(
    "SELECT hash, ledger, event_index, amount FROM rebound_mission.settlements WHERE mission_id = $1", [missionId],
  )
  return result.rows[0]
}

export async function bookSettlement(database: MissionDatabase, missionId: string, settlement: Settlement) {
  await database.query(`
    INSERT INTO rebound_mission.settlements (mission_id, hash, ledger, event_index, amount)
    VALUES ($1, $2, $3, $4, $5) ON CONFLICT (mission_id) DO NOTHING
  `, [missionId, settlement.hash, settlement.ledger, settlement.event_index, settlement.amount])
  const stored = await readSettlement(database, missionId)
  if (!stored || stored.hash !== settlement.hash || stored.ledger !== settlement.ledger ||
      stored.event_index !== settlement.event_index || stored.amount !== settlement.amount) {
    throw new Error("Settlement differs from the payment already recorded for this mission")
  }
  return stored
}

export async function openMissions() {
  await migrate("mission", `
    CREATE SCHEMA IF NOT EXISTS rebound_mission;
    CREATE TABLE IF NOT EXISTS rebound_mission.missions (
      id TEXT PRIMARY KEY,
      payer TEXT NOT NULL UNIQUE,
      merchant TEXT NOT NULL,
      asset TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('IN_FLIGHT', 'COMPLETE')),
      payer_before TEXT NOT NULL,
      merchant_before TEXT NOT NULL,
      available_before TEXT NOT NULL,
      dispatched_by INTEGER NOT NULL,
      evidence TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS rebound_mission.settlements (
      mission_id TEXT PRIMARY KEY REFERENCES rebound_mission.missions(id),
      hash TEXT NOT NULL,
      ledger INTEGER NOT NULL,
      event_index INTEGER NOT NULL,
      amount TEXT NOT NULL,
      UNIQUE (hash, event_index)
    );
  `)
  return postgres()
}

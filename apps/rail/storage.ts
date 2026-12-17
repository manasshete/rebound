import { DatabaseSync } from "node:sqlite"
import { createHash } from "node:crypto"

export function openDatabase(path: string) {
  const database = new DatabaseSync(path)
  database.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL")
  return database
}

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex")
}

export function openOrders(path: string) {
  const database = openDatabase(path)
  database.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      payment_id TEXT PRIMARY KEY,
      buyer TEXT NOT NULL UNIQUE,
      proof_digest TEXT NOT NULL,
      payload TEXT NOT NULL,
      hash TEXT UNIQUE,
      settlement_header TEXT
    )
  `)
  return database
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

export function readSettlement(database: DatabaseSync, missionId: string) {
  const row = database.prepare("SELECT hash, ledger, event_index, amount FROM mission_settlements WHERE mission_id = ?")
    .get(missionId) as Settlement | undefined
  return row && { ...row }
}

export function bookSettlement(database: DatabaseSync, missionId: string, settlement: Settlement) {
  database.prepare(`
    INSERT INTO mission_settlements (mission_id, hash, ledger, event_index, amount)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT (mission_id) DO NOTHING
  `).run(missionId, settlement.hash, settlement.ledger, settlement.event_index, settlement.amount)
  const stored = readSettlement(database, missionId)
  if (!stored || stored.hash !== settlement.hash || stored.ledger !== settlement.ledger ||
      stored.event_index !== settlement.event_index || stored.amount !== settlement.amount) {
    throw new Error("Settlement differs from the payment already recorded for this mission")
  }
  return stored
}

export function openMissions(path: string) {
  const database = openDatabase(path)
  database.exec(`
    CREATE TABLE IF NOT EXISTS missions (
      id TEXT PRIMARY KEY,
      payer TEXT NOT NULL UNIQUE,
      merchant TEXT NOT NULL,
      asset TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('IN_FLIGHT', 'COMPLETE')),
      payer_before TEXT NOT NULL,
      merchant_before TEXT NOT NULL,
      available_before TEXT NOT NULL,
      dispatched_by INTEGER NOT NULL,
      evidence TEXT
    );
    CREATE TABLE IF NOT EXISTS mission_settlements (
      mission_id TEXT PRIMARY KEY REFERENCES missions(id),
      hash TEXT NOT NULL,
      ledger INTEGER NOT NULL,
      event_index INTEGER NOT NULL,
      amount TEXT NOT NULL,
      UNIQUE (hash, event_index)
    );
  `)
  return database
}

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
    )
  `)
  return database
}

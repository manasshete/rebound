import { readdirSync, existsSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import type { Mission } from "../rail/storage.ts"
import { readSettlement } from "../rail/storage.ts"
import { amount } from "../rail/stellar.ts"
import type { buildReport } from "../rail/report.ts"

type Evidence = {
  hash: string
  ledger: number
  dispatchedBy: number
  completedBy: number
  digest: string
  asset: string
  report: ReturnType<typeof buildReport>
}

export function readMissions(directory: string) {
  if (!existsSync(directory)) return []
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (!entry.isDirectory() || !/^G[A-Z2-7]{55}$/.test(entry.name)) return []
    const file = join(directory, entry.name, "missions.sqlite")
    if (!existsSync(file)) return []
    const database = new DatabaseSync(file, { readOnly: true })
    try {
      database.exec("PRAGMA busy_timeout = 1500")
      const mission = database.prepare("SELECT * FROM missions WHERE payer = ?").get(entry.name) as Mission | undefined
      if (!mission || !/^[a-f0-9]{32}$/.test(mission.id)) return []
      const supportsSettlement = database.prepare(
        "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'mission_settlements'",
      ).get()
      const settlement = supportsSettlement ? readSettlement(database, mission.id) : undefined
      const evidence: Evidence | null = mission.evidence && mission.state === "COMPLETE"
        ? JSON.parse(mission.evidence) : null
      const payment = settlement ?? (evidence ? { hash: evidence.hash, ledger: evidence.ledger, amount } : undefined)
      return [{
        id: mission.id, payer: mission.payer, merchant: mission.merchant, contract: mission.asset,
        status: (evidence ? "Complete" : payment ? "Paid · delivery pending" : "Settlement pending"),
        evidence, payment, asset: evidence?.asset ?? "Testnet token",
        balance: {
          available: String(BigInt(mission.available_before) - BigInt(amount)),
          reserved: payment ? "0" : amount,
          spent: payment?.amount ?? "0",
        },
      }]
    } finally {
      database.close()
    }
  }).sort((a, b) => a.id.localeCompare(b.id))
}

export type ConsoleMission = ReturnType<typeof readMissions>[number]

import type { Mission } from "../rail/storage.ts"
import { openMissions } from "../rail/storage.ts"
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

export async function readMissions(id?: string) {
  const database = await openMissions()
  const { rows } = await database.query<Mission & { hash: string | null; ledger: number; amount: string }>(`
    SELECT m.*, s.hash, s.ledger, s.amount FROM rebound_mission.missions m
    LEFT JOIN rebound_mission.settlements s ON s.mission_id = m.id
    WHERE ($1::text IS NULL OR m.id = $1) ORDER BY m.created_at DESC LIMIT 100
  `, [id ?? null])
  return rows.flatMap(mission => {
      if (!/^[a-f0-9]{32}$/.test(mission.id)) return []
      const settlement = mission.hash ? { hash: mission.hash, ledger: mission.ledger, amount: mission.amount } : undefined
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
  })
}

export type ConsoleMission = Awaited<ReturnType<typeof readMissions>>[number]

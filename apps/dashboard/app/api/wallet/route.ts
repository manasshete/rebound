import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { once } from "node:events"
import { authorizeFunding, checkFunding, quoteFunding, submitFunding } from "../../../../rail/funding.ts"
import { openMissions } from "../../../../rail/storage.ts"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const active = new Set<string>()
const json = (body: object, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store" },
})

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  const host = request.headers.get("host")
  if (!host || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) || origin !== `http://${host}`) {
    return json({ error: "Wallet operations require the local Rebound console." }, 403)
  }
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json") ||
        Number(request.headers.get("content-length")) > 32_768) return json({ error: "Invalid request." }, 422)
    const text = await request.text()
    if (text.length > 32_768) return json({ error: "Invalid request." }, 422)
    const data = JSON.parse(text) as { action?: string; owner?: string; id?: string; signedXdr?: string; crash?: boolean; pqSignature?: unknown; zkProof?: unknown }
    if (data.action === "quote" && typeof data.owner === "string") return json(await quoteFunding(data.owner))
    if (typeof data.id !== "string") return json({ error: "Missing funding request." }, 422)
    if (data.action === "submit" && typeof data.signedXdr === "string") {
      return json(await submitFunding(data.id, data.signedXdr, data.pqSignature, data.zkProof))
    }
    if (data.action === "authorize") return json(await authorizeFunding(data.id, data.pqSignature, data.zkProof))
    if (data.action === "status") return json(await checkFunding(data.id))
    if (data.action === "run") {
      const funding = await checkFunding(data.id)
      if (funding.state !== "CONFIRMED") return json({ error: "Confirm the wallet deposit before starting a payment." }, 409)
      const database = await openMissions()
      const findMission = async () => (await database.query<{ id: string; state: string }>(
        "SELECT id, state FROM rebound_mission.missions WHERE payer = $1", [funding.payer],
      )).rows[0]
      const previous = await findMission()
      if (previous) return json(previous)
      if (active.has(funding.payer)) return json({ error: "A worker is already starting for this payer." }, 409)
      active.add(funding.payer)
      try {
        const rootScript = resolve("apps/rail/demo.ts")
        const entry = existsSync(rootScript) ? rootScript : resolve("../rail/demo.ts")
        const child = spawn(process.execPath, [entry, ...(data.crash === true ? ["--crash"] : [])], {
          env: process.env, stdio: "ignore", windowsHide: true,
        })
        const [code] = await once(child, "exit")
        const mission = await findMission()
        if (mission) return json(mission)
        if (code !== 0) return json({ error: "The live worker stopped before it created a mission. Check its configuration." }, 502)
        return json({ error: "The worker did not return a mission." }, 502)
      } finally {
        active.delete(funding.payer)
      }
    }
    return json({ error: "Unsupported wallet action." }, 422)
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    // Only return the errors intentionally written for the operator. Database and SDK
    // errors may contain configuration or transaction details.
    const expected = /^(Connect a classic|Use a separate|This payer|The configured payer|Your wallet needs|Another funding|The wallet response|Funding quote expired|Invalid funding request|Funding request is unavailable|Missing trustline|Checkout security)/
    return json({ error: expected.test(message) ? message : "The operation could not complete. Check the wallet, Testnet connection, and PostgreSQL configuration." }, 422)
  }
}

import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { once } from "node:events"
import { existsSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import { resolve, join } from "node:path"
import { fileURLToPath } from "node:url"
import { Keypair } from "@stellar/stellar-sdk"
import { requiredEnv, testnetConfig } from "./config.ts"
import { startProvider } from "./provider.ts"
import { openMissions } from "./storage.ts"

async function runDemo() {
  const flags = process.argv.slice(2)
  if (flags.some(flag => flag !== "--crash" && flag !== "--recover")) throw new Error("Use --crash or --recover")
  const crash = flags.includes("--crash")
  const recover = flags.includes("--recover")
  if (crash && recover) throw new Error("Choose either --crash or --recover")

  const payer = recover && process.env.REBOUND_PAYER
    ? Keypair.fromPublicKey(process.env.REBOUND_PAYER).publicKey()
    : Keypair.fromSecret(requiredEnv("PAYER_SECRET")).publicKey()
  const { merchant, contract } = testnetConfig(payer)
  const facilitator = new URL(process.env.FACILITATOR_URL ?? "https://x402.org/facilitator")
  if (facilitator.protocol !== "https:" || facilitator.username || facilitator.password ||
      facilitator.search || facilitator.hash) {
    throw new Error("Use an HTTPS Testnet facilitator URL without credentials, a query, or a fragment")
  }
  const directory = resolve("artifacts", payer)
  if (existsSync(join(directory, "attempt.json"))) {
    throw new Error("This payer belongs to an earlier payment harness. Use a fresh payer for the recovery demo.")
  }
  await mkdir(directory, { recursive: true })
  const database = openMissions(join(directory, "missions.sqlite"))
  const existing = database.prepare("SELECT id FROM missions WHERE payer = ?").get(payer)
  database.close()
  if (existing && !recover) throw new Error("This payer has a prior attempt. Use --recover to look up its receipt.")
  if (recover && !existing) throw new Error("There is no mission to recover for this payer")

  const accessToken = randomBytes(32).toString("hex")
  let child: ReturnType<typeof spawn> | undefined
  let interrupted = false
  const provider = await startProvider({
    asset: contract, merchant, payer, accessToken, facilitatorUrl: facilitator.href,
    databasePath: join(directory, "provider.sqlite"),
    afterSettlement: crash ? () => {
      interrupted = child?.kill("SIGKILL") ?? false
      console.log("Provider saved the settlement and dropped the response. Supervisor terminated the worker.")
    } : undefined,
  })
  try {
    const firstStatus = await runWorker(recover ? "recover" : "pay")
    if (!crash && firstStatus !== 0) throw new Error("The worker stopped before completion")
    if (crash) {
      if (!interrupted) throw new Error("The worker stopped before the post-settlement fault could fire")
      console.log("Starting a fresh worker with receipt-only access")
      if (await runWorker("recover") !== 0) throw new Error("The replacement worker could not recover the result")
    }
  } finally {
    provider.server.close()
  }

  async function runWorker(mode: "pay" | "recover") {
    const env = {
      ...process.env,
      PAYER_SECRET: mode === "pay" ? process.env.PAYER_SECRET : undefined,
      REBOUND_PAYER: payer,
      REBOUND_RUN_DIR: directory,
      REBOUND_PROVIDER_URL: provider.url,
      REBOUND_ACCESS_TOKEN: accessToken,
    }
    child = spawn(process.execPath, [fileURLToPath(new URL("./worker.ts", import.meta.url)), mode], {
      env, stdio: "inherit",
    })
    const [code] = await once(child, "exit")
    return code
  }
}

try {
  await runDemo()
} catch (error) {
  console.error(error instanceof Error ? error.message : "Testnet demo failed")
  process.exitCode = 1
}

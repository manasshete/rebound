import { spawn } from "node:child_process"
import { once } from "node:events"
import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"

const mode = process.argv[2] ?? "dev"
if (mode !== "dev" && mode !== "start") throw new Error("Choose dev or start")
const fixture = process.argv.includes("--fixture")
const config = fixture ? ".env.wallet-fixture" : existsSync(".env.wallet") ? ".env.wallet" : ".env"
for (const path of [config, ".env.postgres"]) if (existsSync(path)) loadEnvFile(path)

const child = spawn(process.execPath, [
  "node_modules/next/dist/bin/next", mode, "apps/dashboard",
  ...(mode === "dev" ? ["--webpack"] : []),
  "--hostname", "127.0.0.1", "--port", fixture ? "4324" : "4323",
], { stdio: "inherit", windowsHide: true })
const [exitCode] = await once(child, "exit")
process.exitCode = exitCode ?? 1

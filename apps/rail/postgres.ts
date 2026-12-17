import pg from "pg"

const { Pool } = pg
const pools = new Map<string, InstanceType<typeof Pool>>()

export function postgres(scope: "mission" | "provider" = "mission") {
  const connectionString = (scope === "provider" ? process.env.PROVIDER_DATABASE_URL : undefined) ??
    process.env.DATABASE_URL
  if (!connectionString) throw new Error("DATABASE_URL must point to a PostgreSQL database")
  let pool = pools.get(connectionString)
  if (!pool) {
    pool = new Pool({ connectionString, max: 8, idleTimeoutMillis: 3000, connectionTimeoutMillis: 5000,
      statement_timeout: 10000, allowExitOnIdle: true })
    pool.on("error", () => console.error("Idle PostgreSQL connection closed unexpectedly"))
    pools.set(connectionString, pool)
  }
  return pool
}

export async function migrate(scope: "mission" | "provider", sql: string) {
  const client = await postgres(scope).connect()
  try {
    await client.query("BEGIN")
    await client.query("SELECT pg_advisory_xact_lock($1)", [scope === "mission" ? 4217001 : 4217002])
    await client.query(sql)
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

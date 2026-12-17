import { test } from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import pg from "pg"
import { bookSettlement, openMissions, readSettlement } from "./storage.ts"

test("verified spend is committed before the report is written", { skip: !process.env.DATABASE_URL }, async () => {
  const [one, two] = [randomBytes(16).toString("hex"), randomBytes(16).toString("hex")]
  const settlement = { hash: randomBytes(32).toString("hex"), ledger: 100, event_index: 1, amount: "1000000" }
  const database = await openMissions()
  const reader = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 })
  await reader.connect()
  try {
    const insert = `INSERT INTO rebound_mission.missions
      (id,payer,merchant,asset,state,payer_before,merchant_before,available_before,dispatched_by)
      VALUES ($1,$1,'merchant','asset','IN_FLIGHT','10000000','0','10000000',101)`
    await database.query(insert, [one])
    await database.query(insert, [two])
    assert.deepEqual(await bookSettlement(database, one, settlement), settlement)
    const persistent = await reader.query("SELECT hash FROM rebound_mission.settlements WHERE mission_id = $1", [one])
    assert.equal(persistent.rows[0]?.hash, settlement.hash)
    assert.deepEqual(await readSettlement(database, one), settlement)
    assert.equal((await reader.query("SELECT evidence FROM rebound_mission.missions WHERE id = $1", [one])).rows[0]?.evidence, null)
    assert.deepEqual(await bookSettlement(database, one, settlement), settlement)
    await assert.rejects(bookSettlement(database, one, { ...settlement, event_index: 2 }))
    await assert.rejects(bookSettlement(database, two, settlement))
  } finally {
    await database.query("DELETE FROM rebound_mission.settlements WHERE mission_id IN ($1,$2)", [one, two])
    await database.query("DELETE FROM rebound_mission.missions WHERE id IN ($1,$2)", [one, two])
    await reader.end()
  }
})

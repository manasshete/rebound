import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { bookSettlement, openMissions, readSettlement } from "./storage.ts"

test("verified spend survives a restart before the report is written", () => {
  const directory = mkdtempSync(join(tmpdir(), "rebound-mission-"))
  const path = join(directory, "mission.sqlite")
  const settlement = { hash: "a".repeat(64), ledger: 100, event_index: 1, amount: "1000000" }
  let database = openMissions(path)
  try {
    const insert = database.prepare("INSERT INTO missions VALUES (?, ?, 'merchant', 'asset', 'IN_FLIGHT', '10000000', '0', '10000000', 101, NULL)")
    insert.run("one", "payer-one")
    insert.run("two", "payer-two")
    assert.deepEqual(bookSettlement(database, "one", settlement), settlement)
    database.close()
    database = openMissions(path)
    assert.deepEqual(readSettlement(database, "one"), settlement)
    assert.equal(database.prepare("SELECT evidence FROM missions WHERE id = 'one'").get()?.evidence, null)
    assert.deepEqual(bookSettlement(database, "one", settlement), settlement)
    assert.throws(() => bookSettlement(database, "one", { ...settlement, event_index: 2 }))
    assert.throws(() => bookSettlement(database, "two", settlement))
  } finally {
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

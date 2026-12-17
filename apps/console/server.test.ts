import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"
import { bookSettlement, openMissions } from "../rail/storage.ts"

test("console serves distinct pages from durable Testnet records", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rebound-console-"))
  const account = `G${"A".repeat(55)}`
  const accountDirectory = join(directory, account)
  const id = "b".repeat(32)
  const hash = "a".repeat(64)
  await mkdir(accountDirectory)
  const database = openMissions(join(accountDirectory, "missions.sqlite"))
  database.prepare("INSERT INTO missions VALUES (?, ?, 'merchant', 'asset', 'IN_FLIGHT', '10000000', '0', '10000000', 101, NULL)")
    .run(id, account)
  database.close()
  const child = spawn(process.execPath, [fileURLToPath(new URL("./server.ts", import.meta.url))], {
    env: { ...process.env, PORT: "0", REBOUND_ARTIFACTS_DIR: directory },
    stdio: ["ignore", "pipe", "inherit"],
  })
  try {
    const [address] = await once(child.stdout, "data", { signal: AbortSignal.timeout(10_000) })
    const base = String(address).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    assert.ok(base)
    for (const [path, expectedHeading] of [
      ["/", "Payments with"], ["/missions", "Mission control"], ["/receipts", "Payment receipts"], ["/controls", "Payment controls"],
    ]) {
      const page: Response = await fetch(base + path)
      assert.equal(page.status, 200)
      assert.match(await page.text(), new RegExp(expectedHeading))
    }
    const pending = await fetch(`${base}/missions/${id}`).then(page => page.text())
    assert.match(pending, /Settlement pending/)
    assert.equal((await fetch(`${base}/receipts/${id}`)).status, 404)
    const writer = openMissions(join(accountDirectory, "missions.sqlite"))
    try {
      bookSettlement(writer, id, { hash, event_index: 0, ledger: 101, amount: "1000000" })
    } finally {
      writer.close()
    }
    const receipt = await fetch(`${base}/receipts/${id}`)
    assert.equal(receipt.status, 200)
    const received = await receipt.text()
    assert.match(received, /Paid · delivery pending/)
    assert.match(received, /0\.10/)
    assert.ok(received.includes(hash))
    assert.equal((await fetch(base + "/missions", { method: "POST" })).status, 405)
  } finally {
    const exited = once(child, "exit")
    child.kill()
    await exited
    await rm(directory, { recursive: true, force: true })
  }
})

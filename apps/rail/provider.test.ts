import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { once } from "node:events"
import { startProvider } from "./provider.ts"
import { digest, openOrders } from "./storage.ts"

test("a restarted provider serves the original receipt and rejects changes or cross-session access", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rebound-provider-"))
  const databasePath = join(directory, "provider.sqlite")
  const paymentId = "c".repeat(32)
  const hash = "b".repeat(64)
  const payload = '{"version":"v1"}'
  const config = { payer: "buyer", asset: "demo", merchant: "merchant", facilitatorUrl: "https://unused.example",
    databasePath, accessToken: "authorized-session" }
  try {
    const database = openOrders(databasePath)
    database.prepare("INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?)")
      .run(paymentId, config.payer, digest("original-proof"), payload, hash, "saved-response")
    database.close()
    const { server, url } = await startProvider(config)
    try {
      const receipt = new URL(`/receipts/${paymentId}`, url)
      assert.equal((await fetch(receipt)).status, 401)
      const auth = { authorization: "Bearer authorized-session" }
      const response = await fetch(receipt, { headers: auth })
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { paymentId, hash, payload, digest: digest(payload) })

      const headers = { ...auth, "rebound-payment-id": paymentId }
      const duplicate = await fetch(url, { headers: { ...headers, "payment-signature": "original-proof" } })
      assert.equal(await duplicate.text(), payload)
      assert.equal(duplicate.headers.get("payment-response"), "saved-response")
      assert.equal((await fetch(url, { headers: { ...headers, "payment-signature": "changed-proof" } })).status, 409)
    } finally {
      const closed = once(server, "close")
      server.close()
      await closed
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

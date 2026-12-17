import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { test } from "node:test"
import { once } from "node:events"
import { startProvider } from "./provider.ts"
import { digest, openOrders } from "./storage.ts"

test("a restarted provider serves the original receipt and rejects changes or cross-session access", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const paymentId = randomBytes(16).toString("hex")
  const hash = randomBytes(32).toString("hex")
  const payload = '{"version":"v1"}'
  const config = { payer: `buyer-${paymentId}`, asset: "demo", merchant: "merchant", facilitatorUrl: "https://unused.example",
    accessToken: "authorized-session" }
  const database = await openOrders()
  try {
    await database.query("INSERT INTO rebound_provider.orders VALUES ($1, $2, $3, $4, $5, $6)",
      [paymentId, config.payer, digest("original-proof"), payload, hash, "saved-response"])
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
    await database.query("DELETE FROM rebound_provider.orders WHERE payment_id = $1", [paymentId])
  }
})

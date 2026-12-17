import { test } from "node:test"
import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { Keypair } from "@stellar/stellar-sdk"
import { checkoutPqPolicy, pqChallenge, verifyCheckoutPq } from "./checkout-pq.ts"

test("ML-DSA-65 approval authorizes only the enrolled wallet and exact checkout", () => {
  const owner = Keypair.random().publicKey()
  const pair = generateKeyPairSync("ml-dsa-65")
  const policy = checkoutPqPolicy({ REBOUND_PQ_OWNER: owner,
    REBOUND_PQ_PUBLIC_KEY: pair.publicKey.export({ type: "spki", format: "der" }).toString("base64url") })!
  const quote = {
    id: "a".repeat(32), hash: "b".repeat(64), owner, payer: Keypair.random().publicKey(), asset: "asset",
    expires_at: new Date("2027-01-01T00:00:00Z"),
  }
  const signature = sign(null, pqChallenge(quote, policy), pair.privateKey).toString("base64url")
  assert.doesNotThrow(() => verifyCheckoutPq(quote, policy.id, signature, policy))
  assert.throws(() => verifyCheckoutPq(quote, policy.id, undefined, policy))
  assert.throws(() => verifyCheckoutPq(quote, policy.id, signature + "=", policy))
  assert.throws(() => verifyCheckoutPq({ ...quote, hash: "c".repeat(64) }, policy.id, signature, policy))
  assert.throws(() => verifyCheckoutPq({ ...quote, id: "d".repeat(32) }, policy.id, signature, policy))
  assert.throws(() => verifyCheckoutPq({ ...quote, owner: quote.payer }, policy.id, signature, policy))
  assert.throws(() => verifyCheckoutPq(quote, "disabled-v1", signature, policy))
  assert.throws(() => checkoutPqPolicy({ REBOUND_PQ_OWNER: owner }))
  const impostor = generateKeyPairSync("ml-dsa-65")
  const wrongSignature = sign(null, pqChallenge(quote, policy), impostor.privateKey).toString("base64url")
  assert.throws(() => verifyCheckoutPq(quote, policy.id, wrongSignature, policy))
})

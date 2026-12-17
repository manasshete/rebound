import assert from "node:assert/strict"
import { test } from "node:test"
import { validateQuote } from "./quote.ts"
import { amount, network } from "./stellar.ts"

const expected = { asset: "test-asset", merchant: "test-merchant", url: "http://127.0.0.1/catalog/v1" }
const terms = {
  asset: expected.asset, payTo: expected.merchant, amount, network, scheme: "exact",
  maxTimeoutSeconds: 60, extra: { areFeesSponsored: true },
}
const challenge = { x402Version: 2, resource: { url: expected.url }, accepts: [terms] }

test("accepts the expected fixed-price x402 Testnet quote", () => {
  assert.deepEqual(validateQuote(challenge, expected).accepts, [terms])
})

for (const [name, update] of Object.entries({
  "higher price": { amount: "4000000" },
  "changed recipient": { payTo: "unapproved" },
  "changed asset": { asset: "other" },
  "mainnet network": { network: "stellar:pubnet" },
  "unexpected scheme": { scheme: "upto" },
  "excessive timeout": { maxTimeoutSeconds: 61 },
  "unsponsored fee": { extra: { areFeesSponsored: false } },
})) {
  test(`rejects a quote with a ${name}`, () => {
    assert.throws(() => validateQuote({ ...challenge, accepts: [{ ...terms, ...update }] }, expected))
  })
}

test("rejects quotes for another resource or with multiple payment options", () => {
  assert.throws(() => validateQuote({ ...challenge, resource: { url: "https://other.example/catalog/v1" } }, expected))
  assert.throws(() => validateQuote({ ...challenge, accepts: [terms, terms] }, expected))
})

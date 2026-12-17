import assert from "node:assert/strict"
import { createHash, randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { Keypair } from "@stellar/stellar-sdk"
import { groth16 } from "snarkjs"
import { checkoutZkPolicy, verifyCheckoutZk, zkChallenge } from "./checkout-zk.ts"

test("Groth16 proves a private enrollment credential for one exact checkout", {
  skip: !process.env.REBOUND_ZK_TEST_ARTIFACTS,
}, async context => {
  const snarkjs = await import("snarkjs") as typeof import("snarkjs") & {
    curves: { getCurveFromName(name: string): Promise<{ terminate(): Promise<void> }> }
  }
  context.after(async () => {
    const curve = await snarkjs.curves.getCurveFromName("bn128")
    await curve.terminate()
  })
  const directory = process.env.REBOUND_ZK_TEST_ARTIFACTS!
  const path = join(directory, "local-verification-key.json")
  const wasm = join(directory, "checkout_credential_js", "checkout_credential.wasm")
  const zkey = join(directory, "local-contributed.zkey")
  const secret = BigInt(`0x${randomBytes(30).toString("hex")}`).toString()
  const prove = (witness: string, checkout: string) =>
    groth16.fullProve({ secret: witness, checkout }, wasm, zkey, undefined, undefined, { singleThread: true })
  const enrollment = await prove(secret, "1")
  const statement = {
    id: "a".repeat(32), hash: "b".repeat(64), owner: Keypair.random().publicKey(),
    payer: Keypair.random().publicKey(), asset: "test-asset",
    expires_at: new Date("2027-01-01T00:00:00Z"),
  }
  const env = {
    REBOUND_ZK_OWNER: statement.owner,
    REBOUND_ZK_CREDENTIAL: enrollment.publicSignals[0],
    REBOUND_ZK_VERIFICATION_KEY: path,
    REBOUND_ZK_KEY_SHA256: createHash("sha256").update(readFileSync(path)).digest("hex"),
  }
  const policy = checkoutZkPolicy(env)!
  const challenge = zkChallenge(statement, policy)
  const bundle = await prove(secret, challenge)
  const serialized = JSON.stringify(bundle)
  assert.ok(!serialized.includes(secret))
  await assert.doesNotReject(verifyCheckoutZk(statement, policy.id, serialized, policy))
  await assert.rejects(verifyCheckoutZk({ ...statement, hash: "d".repeat(64) }, policy.id, serialized, policy))
  await assert.rejects(verifyCheckoutZk({ ...statement, id: "c".repeat(32) }, policy.id, serialized, policy))
  await assert.rejects(verifyCheckoutZk(statement, "disabled-v1", serialized, policy))
  await assert.rejects(verifyCheckoutZk(statement, policy.id, "{}", policy))
  await assert.rejects(verifyCheckoutZk(statement, policy.id, JSON.stringify({
    proof: bundle.proof, publicSignals: [policy.credential, "0", challenge],
  }), policy))
  const wrongWitness = BigInt(`0x${randomBytes(30).toString("hex")}`).toString()
  const wrongBundle = await prove(wrongWitness, challenge)
  await assert.rejects(verifyCheckoutZk(statement, policy.id, JSON.stringify(wrongBundle), policy))
  assert.throws(() => checkoutZkPolicy({ ...env, REBOUND_ZK_KEY_SHA256: "0".repeat(64) }))
})

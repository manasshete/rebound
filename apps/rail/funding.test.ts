import assert from "node:assert/strict"
import { test } from "node:test"
import { Account, Asset, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk"
import { validateSignedFunding } from "./funding.ts"
import { passphrase } from "./stellar.ts"

test("the reviewed Stellar Testnet transaction requires the matching wallet signature", () => {
  const owner = Keypair.random()
  const payer = Keypair.random()
  const source = owner.publicKey()
  const build = (amount: string, network = passphrase) => new TransactionBuilder(
    new Account(source, "100"), { fee: "10000", networkPassphrase: network },
  ).addOperation(Operation.payment({ destination: payer.publicKey(), asset: Asset.native(), amount }))
    .setTimebounds(0, 1_900_000_000).build()
  const reviewed = build("1")
  const hash = Buffer.from(reviewed.hash()).toString("hex")
  assert.throws(() => validateSignedFunding(reviewed.toXDR(), hash, source))
  const wrongSigner = build("1")
  wrongSigner.sign(payer)
  assert.throws(() => validateSignedFunding(wrongSigner.toXDR(), hash, source))
  const changedAmount = build("2")
  changedAmount.sign(owner)
  assert.throws(() => validateSignedFunding(changedAmount.toXDR(), hash, source))
  const wrongNetwork = build("1", Networks.PUBLIC)
  wrongNetwork.sign(owner)
  assert.throws(() => validateSignedFunding(wrongNetwork.toXDR(), hash, source))
  reviewed.sign(owner)
  assert.equal(Buffer.from(validateSignedFunding(reviewed.toXDR(), hash, source).hash()).toString("hex"), hash)
})

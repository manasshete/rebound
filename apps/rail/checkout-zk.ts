import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { Keypair } from "@stellar/stellar-sdk"
import { groth16 } from "snarkjs"
import type { Groth16Proof } from "snarkjs"
import type { CheckoutStatement } from "./checkout-pq.ts"

const scalarField = 21888242871839275222246405745257275088548364400416034343698204186575808495617n
const baseField = 21888242871839275222246405745257275088696311157297823662689037894645226208583n

function field(value: unknown, limit = scalarField): value is string {
  return typeof value === "string" && /^(0|[1-9][0-9]{0,76})$/.test(value) && BigInt(value) < limit
}

function g1(value: unknown) {
  return Array.isArray(value) && value.length === 3 && value[2] === "1" &&
    value.slice(0, 2).every(coordinate => field(coordinate, baseField))
}

function g2(value: unknown) {
  return Array.isArray(value) && value.length === 3 && Array.isArray(value[2]) && value[2].length === 2 &&
    value[2][0] === "1" && value[2][1] === "0" &&
    value.slice(0, 2).every(pair => Array.isArray(pair) && pair.length === 2 &&
      pair.every(coordinate => field(coordinate, baseField)))
}

type VerificationKey = {
  protocol: string; curve: string; nPublic: number; IC: unknown[]
  vk_alpha_1: unknown; vk_beta_2: unknown; vk_gamma_2: unknown; vk_delta_2: unknown
}
type ZkPolicy = { id: string; owner: string; credential: string; key: VerificationKey }

export function checkoutZkPolicy(env: Record<string, string | undefined> = process.env): ZkPolicy | undefined {
  const owner = env.REBOUND_ZK_OWNER
  const credential = env.REBOUND_ZK_CREDENTIAL
  const path = env.REBOUND_ZK_VERIFICATION_KEY
  const digest = env.REBOUND_ZK_KEY_SHA256
  if (owner === undefined && credential === undefined && path === undefined && digest === undefined) return
  try {
    if (!owner || !field(credential) || !path || !digest || !/^[a-f0-9]{64}$/.test(digest)) throw new Error()
    Keypair.fromPublicKey(owner)
    const bytes = readFileSync(path)
    if (bytes.length > 24_000 || createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error()
    const key: VerificationKey = JSON.parse(bytes.toString("utf8"))
    if (key.protocol !== "groth16" || key.curve !== "bn128" || key.nPublic !== 3 ||
        !g1(key.vk_alpha_1) || !g2(key.vk_beta_2) || !g2(key.vk_gamma_2) || !g2(key.vk_delta_2) ||
        JSON.stringify(key.vk_gamma_2) === JSON.stringify(key.vk_delta_2) ||
        !Array.isArray(key.IC) || key.IC.length !== 4 || !key.IC.every(g1)) throw new Error()
    const id = createHash("sha256").update(JSON.stringify(["rebound:checkout:groth16:credential:v1", owner, credential, digest])).digest("hex")
    return { id, owner, credential, key }
  } catch {
    throw new Error("Checkout security policy is invalid. Check the enrolled ZK credential and pinned verification key.")
  }
}

export function zkChallenge(statement: CheckoutStatement, policy: Pick<ZkPolicy, "id" | "owner">) {
  if (statement.owner !== policy.owner) throw new Error("Checkout security policy is enrolled for a different wallet.")
  const digest = createHash("sha256").update(JSON.stringify([
    "rebound:checkout:funding:groth16:v1", "stellar:testnet", policy.id, statement.id, statement.hash,
    statement.owner, statement.payer, statement.asset, statement.expires_at.toISOString(),
  ])).digest("hex")
  return (BigInt(`0x${digest}`) % scalarField).toString()
}

export async function verifyCheckoutZk(
  statement: CheckoutStatement, boundPolicy: string, bundle: unknown, policy = checkoutZkPolicy(),
) {
  if (boundPolicy !== (policy?.id ?? "disabled-v1")) throw new Error("Checkout security policy changed. Request a new quote after this quote expires.")
  if (!policy) return
  const checkout = zkChallenge(statement, policy)
  try {
    if (typeof bundle !== "string" || bundle.length > 8000) throw new Error()
    const { proof, publicSignals } = JSON.parse(bundle) as { proof: Groth16Proof; publicSignals: unknown }
    if (proof.protocol !== "groth16" || proof.curve !== "bn128" || !g1(proof.pi_a) || !g2(proof.pi_b) || !g1(proof.pi_c) ||
        !Array.isArray(publicSignals) || publicSignals.length !== 3 || !publicSignals.every(value => field(value)) ||
        publicSignals[0] !== policy.credential || publicSignals[2] !== checkout) throw new Error()
    if (await groth16.verify(policy.key, publicSignals, proof)) return
  } catch {
    // Invalid encodings and proof failures both reject checkout.
  }
  throw new Error("Checkout security approval requires a valid zero-knowledge proof for this quote.")
}

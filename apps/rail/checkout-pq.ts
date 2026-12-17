import { createHash, createPublicKey, verify } from "node:crypto"
import type { KeyObject } from "node:crypto"
import { Keypair } from "@stellar/stellar-sdk"

export type CheckoutStatement = {
  id: string
  hash: string
  owner: string
  payer: string
  asset: string
  expires_at: Date
}

type PqPolicy = { id: string; owner: string; publicKey: KeyObject }

function decodeBase64url(value: string, maxLength: number) {
  if (value.length === 0 || value.length > maxLength || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid base64url encoding")
  }
  const bytes = Buffer.from(value, "base64url")
  if (bytes.toString("base64url") !== value) throw new Error("Invalid base64url encoding")
  return bytes
}

export function checkoutPqPolicy(env: Record<string, string | undefined> = process.env): PqPolicy | undefined {
  const owner = env.REBOUND_PQ_OWNER
  const encoded = env.REBOUND_PQ_PUBLIC_KEY
  if (owner === undefined && encoded === undefined) return
  try {
    if (!owner || !encoded) throw new Error()
    Keypair.fromPublicKey(owner)
    const der = decodeBase64url(encoded, 3000)
    const publicKey = createPublicKey({ key: der, format: "der", type: "spki" })
    if (publicKey.asymmetricKeyType !== "ml-dsa-65" || !Buffer.from(publicKey.export({ format: "der", type: "spki" })).equals(der)) {
      throw new Error()
    }
    const id = createHash("sha256").update("rebound:checkout:pq:ml-dsa-65:v1\0").update(owner).update(der).digest("hex")
    return { id, owner, publicKey }
  } catch {
    throw new Error("Checkout security policy is invalid. Configure the enrolled owner and an ML-DSA-65 public key.")
  }
}

export function pqChallenge(statement: CheckoutStatement, policy: PqPolicy) {
  if (statement.owner !== policy.owner) throw new Error("Checkout security policy is enrolled for a different wallet.")
  return Buffer.from(JSON.stringify([
    "rebound:checkout:funding:ml-dsa-65:v1", "stellar:testnet", policy.id, statement.id,
    statement.hash, statement.owner, statement.payer, statement.asset, statement.expires_at.toISOString(),
  ]))
}

export function verifyCheckoutPq(
  statement: CheckoutStatement, boundPolicy: string, signature: unknown, policy = checkoutPqPolicy(),
) {
  if (boundPolicy !== (policy?.id ?? "disabled-v1")) throw new Error("Checkout security policy changed. Request a new quote after this quote expires.")
  if (!policy) return
  const message = pqChallenge(statement, policy)
  try {
    if (typeof signature !== "string") throw new Error()
    const bytes = decodeBase64url(signature, 4412)
    if (bytes.length === 3309 && verify(null, message, policy.publicKey, bytes)) return
  } catch {
    // Treat malformed or invalid signatures uniformly.
  }
  throw new Error("Checkout security approval requires a valid ML-DSA-65 signature for this quote.")
}

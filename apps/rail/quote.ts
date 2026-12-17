import { isPaymentRequiredV2 } from "@x402/core/schemas"
import type { PaymentRequired } from "@x402/core/types"
import { amount, network } from "./stellar.ts"

export function validateQuote(challenge: unknown, expected: {
  asset: string
  merchant: string
  url: string
}): PaymentRequired {
  if (!isPaymentRequiredV2(challenge) || challenge.accepts.length !== 1 ||
      challenge.resource?.url !== expected.url) {
    throw new Error("Unexpected x402 challenge")
  }
  const [terms] = challenge.accepts
  if (terms.network !== network || terms.scheme !== "exact" ||
      terms.asset !== expected.asset || terms.payTo !== expected.merchant ||
      terms.amount !== amount || !Number.isInteger(terms.maxTimeoutSeconds) ||
      terms.maxTimeoutSeconds < 1 || terms.maxTimeoutSeconds > 60 ||
      terms.extra?.areFeesSponsored !== true) {
    throw new Error("Quote does not match the approved Testnet purchase")
  }
  const { extra, ...validated } = terms
  return { ...challenge, accepts: [{ ...validated, network, extra }], extensions: challenge.extensions ?? undefined }
}

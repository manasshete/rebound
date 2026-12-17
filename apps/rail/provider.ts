import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { once } from "node:events"
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server"
import {
  decodePaymentSignatureHeader,
  encodePaymentRequiredHeader,
  encodePaymentResponseHeader,
} from "@x402/core/http"
import { ExactStellarScheme } from "@x402/stellar/exact/server"
import type { PaymentRequirements } from "@x402/core/types"
import { amount, catalogPath, network } from "./stellar.ts"
import { digest, openOrders } from "./storage.ts"

type Order = { proof_digest: string; payload: string; hash: string | null; settlement_header: string | null }

export const catalog = {
  version: "v1",
  currency: "USD",
  description: "Fictional demo pricing, billed per minute",
  vendors: [
    { name: "Pine Audio", centsPerMinute: 2 },
    { name: "Harbor Speech", centsPerMinute: 3 },
    { name: "Maple Transcript", centsPerMinute: 4 },
    { name: "Cedar Voice", centsPerMinute: 6 },
    { name: "Meadow Text", centsPerMinute: 8 },
  ],
}

export async function startProvider(config: {
  asset: string
  merchant: string
  payer: string
  accessToken: string
  facilitatorUrl: string
  afterSettlement?: () => void
}) {
  const facilitator = new HTTPFacilitatorClient({ url: config.facilitatorUrl, timeoutMs: 30_000 })
  const resourceServer = new x402ResourceServer(facilitator)
    .register(network, new ExactStellarScheme())
  const database = await openOrders()
  async function lookup(paymentId: string) {
    return (await database.query<Order>(
      "SELECT * FROM rebound_provider.orders WHERE payment_id = $1 AND buyer = $2", [paymentId, config.payer],
    )).rows[0]
  }
  let requirements: ReturnType<typeof resourceServer.buildPaymentRequirements> | undefined
  let currentTerms: PaymentRequirements | undefined
  let url: string
  const server = createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store")
    const lookupId = request.url?.match(/^\/receipts\/([a-f0-9]{32})$/)?.[1]
    if ((!lookupId && request.url !== catalogPath) || request.method !== "GET") {
      response.writeHead(404).end()
      return
    }
    if (request.headers.authorization !== `Bearer ${config.accessToken}`) {
      response.writeHead(401).end()
      return
    }

    try {
      if (lookupId) {
        const order = await lookup(lookupId)
        if (!order?.hash) {
          response.writeHead(order ? 202 : 404).end()
          return
        }
        response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
          paymentId: lookupId, hash: order.hash, payload: order.payload, digest: digest(order.payload),
        }))
        return
      }
      const proof = request.headers["payment-signature"]
      if (typeof proof !== "string") {
        requirements ??= resourceServer.initialize().then(() => resourceServer.buildPaymentRequirements({
          scheme: "exact", network, payTo: config.merchant,
          price: { asset: config.asset, amount }, maxTimeoutSeconds: 60,
        })).catch(error => { requirements = undefined; throw error })
        const options = await requirements
        if (options.length !== 1) throw new Error("Expected one Testnet payment option")
        currentTerms = options[0]
        const termsResponse = await resourceServer.createPaymentRequiredResponse(options, {
          url, description: "Transcription pricing snapshot", mimeType: "application/json",
        })
        const header = encodePaymentRequiredHeader(termsResponse)
        response.writeHead(402, { "PAYMENT-REQUIRED": header }).end()
        return
      }
      const paymentId = request.headers["rebound-payment-id"]
      if (typeof paymentId !== "string" || !/^[a-f0-9]{32}$/.test(paymentId)) {
        response.writeHead(422).end("A Rebound payment identifier is required")
        return
      }
      const proofDigest = digest(proof)
      const previous = await lookup(paymentId)
      if (previous) {
        if (previous.proof_digest !== proofDigest) response.writeHead(409).end()
        else if (previous.settlement_header) sendPaid(previous.settlement_header, previous.payload)
        else response.writeHead(202).end()
        return
      }
      if (!currentTerms) {
        response.writeHead(409).end("Request a quote before sending a payment")
        return
      }
      const payload = decodePaymentSignatureHeader(proof)
      const terms = currentTerms
      const preparedResult = JSON.stringify(catalog)
      const claimed = await database.query(
        "INSERT INTO rebound_provider.orders (payment_id, buyer, proof_digest, payload) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
        [paymentId, config.payer, proofDigest, preparedResult],
      )
      if (claimed.rowCount !== 1) {
        response.writeHead(409).end("This payer already has an order")
        return
      }
      const verification = await resourceServer.verifyPayment(payload, terms)
      if (!verification.isValid || verification.payer !== config.payer) {
        response.writeHead(403).end("Facilitator did not verify the authorized payer")
        return
      }
      const receipt = await resourceServer.settlePayment(payload, terms)
      if (!receipt.success || receipt.network !== network || !/^[a-f0-9]{64}$/.test(receipt.transaction)) {
        response.writeHead(502).end("Facilitator did not confirm settlement")
        return
      }
      const header = encodePaymentResponseHeader(receipt)
      await database.query("UPDATE rebound_provider.orders SET hash = $1, settlement_header = $2 WHERE payment_id = $3 AND buyer = $4",
        [receipt.transaction, header, paymentId, config.payer])
      if (config.afterSettlement) {
        config.afterSettlement()
        response.destroy()
        return
      }
      sendPaid(header, preparedResult)
    } catch {
      response.writeHead(502).end("Could not complete the payment flow")
    }

    function sendPaid(header: string, payload: string) {
      response.writeHead(200, {
        "Content-Type": "application/json",
        "PAYMENT-RESPONSE": header,
      }).end(payload)
    }
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${catalogPath}`
  return { server, url }
}

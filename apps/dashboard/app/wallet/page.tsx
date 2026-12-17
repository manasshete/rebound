import type { Metadata } from "next"
import WalletFunding from "./wallet-funding"

export const metadata: Metadata = { title: "Wallet funding" }

export default function WalletPage() {
  return <>
    <section className="page-title">
      <p className="eyebrow">STELLAR TESTNET</p>
      <h1>Fund a live mission</h1>
      <p className="lede">Sign a Testnet deposit from your wallet, then run a real x402 purchase from the dedicated payer.</p>
    </section>
    <WalletFunding />
  </>
}

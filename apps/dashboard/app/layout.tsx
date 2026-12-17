import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import "../../console/console.css"

export const metadata: Metadata = {
  title: { default: "Rebound", template: "%s · Rebound" },
  description: "Inspect Stellar Testnet payments and recovered results.",
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>
    <a className="skip" href="#main">Skip to content</a>
    <header className="header"><div className="wrap mast">
      <Link className="wordmark" href="/" aria-label="Rebound overview"><span className="mark" aria-hidden="true">↶</span>Rebound</Link>
      <nav aria-label="Main navigation">
        <Link href="/missions">Missions</Link><Link href="/receipts">Receipts</Link><Link href="/controls">Controls</Link><Link href="/wallet">Wallet</Link>
      </nav>
      <span className="network"><i />Stellar Testnet</span>
    </div></header>
    <main id="main" className="wrap">{children}</main>
    <footer className="wrap footer"><Link href="/">Rebound</Link><span>Local operator console</span><a href="https://github.com/manasshete/rebound">GitHub ↗</a></footer>
  </body></html>
}

"use client"

import { useEffect, useState } from "react"
import { getNetworkDetails, requestAccess, signTransaction } from "@stellar/freighter-api"

const testnet = "Test SDF Network ; September 2015"
const sessionKey = "rebound.testnet.funding"
type Status = { id: string; state: "QUOTED" | "SUBMITTED" | "CONFIRMED"; hash?: string }
type Quote = Status & { owner: string; payer: string; asset: string; issuer: string; amount: string; fee: string; unsignedXdr: string; pqChallenge: string | null; zkChallenge: string | null }

async function api<T>(data: Record<string, string | boolean>) {
  const response = await fetch("/api/wallet", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result as T
}

async function readWallet() {
  const wallet = await requestAccess()
  if (wallet.error || !wallet.address) throw new Error("Open Freighter in your browser and approve the connection.")
  const network = await getNetworkDetails()
  if (network.networkPassphrase !== testnet) throw new Error("Switch Freighter to Stellar Testnet before continuing.")
  return wallet.address
}

export default function WalletFunding() {
  const [owner, setOwner] = useState("")
  const [quote, setQuote] = useState<Quote>()
  const [funding, setFunding] = useState<Status>()
  const [fundingId, setFundingId] = useState("")
  const [missionId, setMissionId] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [crash, setCrash] = useState(false)
  const [pqSignature, setPqSignature] = useState("")
  const [zkProof, setZkProof] = useState("")
  useEffect(() => {
    setFundingId(sessionStorage.getItem(sessionKey) ?? "")
  }, [])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMessage("")
    try {
      await action()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The action could not complete.")
    } finally {
      setBusy(false)
    }
  }

  return <div className="wallet-grid">
    <section className="panel">
      <h2>Wallet and deposit</h2>
      <p>Use a classic Stellar account with Testnet XLM for fees and the configured token trustline.</p>
      <div className="actions">
        <button className="button secondary" disabled={busy} onClick={() => run(async () => {
          const address = await readWallet()
          if (address !== owner) setQuote(undefined)
          setOwner(address)
        })}>{owner ? "Reconnect wallet" : "Connect Freighter"}</button>
        <button className="button primary" disabled={busy || !owner || (funding && funding.state !== "QUOTED")}
          onClick={() => run(async () => {
            setPqSignature("")
            setZkProof("")
            setQuote(await api<Quote>({ action: "quote", owner }))
          })}>Review deposit</button>
      </div>
      {owner && <p className="mono id">{owner}</p>}
      {quote && (!funding || funding.state === "QUOTED") && <>
        <dl className="details">
          <dt>Send</dt><dd>{quote.amount} {quote.asset}</dd>
          <dt>Issuer</dt><dd>{quote.issuer}</dd>
          <dt>Dedicated payer</dt><dd>{quote.payer}</dd>
          <dt>Fee limit</dt><dd>{quote.fee} XLM</dd>
        </dl>
        {quote.pqChallenge && <fieldset className="checkout-control">
          <legend>Post-quantum approval</legend>
          <p>Sign the decoded challenge with the enrolled ML-DSA-65 approver.</p>
          <label>Challenge (base64url)<textarea rows={3} readOnly value={quote.pqChallenge} /></label>
          <label>Approval signature (base64url)<textarea rows={3} maxLength={4412}
            value={pqSignature} onChange={event => setPqSignature(event.target.value)} /></label>
        </fieldset>}
        {quote.zkChallenge && <fieldset className="checkout-control">
          <legend>Zero-knowledge credential proof</legend>
          <p>Generate a proof for the public challenge with your enrolled credential.</p>
          <label>Public challenge<input type="text" readOnly value={quote.zkChallenge} /></label>
          <label>Proof bundle (JSON)<textarea rows={4} maxLength={8000}
            value={zkProof} onChange={event => setZkProof(event.target.value)} /></label>
        </fieldset>}
        <button className="button primary" disabled={busy} onClick={() => run(async () => {
          const controls = { pqSignature: pqSignature.trim(), zkProof: zkProof.trim() }
          await api({ action: "authorize", id: quote.id, ...controls })
          if (await readWallet() !== quote.owner) throw new Error("The wallet account changed. Reconnect and review a new deposit.")
          const signed = await signTransaction(quote.unsignedXdr, { networkPassphrase: testnet, address: quote.owner })
          if (signed.error || !signed.signedTxXdr || signed.signerAddress !== quote.owner) {
            throw new Error("Funding was not signed by the connected wallet.")
          }
          sessionStorage.setItem(sessionKey, quote.id)
          setFundingId(quote.id)
          setFunding(await api<Status>({ action: "submit", id: quote.id, signedXdr: signed.signedTxXdr, ...controls }))
        })}>Sign and submit deposit</button>
      </>}
      {fundingId && <div className="actions"><button className="button secondary" disabled={busy} onClick={() => run(async () =>
        setFunding(await api<Status>({ action: "status", id: fundingId })))}>Check funding status</button></div>}
      {funding && <p aria-live="polite">
        {funding.state === "CONFIRMED" ? "Deposit confirmed on Testnet." : funding.state === "SUBMITTED" ?
          "Deposit submitted. Check the original transaction for confirmation." : "Deposit awaiting submission."}
        {funding.hash && <> <a href={`https://stellar.expert/explorer/testnet/tx/${funding.hash}`}>View funding transaction ↗</a></>}
      </p>}
    </section>
    <section className="panel">
      <h2>Live x402 purchase</h2>
      <p>The dedicated payer spends 0.10 of the configured Testnet token on the catalog. The worker saves the receipt and builds the report.</p>
      <label className="check"><input type="checkbox" checked={crash} onChange={event => setCrash(event.target.checked)} /> Restart the worker after settlement</label>
      <button className="button primary" disabled={busy || funding?.state !== "CONFIRMED" || Boolean(missionId)}
        onClick={() => run(async () => {
          const result = await api<{ id: string; state: string }>({ action: "run", id: funding!.id, crash })
          setMissionId(result.id)
          setMessage(result.state === "COMPLETE" ? "The live mission completed." : "The mission is awaiting recovery.")
        })}>Run live purchase</button>
      {missionId && <p><a href={`/missions/${missionId}`}>Open live mission ↗</a></p>}
      <p role="status">{busy ? "Waiting for the current operation…" : message}</p>
    </section>
  </div>
}

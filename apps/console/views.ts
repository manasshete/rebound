import type { ConsoleMission } from "./records.ts"

const pages = [["/missions", "Missions"], ["/receipts", "Receipts"], ["/controls", "Controls"]] as const
const html = (value: unknown) => String(value).replace(/[&<>"']/g,
  char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!)
const token = (value: string) => {
  const units = BigInt(value)
  return `${units / 10_000_000n}.${String(units % 10_000_000n).padStart(7, "0").replace(/0{1,5}$/, "")}`
}
const dollars = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100)
const short = (value: string) => `${html(value.slice(0, 10))}…${html(value.slice(-6))}`

export function layout(path: string, title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="description" content="Inspect Stellar Testnet payments and recovered results.">
    <title>${html(title)} · Rebound</title><link rel="stylesheet" href="/console.css"></head>
    <body><a class="skip" href="#main">Skip to content</a>
    <header class="header"><div class="wrap mast">
      <a class="wordmark" href="/" aria-label="Rebound overview"><span class="mark" aria-hidden="true">↶</span>Rebound</a>
      <nav aria-label="Main navigation">${pages.map(([href, label]) =>
        `<a href="${href}"${path.startsWith(href) ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
      <span class="network"><i></i>Stellar Testnet</span>
    </div></header>
    <main id="main" class="wrap">${body}</main>
    <footer class="wrap footer"><a href="/">Rebound</a><span>Local operator console</span><a href="https://github.com/manasshete/rebound">GitHub ↗</a></footer></body></html>`
}

const heading = (eyebrow: string, title: string, text: string) =>
  `<section class="page-title"><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="lede">${text}</p></section>`
const empty = (text: string) => `<div class="panel empty"><h2>No records yet</h2><p>${text}</p><a href="/controls">View operator commands ↗</a></div>`
const badge = (mission: ConsoleMission) =>
  `<span class="status ${mission.evidence ? "success" : "waiting"}"><i></i>${html(mission.status)}</span>`
const metric = (label: string, value: string | number, foot = "") =>
  `<div class="metric"><span>${label}</span><strong>${value}</strong>${foot ? `<small>${foot}</small>` : ""}</div>`

export function overview(missions: ConsoleMission[]) {
  return `<section class="hero">
    <div class="orbit" aria-hidden="true"><i></i><i></i><i></i><b></b></div>
    <div class="hero-copy"><p class="eyebrow">AGENT PAYMENT RECOVERY</p>
    <h1>Payments with<br><em>proof.</em></h1>
    <p class="lede">Trace an agent’s purchase from the first reservation to the verified Stellar transfer and recovered result.</p>
    <div class="actions"><a class="button primary" href="/missions">Open missions <span>↗</span></a><a class="button secondary" href="/receipts">Explore receipts</a></div></div>
    <div class="orbit-label" aria-hidden="true"><span>●</span> STELLAR TESTNET <hr> REBOUND SYSTEMS</div>
  </section>
  <section aria-labelledby="activity" class="section"><div class="section-title"><h2 id="activity">Network activity</h2><span>LOCAL TESTNET RECORDS</span></div>
    <div class="metrics">${metric("Missions", missions.length)}${metric("Verified payments", missions.filter(m => m.payment).length)}${metric("Reports completed", missions.filter(m => m.evidence).length)}${metric("Open missions", missions.filter(m => !m.evidence).length)}</div>
  </section>
  <section class="section"><div class="section-title"><h2>Workspaces</h2></div><div class="links">
    ${[["/missions","Mission control","Track reservation, settlement, and delivery."],["/receipts","Payment receipts","Open verified transactions and report evidence."],["/controls","Operator controls","Review spending limits and recovery commands."]].map(([href, title, text]) =>
      `<a class="panel tile" href="${href}"><span>↗</span><h3>${title}</h3><p>${text}</p></a>`).join("")}
  </div></section>`
}

export function missionList(missions: ConsoleMission[], receipts = false) {
  const visible = receipts ? missions.filter(mission => mission.payment) : missions
  return heading("OPERATOR CONSOLE", receipts ? "Payment receipts" : "Mission control",
    receipts ? "Inspect verified Stellar transfers linked to their original orders." : "Follow each agent purchase through settlement and result delivery.") +
    (visible.length ? `<div class="table-wrap"><table><thead><tr><th scope="col">Order</th><th scope="col">Status</th><th scope="col">${receipts ? "Transfer" : "Payer"}</th><th scope="col">${receipts ? "Spent" : "Reserved"}</th></tr></thead>
    <tbody>${visible.map(mission => `<tr><td><a class="mono" href="/${receipts ? "receipts" : "missions"}/${mission.id}">${short(mission.id)} ↗</a></td>
    <td>${badge(mission)}</td><td class="mono">${short(receipts ? mission.payment!.hash : mission.payer)}</td>
    <td>${token(receipts ? mission.balance.spent : mission.balance.reserved)} <small>${html(mission.asset)}</small></td></tr>`).join("")}</tbody></table></div>` : empty("This workspace has no matching Testnet records."))
}

export function missionDetail(mission: ConsoleMission, receiptOnly: boolean) {
  const payment = mission.payment
  const result = mission.evidence
  const hash = payment?.hash && /^[a-f0-9]{64}$/.test(payment.hash) ? payment.hash : undefined
  return heading(receiptOnly ? "VERIFIED RECEIPT" : "MISSION RECORD", receiptOnly ? "Transfer receipt" : "Compare transcription APIs",
    `Order <span class="mono id">${html(mission.id)}</span>`) +
    `<div class="detail-header">${badge(mission)}<a class="button secondary" href="/${receiptOnly ? "missions" : "receipts"}/${mission.id}"${receiptOnly || payment ? "" : " hidden"}>${receiptOnly ? "Open mission" : "Open receipt"} ↗</a></div>
    <div class="metrics">${metric("Available", token(mission.balance.available), html(mission.asset))}
    ${metric("Reserved", token(mission.balance.reserved), html(mission.asset))}${metric("Spent", token(mission.balance.spent), html(mission.asset))}</div>
    <section class="section panel"><h2>Settlement</h2><dl class="details"><dt>Payer</dt><dd>${html(mission.payer)}</dd><dt>Merchant</dt><dd>${html(mission.merchant)}</dd><dt>Asset contract</dt><dd>${html(mission.contract)}</dd>
    ${hash ? `<dt>Transaction</dt><dd><a href="https://stellar.expert/explorer/testnet/tx/${hash}">${hash} ↗</a></dd><dt>Ledger</dt><dd>${html(payment!.ledger)}</dd>` : "<dt>Transaction</dt><dd>Awaiting verified settlement</dd>"}</dl></section>
    ${result ? `<section class="section"><div class="section-title"><h2>Recovered report</h2></div><div class="panel report"><p>${html(result.report.assumption)}</p><p><strong>Recommended</strong> · ${html(result.report.recommended)}</p>
    <div class="table-wrap"><table><thead><tr><th scope="col">Vendor</th><th scope="col">Monthly price</th><th scope="col">Source</th></tr></thead><tbody>${result.report.rows.map(row => `<tr><td>${html(row.name)}</td><td>${dollars(row.monthlyCents)}</td><td>${html(row.source)}</td></tr>`).join("")}</tbody></table></div>
    <dl class="details"><dt>Dispatch worker</dt><dd>${html(result.dispatchedBy)}</dd><dt>Completion worker</dt><dd>${html(result.completedBy)}</dd><dt>Result digest</dt><dd>${html(result.digest)}</dd></dl></div></section>` :
      `<section class="section panel"><h2>Result pending</h2><p>${payment ? "The payment is booked. The catalog or report still needs recovery." : "The reservation remains held until the original transaction can be verified."}</p></section>`}`
}

export function controls() {
  return heading("OPERATOR CONSOLE", "Payment controls", "Review the limits applied to Testnet purchases and resume an existing mission.") +
    `<div class="links">
      <div class="panel"><h2>Purchase scope</h2><p>One catalog purchase per payer. The worker checks the selected merchant, asset contract, Testnet network, and exact price before signing.</p></div>
      <div class="panel"><h2>Fixed price</h2><p>0.10 of the configured Testnet token. A dedicated payer can hold up to 1.00 token for this workflow.</p></div>
      <div class="panel"><h2>Recovery</h2><p>Recovery looks up the original receipt and leaves uncertain funds reserved.</p></div>
    </div><section class="section panel"><h2>Operator commands</h2><dl class="details commands">
      <dt>Provision</dt><dd><code>pnpm setup:live</code></dd><dt>Run mission</dt><dd><code>pnpm demo:live</code></dd>
      <dt>Recover existing order</dt><dd><code>pnpm demo:live --recover</code></dd></dl>
      <p>The console reads local mission databases. Provisioning and payments run from the terminal.</p></section>`
}

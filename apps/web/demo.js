const node = id => document.getElementById(id)
const buttons = [node("run"), node("crash"), node("deny")]
const replayRows = [
  ["Pine Audio", 20], ["Harbor Speech", 30], ["Maple Transcript", 40], ["Cedar Voice", 60], ["Meadow Text", 80],
]
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)")

function event(message) {
  const entry = document.createElement("li")
  entry.textContent = message
  node("timeline").append(entry)
}

function balances(available, reserved, spent) {
  for (const [id, value] of Object.entries({ available, reserved, spent })) node(id).textContent = value
}

function showReport() {
  node("recommendation").textContent = "Pine Audio is the cheapest at $20 per month using the fictional catalog v1."
  node("rows").replaceChildren(...replayRows.map(([name, dollars], index) => {
    const row = document.createElement("tr")
    for (const text of [name, `$${dollars}.00`, `Catalog v1 · row ${index + 1}`]) {
      const cell = document.createElement("td")
      cell.textContent = text
      row.append(cell)
    }
    return row
  }))
  node("report").hidden = false
}

const pause = () => new Promise(resolve => setTimeout(resolve, reducedMotion.matches ? 0 : 425))
async function run(mode) {
  for (const button of buttons) button.disabled = true
  try {
    node("timeline").replaceChildren()
    node("report").hidden = true
    balances("1.00", "0.00", "0.00")
    node("receipt").textContent = "Checking the catalog quote."
    if (mode === "deny") {
      event("Quote rejected. 0.40 exceeds the 0.25 per-purchase ceiling.")
      node("receipt").textContent = "No authorization created."
      return
    }
    const order = crypto.randomUUID().slice(0, 8)
    event(`Reserved 0.10 for order ${order}.`)
    balances("0.90", "0.10", "0.00")
    await pause()
    event("Provider saved the settlement and catalog.")
    if (mode === "crash") {
      event("The paid response disappeared and the worker stopped.")
      await pause()
      event(`Replacement worker retrieved the original receipt for order ${order}.`)
    }
    await pause()
    balances("0.90", "0.00", "0.10")
    event("Confirmed one transfer and built the report from the saved snapshot.")
    node("receipt").textContent = `Illustrative receipt · ${order} · 0.10 spent`
    showReport()
  } finally {
    for (const button of buttons) button.disabled = false
  }
}

buttons.forEach((button, index) => button.addEventListener("click", () => run(["normal", "crash", "deny"][index])))

try {
  const response = await fetch("/evidence.json")
  if (!response.ok) throw new Error("Evidence unavailable")
  const run = await response.json()
  if (!/^[a-f0-9]{64}$/.test(run.hash)) throw new Error("Invalid transaction hash")
  node("recorded").textContent = `Worker ${run.dispatchedBy} stopped after settlement. Worker ${run.completedBy} recovered order ${run.paymentId} and verified one 0.10 REBOUNDTEST transfer.`
  node("transaction").href = `https://stellar.expert/explorer/testnet/tx/${run.hash}`
  node("transaction").hidden = false
} catch {
  node("recorded").textContent = "Recorded evidence is unavailable. The interactive replay is still available."
}

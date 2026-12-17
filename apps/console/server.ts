import { createServer } from "node:http"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { readMissions } from "./records.ts"
import { controls, layout, missionDetail, missionList, overview } from "./views.ts"

const stylesheet = readFileSync(new URL("./console.css", import.meta.url))
const directory = resolve(process.env.REBOUND_ARTIFACTS_DIR ?? "artifacts")

const server = createServer((request, response) => {
  response.setHeader("Cache-Control", "no-store")
  response.setHeader("X-Content-Type-Options", "nosniff")
  response.setHeader("Referrer-Policy", "no-referrer")
  response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  if (request.method !== "GET") {
    response.writeHead(405, { Allow: "GET" }).end()
    return
  }
  const path = (request.url ?? "/").split("?")[0]
  if (path === "/console.css") {
    response.writeHead(200, { "Content-Type": "text/css; charset=utf-8" }).end(stylesheet)
    return
  }

  const send = (status: number, title: string, body: string) =>
    response.writeHead(status, { "Content-Type": "text/html; charset=utf-8" }).end(layout(path, title, body))
  try {
    if (path === "/controls") {
      send(200, "Controls", controls())
      return
    }
    const detailRoute = path.match(/^\/(missions|receipts)\/([a-f0-9]{32})$/)
    if (path === "/" || path === "/missions" || path === "/receipts" || detailRoute) {
      const missions = readMissions(directory)
      if (path === "/") send(200, "Overview", overview(missions))
      else if (!detailRoute) send(200, path === "/missions" ? "Missions" : "Receipts", missionList(missions, path === "/receipts"))
      else {
        const mission = missions.find(record => record.id === detailRoute[2])
        const receipt = detailRoute[1] === "receipts"
        if (mission && (!receipt || mission.payment)) {
          send(200, receipt ? "Transfer receipt" : "Mission", missionDetail(mission, receipt))
        } else send(404, "Record unavailable", '<h1>Record unavailable</h1><p><a href="/missions">Return to missions</a></p>')
      }
      return
    }
    send(404, "Page unavailable", '<h1>Page unavailable</h1><p><a href="/">Return to overview</a></p>')
  } catch (error) {
    console.error("Could not read the local mission records", error instanceof Error ? error.name : "")
    send(503, "Records unavailable", '<h1>Records unavailable</h1><p>Refresh the page to try reading the workspace again.</p>')
  }
})

server.listen(Number(process.env.PORT ?? 4322), "127.0.0.1", () => {
  const address = server.address()
  if (address && typeof address !== "string") console.log(`Rebound console at http://127.0.0.1:${address.port}`)
})

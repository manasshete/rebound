import { createServer } from "node:http"
import { readFile } from "node:fs/promises"

const routes = new Map([
  ["/", ["./index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["./styles.css", "text/css; charset=utf-8"]],
  ["/demo.js", ["./demo.js", "text/javascript; charset=utf-8"]],
  ["/evidence.json", ["../../docs/recovery-run.json", "application/json"]],
])
const server = createServer(async (request, response) => {
  const file = request.url && routes.get(request.url)
  if (request.method !== "GET" || !file) {
    response.writeHead(404).end()
    return
  }
  try {
    const content = await readFile(new URL(file[0], import.meta.url))
    response.writeHead(200, {
      "Content-Type": file[1],
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    }).end(content)
  } catch {
    response.writeHead(404).end()
  }
})
server.listen(Number(process.env.PORT ?? 4321), "127.0.0.1", () => {
  const address = server.address()
  if (address && typeof address !== "string") console.log(`Rebound demo at http://127.0.0.1:${address.port}`)
})

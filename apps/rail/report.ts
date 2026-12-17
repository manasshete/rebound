import { catalog } from "./provider.ts"

export function buildReport(payload: string) {
  const snapshot: typeof catalog = JSON.parse(payload)
  if (snapshot.version !== "v1" || snapshot.currency !== "USD" ||
      !Array.isArray(snapshot.vendors) || snapshot.vendors.length !== 5 ||
      snapshot.vendors.some(row => typeof row.name !== "string" || !Number.isSafeInteger(row.centsPerMinute) ||
        row.centsPerMinute < 0 || row.centsPerMinute > 100_000)) {
    throw new Error("The paid catalog has an unexpected schema")
  }
  const rows = snapshot.vendors.map(({ name, centsPerMinute }, index) => ({
    name, monthlyCents: centsPerMinute * 1000, source: `catalog/v1 row ${index + 1}`,
  })).sort((a, b) => a.monthlyCents - b.monthlyCents)
  return { assumption: "1,000 minutes per month at fictional demo rates", recommended: rows[0].name, rows }
}

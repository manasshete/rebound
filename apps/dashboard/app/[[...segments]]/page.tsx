import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { readMissions } from "../../../console/records.ts"
import { controls, missionDetail, missionList, overview } from "../../../console/views.ts"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type PageProps = { params: Promise<{ segments?: string[] }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { segments = [] } = await params
  const [page, id] = segments
  return { title: ({ missions: id ? "Mission" : "Missions", receipts: id ? "Transfer receipt" : "Receipts",
    controls: "Controls" } as Record<string, string>)[page] ?? "Overview" }
}

export default async function Page({ params }: PageProps) {
  const { segments = [] } = await params
  const [page, id] = segments
  if (page === "controls" && !id) return <div dangerouslySetInnerHTML={{ __html: controls() }} />
  if (segments.length > 2 || (page && page !== "missions" && page !== "receipts") ||
      (id && !/^[a-f0-9]{32}$/.test(id))) notFound()

  let missions: Awaited<ReturnType<typeof readMissions>>
  try {
    missions = await readMissions(id)
  } catch (error) {
    console.error("Could not read PostgreSQL mission records", error instanceof Error ? error.name : "")
    return <section className="page-title"><h1>Records unavailable</h1><p>Check the PostgreSQL connection and reload this page.</p></section>
  }
  const receipt = page === "receipts"
  if (id) {
    const mission = missions[0]
    if (!mission || (receipt && !mission.payment)) notFound()
    return <div dangerouslySetInnerHTML={{ __html: missionDetail(mission, receipt) }} />
  }
  return <div dangerouslySetInnerHTML={{ __html: page ? missionList(missions, receipt) : overview(missions) }} />
}

"use client"

import React, { useMemo, useState } from "react"
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from "recharts"
import { AqAlertTriangle, AqRefreshCw01 } from "@airqo/icons-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { DayHealthGrid, LikelyCauseCard } from "@/components/diagnostics/DeviceDiagnosisParts"
import { LifecycleBadge } from "@/components/diagnostics/DiagnosticBadges"
import { ToneBadge, VerdictBadge } from "@/components/collocation/CollocationBadges"
import { toast } from "@/hooks/use-toast"
import { useCollocationDiagnosis, useCollocationSeries } from "@/hooks/use-collocation"
import { calendarDate, causeTitleFor, deviceDayRows, fmt, matrixColor, seriesToRows, seriesToScatter } from "@/lib/collocation"
import { cn } from "@/lib/utils"
import { collocationService } from "@/services/collocation.service"
import type { Averaging, SessionDetail } from "@/types/collocation.types"

const DEVICE_COLORS = ["#2563eb", "#16a34a", "#d97706", "#9333ea", "#0891b2", "#dc2626", "#4f46e5", "#65a30d", "#c026d3", "#0d9488"]
const tick = (value: string, averaging: Averaging) =>
  averaging === "24h" ? value.slice(5) : new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit" })

/** A request that failed with nothing to show: what went wrong and a way to try again. */
function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
        <AqAlertTriangle aria-hidden className="h-8 w-8 text-amber-500" />
        <p className="text-sm text-muted-foreground">{message}</p>
        <Button variant="outline" onClick={onRetry} className="gap-2"><AqRefreshCw01 className="h-4 w-4" />Try again</Button>
      </CardContent>
    </Card>
  )
}

// ── Agreement ────────────────────────────────────────────────────────────────

export function AgreementTab({ group, session }: { group: string; session: SessionDetail }) {
  const [averaging, setAveraging] = useState<Averaging>(session.targets.averaging)
  const series = useCollocationSeries(group, session.id, { averaging, max_devices: 10 })
  const rows = useMemo(() => seriesToRows(series.data), [series.data])
  const devices = series.data?.devices ?? []
  const [scatterDevice, setScatterDevice] = useState<string | null>(null)
  const selected = scatterDevice || devices[0]?.device_id || null
  const points = useMemo(() => (selected ? seriesToScatter(series.data, selected) : []), [series.data, selected])
  const fit = session.devices.find((d) => d.device_id === selected)?.result?.reference
  const maxXY = useMemo(() => {
    const top = Math.max(10, ...points.map((p) => Math.max(p.x, p.y)))
    return Math.ceil(top / 10) * 10      // a round axis both ways, so the 1:1 line is the diagonal
  }, [points])
  const pairwise = session.result?.pairwise

  if (series.isLoading) return <Skeleton className="h-80 w-full" />
  if (series.isError && !series.data) {
    return <LoadError message={series.error.message || "Couldn't load the chart data."} onRetry={() => series.refetch()} />
  }
  if (!series.data || !series.data.times.length) {
    return <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No readings in this session yet.</CardContent></Card>
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Averaging</span>
        {(["1h", "24h"] as Averaging[]).map((a) => (
          <Button key={a} size="sm" variant={averaging === a ? "default" : "outline"} onClick={() => setAveraging(a)}>{a === "1h" ? "Hourly" : "Daily"}</Button>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">PM2.5 over time</CardTitle>
          <CardDescription>
            Each device, the median of the devices{series.data.reference ? ", and the reference (black)" : ""}. Devices that read together should overlap.
            {series.data.truncated && " Showing the 10 devices with the weakest results."}
          </CardDescription>
        </CardHeader>
        <CardContent className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="time" tickFormatter={(v) => tick(String(v), averaging)} minTickGap={40} fontSize={11} />
              <YAxis fontSize={11} unit=" µg" width={56} />
              <Tooltip labelFormatter={(v) => tick(String(v), averaging)} formatter={(value) => (typeof value === "number" ? `${fmt(value, 1)} µg/m³` : "—")} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {devices.map((d, i) => (
                <Line key={d.device_id} type="monotone" dataKey={d.device_id} name={d.device_name} stroke={DEVICE_COLORS[i % DEVICE_COLORS.length]}
                  strokeOpacity={0.55} dot={false} strokeWidth={1.2} connectNulls={false} isAnimationActive={false} />
              ))}
              <Line type="monotone" dataKey="peer_median" name="Median of devices" stroke="#64748b" strokeDasharray="5 3" dot={false} strokeWidth={1.6} isAnimationActive={false} />
              {series.data.reference && (
                <Line type="monotone" dataKey="reference" name="Reference" stroke="#0f172a" dot={false} strokeWidth={2.2} isAnimationActive={false} />
              )}
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {series.data.reference && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Against the reference</CardTitle>
            <CardDescription>
              Points on the dashed 1:1 line read exactly like the reference.
              {fit?.slope !== undefined && fit?.slope !== null && ` This device: sensor = ${fmt(fit.intercept)} + ${fmt(fit.slope, 3)} × reference, R² ${fmt(fit.r2)} (${fit.averaging}).`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {devices.map((d) => (
                <Button key={d.device_id} size="sm" variant={selected === d.device_id ? "default" : "outline"} onClick={() => setScatterDevice(d.device_id)}>
                  {d.device_name}
                </Button>
              ))}
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, bottom: 16, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis type="number" dataKey="x" name="Reference" unit=" µg" domain={[0, maxXY]} allowDataOverflow fontSize={11}
                    label={{ value: "Reference (µg/m³)", position: "insideBottom", offset: -8, fontSize: 11 }} />
                  <YAxis type="number" dataKey="y" name="Device" unit=" µg" domain={[0, maxXY]} allowDataOverflow fontSize={11} width={56} />
                  <ZAxis range={[18, 18]} />
                  <Tooltip formatter={(value) => (typeof value === "number" ? `${fmt(value, 1)} µg/m³` : "—")} />
                  <Scatter data={points} fill="#2563eb" fillOpacity={0.5} isAnimationActive={false} />
                  <Scatter data={[{ x: 0, y: 0 }, { x: maxXY, y: maxXY }]} line={{ stroke: "#94a3b8", strokeDasharray: "5 4" }} shape={() => <g />} legendType="none" isAnimationActive={false} />
                  {fitLine(fit?.intercept, fit?.slope, maxXY) && (
                    <Scatter data={fitLine(fit?.intercept, fit?.slope, maxXY)!} line={{ stroke: "#dc2626" }} shape={() => <g />} legendType="none" isAnimationActive={false} />
                  )}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {pairwise && pairwise.device_ids.length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">How closely each pair of devices agrees</CardTitle>
            <CardDescription>Hourly correlation (r) between every pair. Green pairs move together; a red row points to the odd one out.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <PairwiseMatrix ids={pairwise.device_ids} r={pairwise.r} names={Object.fromEntries(session.devices.map((d) => [d.device_id, d.device_name || d.device_id]))} />
          </CardContent>
        </Card>
      )}
      {pairwise?.truncated && <p className="text-sm text-muted-foreground">Too many devices to show every pair; see each device’s agreement with the others in Devices.</p>}
    </div>
  )
}

/** The fitted line sensor = a + b·reference, clipped to the square [0, top]. */
function fitLine(a: number | null | undefined, b: number | null | undefined, top: number): { x: number; y: number }[] | null {
  if (a === null || a === undefined || b === null || b === undefined || b <= 0) return null
  const x0 = a < 0 ? -a / b : 0
  const x1 = a + b * top > top ? (top - a) / b : top
  if (x1 <= x0) return null
  return [{ x: x0, y: a + b * x0 }, { x: x1, y: a + b * x1 }]
}

function PairwiseMatrix({ ids, r, names }: { ids: string[]; r: (number | null)[][]; names: Record<string, string> }) {
  return (
    <table className="text-xs border-separate border-spacing-0.5">
      <thead>
        <tr>
          <th />
          {ids.map((id) => <th key={id} className="px-1 font-medium text-muted-foreground [writing-mode:vertical-rl] rotate-180 h-24 text-left">{names[id] || id}</th>)}
        </tr>
      </thead>
      <tbody>
        {ids.map((row, i) => (
          <tr key={row}>
            <th className="pr-2 text-right font-medium text-muted-foreground whitespace-nowrap">{names[row] || row}</th>
            {ids.map((col, j) => (
              <td key={col} title={`${names[row]} vs ${names[col]}: ${fmt(r[i][j])}`} className={cn("h-8 w-10 rounded text-center tabular-nums", i === j ? "bg-muted" : matrixColor(r[i][j]))}>
                {i === j ? "" : fmt(r[i][j])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ── Diagnosis ────────────────────────────────────────────────────────────────

export function DiagnosisTab({ group, session }: { group: string; session: SessionDetail }) {
  const { data, isLoading, isError, error, refetch } = useCollocationDiagnosis(group, session.id)
  const grid = useMemo(() => deviceDayRows(data?.devices ?? []), [data])
  const [day, setDay] = useState<string | null>(null)
  if (isLoading) return <Skeleton className="h-80 w-full" />
  if (isError && !data) return <LoadError message={error?.message || "Couldn't load the diagnosis."} onRetry={() => refetch()} />
  if (!data || !grid.days.length) {
    return <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No daily diagnoses for these devices in this session yet. The diagnosis runs nightly.</CardContent></Card>
  }
  const dayDevices = day
    ? data.devices.map((d) => ({ d, entry: (d.diagnosis.days || []).find((x) => x.date === day) })).filter((x) => x.entry)
    : []
  const findings = data.devices.flatMap((d) => d.findings).concat(data.findings)
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Daily health of each device</CardTitle>
          <CardDescription>
            Scores from the nightly diagnosis. {data.exclude_engine_failing_days
              ? "Days it found a PM sensor fault on are set aside from accuracy and agreement, and count against completeness."
              : "Days with a PM sensor fault are kept in the statistics for this session."}
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <DayHealthGrid days={grid.days} overall={grid.overall} rows={grid.rows} highlight={day} onSelectDay={setDay} />
          {Object.keys(grid.excluded).length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Set aside: {Object.entries(grid.excluded).map(([id, dates]) => `${data.devices.find((d) => d.device_id === id)?.device_name} (${dates.length} day${dates.length === 1 ? "" : "s"})`).join(", ")}
            </p>
          )}
        </CardContent>
      </Card>
      {day && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{calendarDate(day).toLocaleDateString(undefined, { dateStyle: "full" })}</CardTitle></CardHeader>
          <CardContent className="divide-y">
            {dayDevices.map(({ d, entry }) => (
              <div key={d.device_id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-medium w-40 truncate">{d.device_name}</span>
                <LifecycleBadge state={entry!.state} />
                <span className="tabular-nums text-muted-foreground">{fmt(entry!.score, 0)}/100</span>
                {entry!.excluded && <ToneBadge tone="warn">Set aside</ToneBadge>}
                {entry!.top_cause_code && <span className="text-xs text-muted-foreground">{entry!.top_cause_code}</span>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {findings.length > 0 && (
        <div className="grid gap-3 2xl:grid-cols-2">
          {findings.map((f) => <LikelyCauseCard key={f.cause_code} diagnosis={f} date={(session.result?.computed_at || new Date().toISOString()).slice(0, 10)} compact />)}
        </div>
      )}
    </div>
  )
}

// ── Report ───────────────────────────────────────────────────────────────────

export function ReportTab({ group, session }: { group: string; session: SessionDetail }) {
  const [busy, setBusy] = useState<"pdf" | "csv" | null>(null)
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
  }
  const fileBase = session.name.replace(/[^\w-]+/g, "_").slice(0, 80) || "collocation"
  const pdf = async () => {
    setBusy("pdf")
    try {
      const report = await collocationService.getReport(group, session.id)
      const { buildCollocationReportPdf } = await import("@/lib/reports/collocation-report-pdf")
      buildCollocationReportPdf(report).save(`${fileBase}_report.pdf`)
    } catch (error) {
      toast({ title: "Couldn't build the report", description: (error as Error).message, variant: "destructive" })
    } finally {
      setBusy(null)
    }
  }
  const csv = async () => {
    setBusy("csv")
    try {
      save(await collocationService.downloadExport(group, session.id), `${fileBase}_hourly.csv`)
    } catch (error) {
      toast({ title: "Couldn't export the data", description: (error as Error).message, variant: "destructive" })
    } finally {
      setBusy(null)
    }
  }
  const failing = session.devices.filter((d) => d.result && d.result.verdict !== "pass")
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Collocation report (PDF)</CardTitle>
          <CardDescription>The summary, every device’s results and likely causes, and the targets used. {session.result?.is_final ? "Final." : "Provisional until the session ends."}</CardDescription>
        </CardHeader>
        <CardContent><Button disabled={busy !== null} onClick={pdf}>{busy === "pdf" ? "Building…" : "Download PDF"}</Button></CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Hourly data (CSV)</CardTitle>
          <CardDescription>Every hour the session was judged on: both sensors, the screened value, and why an hour was set aside.</CardDescription>
        </CardHeader>
        <CardContent><Button variant="outline" disabled={busy !== null} onClick={csv}>{busy === "csv" ? "Exporting…" : "Download CSV"}</Button></CardContent>
      </Card>
      {failing.length > 0 && (
        <Card className="md:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">Devices to follow up</CardTitle></CardHeader>
          <CardContent className="divide-y">
            {failing.map((d) => (
              <div key={d.device_id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-medium w-40 truncate">{d.device_name}</span>
                <VerdictBadge verdict={d.result?.verdict} />
                <span className="text-muted-foreground">{d.result?.findings[0] ? causeTitleFor(d.result.findings[0].title) : d.result?.reasons.find((r) => r.status === "fail" || r.status === "na")?.message}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

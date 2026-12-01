"use client"

import React from "react"
import Link from "next/link"
import { AqAlertTriangle, AqCheckCircle, AqXCircle } from "@airqo/icons-react"
import { LikelyCauseCard } from "@/components/diagnostics/DeviceDiagnosisParts"
import { ToneBadge } from "@/components/collocation/CollocationBadges"
import {
  CheckGauge, SectionLabel, STATUS_CELL, STATUS_TEXT, STATUS_WORD, StatusIcon, VERDICT_FILL, VERDICT_TEXT,
} from "@/components/collocation/SessionChecks"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  CHECKS, REASON_GROUP_LABELS, beside, checkCell, clusterGap, fmt, kmLabel, nextStepTitle, pct, sessionChecks, sessionWhy,
  shortNames, siteClusters, siteLabel, splitShort, verdictMeta, type SiteCluster,
} from "@/lib/collocation"
import { ROUTES } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import type { Reason, ReasonStatus, SessionDetail, Verdict, WhyCause } from "@/types/collocation.types"

export type SessionTab = "overview" | "devices" | "agreement" | "diagnosis" | "report"

const judged = (session: SessionDetail) => session.devices.filter((d) => d.result)
const isApart = (session: SessionDetail) =>
  Boolean(session.result?.placement?.apart || session.result?.session_reasons?.some((r) => r.code === "devices_apart"))
/** The placement panel needs the devices' sites (missing on older API versions) in more than one place. */
const showsPlacement = (session: SessionDetail, clusters: SiteCluster[] = siteClusters(judged(session))) =>
  isApart(session) && clusters.length > 1

export function OverviewTab({ session, onOpenTab }: { session: SessionDetail; onOpenTab: (tab: SessionTab) => void }) {
  const result = session.result
  if (!result) {
    return (
      <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">
        {session.status === "draft"
          ? "Start the session to collect results."
          : session.status === "cancelled"
            ? "This session was cancelled before any results were saved."
            : "Results appear after the next data sync (nightly), or choose Refresh."}
      </CardContent></Card>
    )
  }
  const day = (result.computed_at || new Date().toISOString()).slice(0, 10)
  // The placement panel explains these itself; when it can't show, keep the finding and the note.
  const placementShown = showsPlacement(session)
  const groupFindings = (result.findings || []).filter((f) => !(placementShown && f.cause_code.startsWith("COLLOCATION_NOT_TOGETHER")))
  const notes = result.data_notes.filter((n) => !(placementShown && n.startsWith("The devices are registered")))
  return (
    <div className="space-y-5">
      <VerdictHero session={session} />
      <ChecksGrid session={session} />
      <NextSteps session={session} onOpenTab={onOpenTab} />

      {(result.reference_health || result.group_correction) && (
        <div className="grid gap-3 md:grid-cols-2">
          {result.reference_health && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Reference monitor</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p>Valid data for {pct(result.reference_health.health?.pct ?? null, 1)} of hours{result.reference_health.health?.status_fault_rate ? `, fault status in ${pct((result.reference_health.health.status_fault_rate || 0) * 100, 1)}` : ""}.</p>
                <p className="text-muted-foreground">
                  Time offset {result.reference_health.configured_offset_hours ?? 0} h
                  {result.reference_health.best_lag_hours !== null && result.reference_health.best_lag_hours !== 0 && ` · the readings line up best ${result.reference_health.best_lag_hours > 0 ? "+" : ""}${result.reference_health.best_lag_hours} h from it`}
                </p>
                {result.reference_health.reliable === false && <ToneBadge tone="warn">Too patchy to judge against: results are provisional</ToneBadge>}
              </CardContent>
            </Card>
          )}
          {result.group_correction && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Suggested group correction</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-mono">corrected = (raw − {fmt(result.group_correction.a)}) ÷ {fmt(result.group_correction.b, 3)}</p>
                <p className="text-muted-foreground">The median fit of {result.group_correction.devices} devices against the reference (hourly). Use it as a starting point; it isn’t applied automatically.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {groupFindings.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-semibold">Also found for the group</h2>
          <div className="grid gap-3 2xl:grid-cols-2">
            {groupFindings.map((f) => <LikelyCauseCard key={f.cause_code} diagnosis={f} date={day} compact />)}
          </div>
        </div>
      )}

      {notes.length > 0 && (
        <Card><CardContent className="space-y-1 p-4">{notes.map((n) => <p key={n} className="text-sm text-muted-foreground">{n}</p>)}</CardContent></Card>
      )}
    </div>
  )
}

// ── Verdict ──────────────────────────────────────────────────────────────────

function verdictTitle(session: SessionDetail, verdict: Verdict): string {
  const devices = judged(session)
  const total = devices.length
  const failed = devices.filter((d) => d.result?.verdict === "fail").length
  if (verdict === "fail") {
    if (!failed || failed / total < 0.25) return "Failed: the devices read too differently"
    return failed === total && total > 1 ? `Failed: all ${total} devices failed` : `Failed: ${failed} of ${total} devices failed`
  }
  if (verdict === "warn") return "Passed with warnings"
  if (verdict === "pass") return "Passed: every device met its targets"
  return "Not enough data to judge yet"
}

/** "R² 0.002 to 0.35; R² at least 0.70" for the devices a cause covers. */
function causeRange(session: SessionDetail, cause: WhyCause): string | null {
  const def = CHECKS.find((c) => cause.devices[0]?.codes.includes(c.code))
  if (!def) return null
  const ids = new Set(cause.devices.map((d) => d.device_id))
  const values = session.devices.filter((d) => ids.has(d.device_id)).map((d) => def.value(d)).filter((v): v is number => v !== null)
  if (!values.length) return null
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const t = session.targets
  const span = lo === hi ? def.text(lo, t) : `${def.text(lo, t)} to ${def.text(hi, t).replace(/^(R²|r) /, "")}`
  return `${span}; ${def.target(session.targets)}`
}

function VerdictHero({ session }: { session: SessionDetail }) {
  const result = session.result!
  const verdict = (result.verdict || "insufficient_data") as Verdict
  const why = sessionWhy(session)
  const devices = judged(session)
  const total = devices.length
  const names = shortNames(devices.map((d) => d.device_name || d.device_id))
  const counts = session.verdict_counts
  const top = why?.causes[0]
  const clusters = siteClusters(devices)
  const apart = showsPlacement(session, clusters)
  const precision = result.session_reasons?.find((r) => r.code === "precision")

  let body: string = why?.headline || verdictMeta(verdict).description
  if (verdict === "fail") {
    body = "A session fails when a quarter or more of its devices fail."
    if (top && top.count >= 2) {
      const range = causeRange(session, top)
      body += ` Here ${top.count === total ? "every device misses" : `${top.count} of ${total} devices miss`} the same check: ${top.title.toLowerCase()}${range ? ` (${range})` : ""}.`
    }
    if (precision?.status === "fail") body += ` The devices also read too differently from each other (${splitShort(precision.short).value || "precision"}).`
  }
  const Icon = verdict === "fail" ? AqXCircle : verdict === "pass" ? AqCheckCircle : AqAlertTriangle
  const chip = { fail: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400", warn: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-400", pass: "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400", insufficient_data: "bg-muted text-muted-foreground" }[verdict]
  const panelCause = verdict === "fail" ? top : verdict === "warn" ? (top || why?.warnings[0]) : undefined

  return (
    <section aria-labelledby="verdict-title" className="flex flex-wrap overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex min-w-0 flex-[3_1_460px] flex-col gap-5 p-6">
        <div className="flex items-center gap-3.5">
          <span aria-hidden className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full", chip)}><Icon className="h-6 w-6" /></span>
          <div>
            <SectionLabel>Verdict</SectionLabel>
            <h2 id="verdict-title" className={cn("text-xl font-bold tracking-tight", VERDICT_TEXT[verdict])}>{verdictTitle(session, verdict)}</h2>
          </div>
        </div>
        <p className="max-w-[62ch] text-[15px] leading-6 text-foreground/80">{body}</p>

        {total > 0 && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="font-semibold text-muted-foreground">Devices</span>
              <span className="text-muted-foreground">{counts.fail} fail · {counts.warn} warning · {counts.pass} pass{counts.insufficient_data ? ` · ${counts.insufficient_data} not enough data` : ""}</span>
            </div>
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(total, 12)}, minmax(0, 1fr))` }}>
              {devices.slice(0, 12).map((d, i) => (
                <div key={d.device_id} className="flex min-w-0 flex-col gap-1.5" title={`${d.device_name || d.device_id}: ${verdictMeta(d.result!.verdict).label}`}>
                  <span className={cn("h-2 rounded-full", VERDICT_FILL[d.result!.verdict])} />
                  <span className="truncate text-xs text-muted-foreground">{names[i]}</span>
                </div>
              ))}
            </div>
            {total > 12 && <p className="text-xs text-muted-foreground">and {total - 12} more on the Devices tab</p>}
          </div>
        )}

        {(result.session_reasons?.length ?? 0) > 0 && (
          <div className="border-t">
            <SectionLabel className="mb-1 mt-3.5">Group checks</SectionLabel>
            <ul className="divide-y divide-border/60">
              {[...result.session_reasons].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
                .map((r) => <GroupCheck key={r.code} reason={r} session={session} />)}
            </ul>
          </div>
        )}
      </div>

      {apart ? (
        <PlacementPanel session={session} clusters={clusters} />
      ) : panelCause ? (
        <CausePanel cause={panelCause} total={total} />
      ) : null}
    </section>
  )
}

const STATUS_LABEL: Record<ReasonStatus, string> = { fail: "Fail", warn: "Check", pass: "Pass", na: "Not checked", info: "Info" }
const STATUS_ORDER: Record<ReasonStatus, number> = { fail: 0, warn: 1, na: 2, pass: 3, info: 4 }
const GROUP_CHECK_LABELS: Record<string, string> = {
  failed_devices: "Devices that failed",
  devices_apart: "Where they’re registered",
  precision: "Precision between devices",
}

function GroupCheck({ reason, session }: { reason: Reason; session: SessionDetail }) {
  const placement = session.result?.placement
  let { value, target } = splitShort(reason.short)
  if (reason.code === "failed_devices") target = "fails at a quarter"
  if (reason.code === "precision" && typeof reason.value === "number" && typeof reason.limit === "number") {
    const cv = reason.metric === "cv_pct"
    value = cv ? `CV ${beside(reason.value, reason.limit)}%` : `SD ${beside(reason.value, reason.limit)} µg/m³`
    target = cv ? `at most ${reason.limit}%` : `at most ${reason.limit} µg/m³`
  }
  if (reason.code === "devices_apart" && placement) {
    value = `${placement.sites.length} sites`
    target = `up to ${kmLabel(placement.max_km)} apart`
  }
  const label = GROUP_CHECK_LABELS[reason.code] || reason.label || REASON_GROUP_LABELS[reason.group] || reason.code
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      <span className={cn("inline-flex w-[88px] shrink-0 items-center gap-1 text-xs font-semibold", STATUS_TEXT[reason.status])}>
        <StatusIcon status={reason.status} className="h-3.5 w-3.5" />{STATUS_LABEL[reason.status]}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      {value ? <span className="font-semibold tabular-nums">{value}</span> : <span className="truncate text-muted-foreground">{reason.message}</span>}
      {target && <span className="hidden w-36 shrink-0 text-right text-xs text-muted-foreground sm:inline">{target}</span>}
    </li>
  )
}

function PlacementPanel({ session, clusters }: { session: SessionDetail; clusters: SiteCluster[] }) {
  const placement = session.result?.placement
  const devices = judged(session)
  const sites = placement?.sites.length ?? clusters.reduce((n, c) => n + c.sites.length, 0)
  const labels = clusters.map((c) => c.label)
  const where = labels.length <= 3 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}` : `${labels.length} places`
  const pair = clusters.length === 2 ? clusterGap(clusters[0], clusters[1], devices) : null
  const shown = clusters.slice(0, 4)
  const canManage = session.permissions.can_manage
  const fullNames = devices.map((d) => d.device_name || d.device_id)
  const short = new Map(shortNames(fullNames).map((n, i) => [fullNames[i], n]))
  return (
    <div className="flex min-w-0 flex-[2_1_380px] flex-col gap-4 bg-amber-50 p-6 dark:bg-amber-950/20">
      <div>
        <SectionLabel className="text-amber-800 dark:text-amber-400">Most likely cause</SectionLabel>
        <h3 className="mt-1 text-lg font-semibold">The devices weren’t side by side</h3>
        <p className="mt-1.5 text-sm text-amber-900 dark:text-amber-200">
          They’re registered at {sites} sites in {where}. Devices this far apart breathe different air, so they can’t track each other.
        </p>
      </div>
      <div className="flex flex-wrap items-stretch gap-2">
        {shown.map((c, i) => (
          <React.Fragment key={c.label + i}>
            {i === 1 && pair && (
              <div className="flex shrink-0 flex-col items-center justify-center gap-1 px-0.5">
                <span className="whitespace-nowrap text-xs font-bold text-amber-800 dark:text-amber-400">
                  {Math.round(pair[0]) === Math.round(pair[1]) ? kmLabel(pair[1]) : `${Math.round(pair[0])}–${kmLabel(pair[1])}`}
                </span>
                <span aria-hidden className="w-16 border-t-2 border-dashed border-amber-600" />
              </div>
            )}
            <div className="flex min-w-0 flex-[1_1_150px] flex-col gap-2 rounded-lg border border-amber-200 bg-card p-3 dark:border-amber-900">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 font-semibold leading-tight">{c.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{c.sites.length} site{c.sites.length === 1 ? "" : "s"}</span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {c.sites.map((s) => (
                  <li key={s.name} className="flex justify-between gap-2">
                    <span className="truncate text-foreground/80">{s.name}</span>
                    <span className="shrink-0 font-semibold">{s.devices.map((n) => short.get(n) || n).join(", ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          </React.Fragment>
        ))}
        {clusters.length > shown.length && <p className="self-center text-xs text-muted-foreground">and {clusters.length - shown.length} more places</p>}
      </div>
      <div className="space-y-1.5 text-sm text-amber-900 dark:text-amber-200">
        <p><strong className="font-semibold text-foreground">Together in a lab?</strong> Their registered sites are out of date. Update them, then refresh.</p>
        <p><strong className="font-semibold text-foreground">Really apart?</strong> Set the session up again as “in different places”, so each device is judged on its own.</p>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        {canManage && <Button asChild><Link href={ROUTES.COLLOCATIONS_NEW}>Set up again</Link></Button>}
        <Button asChild variant="outline"><Link href={ROUTES.SITES}>Update sites</Link></Button>
      </div>
    </div>
  )
}

function CausePanel({ cause, total }: { cause: WhyCause; total: number }) {
  return (
    <div className="flex min-w-0 flex-[2_1_380px] flex-col gap-3 bg-amber-50 p-6 dark:bg-amber-950/20">
      <div>
        <SectionLabel className="text-amber-800 dark:text-amber-400">Most likely cause</SectionLabel>
        <h3 className="mt-1 text-lg font-semibold">{cause.title}</h3>
        <p className="mt-1.5 text-sm text-amber-900 dark:text-amber-200">{cause.meaning}</p>
      </div>
      <p className="text-xs text-muted-foreground">{cause.count} of {total} device{total === 1 ? "" : "s"}</p>
      <ul className="flex flex-wrap gap-1.5">
        {cause.devices.map((d) => (
          <li key={d.device_id} className="rounded-full border border-amber-200 bg-card px-2 py-0.5 text-xs dark:border-amber-900">
            <span className="font-medium">{d.device_name}</span><span className="text-muted-foreground"> · {splitShort(d.short).value}</span>
          </li>
        ))}
      </ul>
      <p className="mt-auto text-sm"><span className="font-semibold">What to check: </span><span className="text-amber-900 dark:text-amber-200">{cause.action}</span></p>
    </div>
  )
}

// ── Every check, device by device ────────────────────────────────────────────

function ChecksGrid({ session }: { session: SessionDetail }) {
  const checks = sessionChecks(session)
  const devices = judged(session)
  if (!checks.length || !devices.length) return null
  const rows = devices.map((d) => ({ device: d, cells: checks.map((c) => checkCell(c, d, session.targets)) }))
  const fails = checks.map((_, j) => rows.filter((r) => r.cells[j].status === "fail").length)
  const worst = Math.max(...fails)
  return (
    <section aria-labelledby="checks-title" className="rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3 px-6 pb-4 pt-5">
        <div>
          <h2 id="checks-title" className="text-base font-semibold">Every check, device by device</h2>
          <p className="text-sm text-muted-foreground">The bar is the device’s value; the tick marks its target.</p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-red-500" />Misses the target</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-orange-500" />Within {Math.round(session.targets.warn_margin * 100)}% of it</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-green-500" />Meets it</span>
        </div>
      </div>
      <Table className="min-w-[860px] border-t tabular-nums">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-auto w-[22%] px-6 py-3 align-bottom text-xs font-semibold">Device</TableHead>
            {checks.map((c, j) => {
              const highlight = worst >= 2 && fails[j] === worst
              return (
                <TableHead key={c.code} className={cn("h-auto px-4 py-3 align-bottom font-normal", highlight && "bg-red-50 dark:bg-red-950/30")}>
                  <div className={cn("text-xs font-semibold", highlight ? "text-red-900 dark:text-red-300" : "text-muted-foreground")}>{c.column}</div>
                  <div className={cn("mt-0.5 flex flex-wrap items-center gap-1.5 text-xs", highlight ? "text-red-900 dark:text-red-300" : "text-muted-foreground")}>
                    {c.target(session.targets)}
                    {fails[j] > 0 && (
                      <span className={cn("rounded-full px-1.5 font-semibold", highlight ? "bg-red-700 text-white" : "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400")}>{fails[j]} fail</span>
                    )}
                  </div>
                </TableHead>
              )
            })}
            <TableHead className="h-auto px-4 py-3 pr-6 align-bottom text-xs font-semibold">Verdict</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ device, cells }) => (
            <TableRow key={device.device_id} className="hover:bg-transparent">
              <TableCell className="px-6 py-3.5">
                <div className="font-semibold">{device.device_name || device.device_id}</div>
                {siteLabel(device) && <div className="text-xs text-muted-foreground">{siteLabel(device)}</div>}
              </TableCell>
              {cells.map((cell) => (
                <TableCell key={cell.def.code} className={cn("px-4 py-3.5", cell.status && STATUS_CELL[cell.status])}>
                  <span className={cn("font-semibold", cell.status === "fail" || cell.status === "warn" ? STATUS_TEXT[cell.status] : cell.value === null && "text-muted-foreground")}>
                    {cell.value === null ? "—" : cell.text}
                  </span>
                  {/* The gauge's colour carries the status, so say it for screen readers too. */}
                  {cell.status && <span className="sr-only">{`, ${STATUS_WORD[cell.status].toLowerCase()}`}</span>}
                  <CheckGauge spec={cell.gauge} status={cell.status} className="mt-2 max-w-[140px]" />
                </TableCell>
              ))}
              <TableCell className="px-4 py-3.5 pr-6"><VerdictPill verdict={device.result!.verdict} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  )
}

export function VerdictPill({ verdict }: { verdict: Verdict }) {
  const meta = verdictMeta(verdict)
  const tone = { fail: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400", warn: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-400", pass: "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400", insufficient_data: "bg-muted text-muted-foreground" }[verdict]
  return <span className={cn("inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 text-xs font-semibold", tone)}>{meta.label}</span>
}

// ── What to do next ──────────────────────────────────────────────────────────

const STEP_LINK: Record<string, { tab: SessionTab; label: string }> = {
  too_little_data: { tab: "diagnosis", label: "See diagnosis" },
  sensors_disagree: { tab: "devices", label: "Open their checks" },
  offset_from_peers: { tab: "devices", label: "Open their checks" },
  not_following_peers: { tab: "agreement", label: "See agreement" },
  not_following_reference: { tab: "agreement", label: "See agreement" },
  reference_slope: { tab: "agreement", label: "See agreement" },
  reference_intercept: { tab: "agreement", label: "See agreement" },
  far_from_reference: { tab: "agreement", label: "See agreement" },
}

function NextSteps({ session, onOpenTab }: { session: SessionDetail; onOpenTab: (tab: SessionTab) => void }) {
  const why = sessionWhy(session)
  const verdict = session.result?.verdict
  if (!why) return null
  const causes = why.causes.length ? why.causes : verdict === "warn" ? why.warnings : verdict === "insufficient_data" ? why.not_checked : []
  if (!causes.length) return null
  const apart = isApart(session)
  const total = judged(session).length
  const maxKm = session.result?.placement?.max_km
  return (
    <section aria-labelledby="next-title" className="rounded-xl border bg-card px-6 pb-2 pt-5 shadow-sm">
      <h2 id="next-title" className="text-base font-semibold">What to do next</h2>
      <p className="mb-2 text-sm text-muted-foreground">{causes.length > 1 ? "In order: the first one likely explains most of the rest." : "One thing to fix."}</p>
      <ol>
        {causes.map((c, i) => {
          const link = STEP_LINK[c.key] || { tab: "devices" as SessionTab, label: "Open their checks" }
          const text = c.key === "not_following_peers" && apart && maxKm
            ? `That’s expected if they were at their registered sites, up to ${kmLabel(maxKm)} apart.`
            : c.action
          return (
            <li key={c.key} className="flex gap-4 border-t py-4">
              <span aria-hidden className={cn("inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold", i === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>{i + 1}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-semibold">{nextStepTitle(c, apart)}</h3>
                  <span className="text-xs text-muted-foreground">{c.count} of {total} device{total === 1 ? "" : "s"}</span>
                </div>
                <p className="max-w-[72ch] text-sm text-muted-foreground">{text}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {c.devices.map((d) => (
                    <li key={d.device_id} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                      {d.device_name}<span className="text-muted-foreground"> · {splitShort(d.short).value}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button variant="link" className="h-auto shrink-0 self-start p-0" onClick={() => onOpenTab(link.tab)}>{link.label}</Button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

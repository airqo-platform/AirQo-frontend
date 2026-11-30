"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AqArrowLeft, AqRefreshCw01 } from "@airqo/icons-react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { LikelyCauseCard } from "@/components/diagnostics/DeviceDiagnosisParts"
import { ReasonDot, StatusBadge, ToneBadge, VerdictBadge, VerdictCounts } from "@/components/collocation/CollocationBadges"
import { AgreementTab, DiagnosisTab, ReportTab } from "@/components/collocation/SessionAnalysisTabs"
import { toast } from "@/hooks/use-toast"
import { useCollocationActions, useCollocationCandidates, useCollocationSession } from "@/hooks/use-collocation"
import { distanceLabel, fmt, pct, reasonTitle, reasonsByGroup, sessionPeriod, sessionWhy, verdictMeta, verdictReasons } from "@/lib/collocation"
import { ROUTES } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import { CollocationApiError } from "@/services/collocation.service"
import type { Reason, SessionDetail, SessionDevice, Verdict, WhyCause } from "@/types/collocation.types"

export function SessionDetailView({ group, id }: { group: string; id: string }) {
  const { data: session, isLoading, error } = useCollocationSession(group, id)
  const [tab, setTab] = useState("overview")

  if (isLoading) {
    return <div className="p-6 max-w-7xl mx-auto space-y-4"><Skeleton className="h-10 w-80" /><Skeleton className="h-28 w-full" /><Skeleton className="h-96 w-full" /></div>
  }
  if (error || !session) {
    return (
      <div className="p-6 max-w-3xl mx-auto text-center space-y-3">
        <p className="font-medium">{error instanceof CollocationApiError && error.status === 404 ? "This session doesn't exist or belongs to another organisation." : (error as Error)?.message || "Couldn't load the session."}</p>
        <Button asChild variant="outline"><Link href={ROUTES.COLLOCATIONS}>Back to collocation</Link></Button>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-7xl mx-auto pb-16">
      <SessionHeader group={group} session={session} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="devices">Devices ({session.devices.length})</TabsTrigger>
          <TabsTrigger value="agreement">Agreement</TabsTrigger>
          <TabsTrigger value="diagnosis">Diagnosis</TabsTrigger>
          <TabsTrigger value="report">Report</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4"><OverviewTab session={session} onOpenDevices={() => setTab("devices")} /></TabsContent>
        <TabsContent value="devices" className="mt-4"><DevicesTab group={group} session={session} /></TabsContent>
        <TabsContent value="agreement" className="mt-4">{tab === "agreement" && <AgreementTab group={group} session={session} />}</TabsContent>
        <TabsContent value="diagnosis" className="mt-4">{tab === "diagnosis" && <DiagnosisTab group={group} session={session} />}</TabsContent>
        <TabsContent value="report" className="mt-4">{tab === "report" && <ReportTab group={group} session={session} />}</TabsContent>
      </Tabs>
    </div>
  )
}

// ── Header and actions ───────────────────────────────────────────────────────

function SessionHeader({ group, session }: { group: string; session: SessionDetail }) {
  const router = useRouter()
  const actions = useCollocationActions(group)
  const [confirm, setConfirm] = useState<null | "complete" | "cancel" | "delete">(null)
  const [editing, setEditing] = useState(false)
  const canManage = session.permissions.can_manage
  const primary = session.references.find((r) => r.is_primary) || session.references[0]
  const refreshing = session.refresh.state === "running"
  const why = sessionWhy(session)

  const run = async (label: string, fn: () => Promise<unknown>, after?: () => void) => {
    try {
      await fn()
      toast({ title: label })
      after?.()
    } catch (error) {
      const e = error as CollocationApiError
      if (e.status === 429 && e.retryAfter) {
        toast({ title: "Refreshed recently", description: `Try again in ${Math.ceil(e.retryAfter / 60)} min.` })
        return
      }
      toast({ title: "That didn't work", description: e.message, variant: "destructive" })
    }
  }

  return (
    <div className="space-y-3">
      <Link href={ROUTES.COLLOCATIONS} className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <AqArrowLeft className="mr-1 h-4 w-4" /> Collocation
      </Link>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{session.name}</h1>
            <StatusBadge status={session.status} />
            <VerdictBadge verdict={session.session_verdict} provisional={session.provisional && session.status === "running"} />
          </div>
          <p className="text-sm text-muted-foreground">
            {sessionPeriod(session.start_at, session.end_at, session.ended_at)}
            {" · "}{session.same_location ? (session.location?.label || session.location?.name || "Devices together") : "Devices in different places"}
            {primary ? ` · Reference: ${primary.device_name} (${primary.access === "own" ? "yours" : "public"}, ${distanceLabel(primary.distance_m)})` : " · No reference monitor"}
          </p>
          {why && <p className={cn("text-sm font-medium max-w-3xl", VERDICT_TEXT[session.result?.verdict || "insufficient_data"])}>{why.headline}</p>}
          {session.notes && <p className="text-sm text-foreground/80 max-w-3xl">{session.notes}</p>}
          <p className="text-xs text-muted-foreground">
            {session.result?.computed_at ? `Results worked out ${new Date(session.result.computed_at).toLocaleString()}` : "No results yet"}
            {refreshing && " · updating…"}
            {session.refresh.state === "failed" && <span className="text-destructive"> · the last update failed: {session.refresh.error}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(session.status === "running" || session.status === "completed") && (
            <Button variant="outline" size="sm" disabled={actions.refresh.isPending || refreshing} onClick={() => run("Refreshing results", () => actions.refresh.mutateAsync(session.id))}>
              <AqRefreshCw01 className={cn("mr-1.5 h-4 w-4", (actions.refresh.isPending || refreshing) && "animate-spin")} /> Refresh
            </Button>
          )}
          {canManage && (
            <>
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit</Button>
              {session.status === "draft" && (
                <Button size="sm" disabled={actions.start.isPending} onClick={() => run("Collocation started", () => actions.start.mutateAsync({ id: session.id }))}>Start</Button>
              )}
              {session.status === "running" && <Button size="sm" onClick={() => setConfirm("complete")}>Complete</Button>}
              {(session.status === "draft" || session.status === "running") && (
                <Button variant="outline" size="sm" onClick={() => setConfirm("cancel")}>Cancel session</Button>
              )}
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirm("delete")}>Delete</Button>
            </>
          )}
        </div>
      </div>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "complete" ? "Complete this collocation?" : confirm === "cancel" ? "Cancel this collocation?" : "Delete this collocation?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "complete" && "The final results are worked out with the targets in force now, which are then fixed. The devices are freed for other sessions."}
              {confirm === "cancel" && "The session stops without a final verdict and the devices are freed. Its results so far stay visible."}
              {confirm === "delete" && "The session disappears from the list and its devices are freed. Its data is removed after 30 days."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className={confirm === "delete" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
              onClick={() => {
                const action = confirm
                setConfirm(null)
                if (action === "complete") run("Collocation completed", () => actions.complete.mutateAsync(session.id))
                if (action === "cancel") run("Collocation cancelled", () => actions.cancel.mutateAsync(session.id))
                if (action === "delete") run("Collocation deleted", () => actions.remove.mutateAsync(session.id), () => router.push(ROUTES.COLLOCATIONS))
              }}
            >
              {confirm === "complete" ? "Complete" : confirm === "cancel" ? "Cancel session" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {editing && <EditDialog group={group} session={session} onClose={() => setEditing(false)} />}
    </div>
  )
}

function EditDialog({ group, session, onClose }: { group: string; session: SessionDetail; onClose: () => void }) {
  const { update } = useCollocationActions(group)
  const finished = session.status === "completed" || session.status === "cancelled"
  const [name, setName] = useState(session.name)
  const [notes, setNotes] = useState(session.notes || "")
  const [endAt, setEndAt] = useState(session.end_at ? session.end_at.slice(0, 16) : "")
  const save = async () => {
    try {
      await update.mutateAsync({
        id: session.id,
        input: finished
          ? { name, notes }
          : { name, notes, ...(endAt ? { end_at: new Date(endAt).toISOString() } : session.end_at ? { clear_end_at: true } : {}) },
      })
      toast({ title: "Saved" })
      onClose()
    } catch (error) {
      toast({ title: "Couldn't save", description: (error as Error).message, variant: "destructive" })
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit session</DialogTitle>
          <DialogDescription>{finished ? "A finished session can only be renamed or have its notes changed." : "Changes are applied at the next update of the results."}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="edit-name">Name</Label><Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="edit-notes">Notes</Label><Textarea id="edit-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          {!finished && (
            <div className="space-y-1.5">
              <Label htmlFor="edit-end">End (empty: open)</Label>
              <Input id="edit-end" type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim() || update.isPending} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Overview ─────────────────────────────────────────────────────────────────

const VERDICT_TEXT: Record<Verdict, string> = {
  pass: "text-emerald-700 dark:text-emerald-400",
  warn: "text-amber-700 dark:text-amber-400",
  fail: "text-red-700 dark:text-red-400",
  insufficient_data: "text-muted-foreground",
}

const VERDICT_BORDER: Record<Verdict, string> = {
  pass: "border-emerald-200 dark:border-emerald-900",
  warn: "border-amber-300 dark:border-amber-900",
  fail: "border-red-300 dark:border-red-900",
  insufficient_data: "border-border",
}

/** A check in a sentence: its title, its number against the target, then what it means. */
function ReasonLine({ reason, brief = false }: { reason: Reason; brief?: boolean }) {
  const problem = reason.status === "fail" || reason.status === "warn" || reason.status === "na"
  if (!reason.title && !reason.short) {
    return <li className="flex gap-2 text-sm"><ReasonDot status={reason.status} /><span>{reason.message}</span></li>
  }
  return (
    <li className="flex gap-2 text-sm">
      <ReasonDot status={reason.status} />
      <span>
        <span className={cn(problem && "font-medium")}>{reasonTitle(reason)}</span>
        {reason.short && <span className="text-muted-foreground tabular-nums"> · {reason.short}</span>}
        {(problem || !brief) && <span className="block text-muted-foreground">{reason.message}</span>}
      </span>
    </li>
  )
}

// Causes whose devices can differ in direction ("reads higher" or "reads lower"), so each device's own title adds something.
const DIRECTIONAL_CAUSES = new Set(["offset_from_peers", "reference_slope", "reference_intercept"])

function CauseBlock({ cause, total, tone }: { cause: WhyCause; total: number; tone: "bad" | "warn" | "muted" }) {
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={cn("font-medium", tone === "bad" && "text-red-700 dark:text-red-400", tone === "warn" && "text-amber-700 dark:text-amber-400")}>{cause.title}</p>
        <p className="text-xs text-muted-foreground tabular-nums">{cause.count} of {total} device{total === 1 ? "" : "s"}</p>
      </div>
      <p className="text-sm text-muted-foreground">{cause.meaning}</p>
      <ul className="divide-y rounded-md border bg-muted/20">
        {cause.devices.map((d) => (
          <li key={d.device_id} className="px-3 py-1.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium">{d.device_name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{d.short}</span>
            </div>
            {d.title && DIRECTIONAL_CAUSES.has(cause.key) && <p className="text-xs text-muted-foreground">{d.title}</p>}
          </li>
        ))}
      </ul>
      <p className="text-sm"><span className="text-muted-foreground">What to check: </span>{cause.action}</p>
    </div>
  )
}

function WhyCard({ session, onOpenDevices }: { session: SessionDetail; onOpenDevices: () => void }) {
  const why = sessionWhy(session)
  const verdict = session.result?.verdict
  if (!why || !verdict || verdict === "pass") return null
  const total = session.devices.filter((d) => d.result).length
  const heading = verdict === "fail" ? "Why it failed" : verdict === "warn" ? "Why there are warnings" : "What's missing"
  const all: { label: string; causes: WhyCause[]; tone: "bad" | "warn" | "muted" }[] = [
    { label: verdict === "fail" ? "What failed" : "Devices that failed", causes: why.causes, tone: "bad" },
    { label: "Close to a limit", causes: verdict === "warn" ? why.warnings : [], tone: "warn" },
    { label: "Couldn't be checked", causes: why.not_checked, tone: "muted" },
  ]
  const sections = all.filter((section) => section.causes.length > 0)
  return (
    <Card className={cn("border-2", VERDICT_BORDER[verdict])}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{heading}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {why.session_reasons.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">The group</p>
            <ul className="mt-1 space-y-1.5">{why.session_reasons.map((r) => <ReasonLine key={r.code} reason={r} />)}</ul>
          </div>
        )}
        {sections.map((section) => (
          <div key={section.label} className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{section.label}</p>
            <div className="grid gap-3 xl:grid-cols-2">
              {section.causes.map((c) => <CauseBlock key={c.key} cause={c} total={total} tone={section.tone} />)}
            </div>
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={onOpenDevices}>See every check, device by device</Button>
      </CardContent>
    </Card>
  )
}

function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "good" | "warn" | "bad" }) {
  return (
    <Card>
      <CardContent className="p-4 space-y-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className={cn("text-2xl font-bold tabular-nums", tone === "good" && "text-emerald-700 dark:text-emerald-400", tone === "warn" && "text-amber-700 dark:text-amber-400", tone === "bad" && "text-red-700 dark:text-red-400")}>{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

const median = (values: (number | null | undefined)[]) => {
  const v = values.filter((x): x is number => typeof x === "number").sort((a, b) => a - b)
  if (!v.length) return null
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

function OverviewTab({ session, onOpenDevices }: { session: SessionDetail; onOpenDevices: () => void }) {
  const result = session.result
  const devices = session.devices.filter((d) => d.result)
  const completeness = median(devices.map((d) => d.result?.completeness?.pct))
  const worstCompleteness = Math.min(...devices.map((d) => d.result?.completeness?.pct ?? 100))
  const refR2 = median(devices.map((d) => d.result?.reference?.r2))
  const slopes = devices.map((d) => d.result?.reference?.slope).filter((s): s is number => typeof s === "number")
  const findings = [
    ...(result?.findings || []),
    ...devices.flatMap((d) => d.result?.findings || []),
  ].sort((a, b) => b.confidence_percentage - a.confidence_percentage).slice(0, 4)
  const day = (result?.computed_at || new Date().toISOString()).slice(0, 10)

  if (!result) {
    return (
      <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">
        {session.status === "draft" ? "Start the session to collect results." : "Results appear after the next data sync (nightly), or choose Refresh."}
      </CardContent></Card>
    )
  }
  return (
    <div className="space-y-5">
      <WhyCard session={session} onOpenDevices={onOpenDevices} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Devices" value={<VerdictCounts counts={session.verdict_counts} />} hint={<button className="underline" onClick={onOpenDevices}>See each device</button>} />
        <Stat label="Data completeness" value={pct(completeness)} hint={devices.length ? `Median; lowest ${pct(worstCompleteness)}` : undefined}
          tone={completeness === null ? undefined : completeness >= session.targets.completeness_min_pct ? "good" : "bad"} />
        {result.precision ? (
          <Stat label="Precision between devices" value={`${fmt(result.precision.sd)} µg/m³`}
            hint={`CV ${pct(result.precision.cv_pct, 1)} · target SD ≤ ${session.targets.precision.sd_max} or CV ≤ ${session.targets.precision.cv_max_pct}%`}
            tone={result.precision_status === "pass" ? "good" : result.precision_status === "warn" ? "warn" : result.precision_status === "fail" ? "bad" : undefined} />
        ) : (
          <Stat label="Precision between devices" value="—" hint={session.same_location ? "Needs 3 or more devices reporting together" : "Devices aren't together"} />
        )}
        {session.references.length ? (
          <Stat label="Against the reference" value={refR2 === null ? "—" : `R² ${fmt(refR2)}`}
            hint={slopes.length ? `Slopes ${fmt(Math.min(...slopes))}–${fmt(Math.max(...slopes))} · ${session.same_location ? "decides the verdict" : "information only"}` : "Not enough days with the reference yet"}
            tone={refR2 === null ? undefined : refR2 >= session.targets.reference.r2_min ? "good" : "bad"} />
        ) : (
          <Stat label="Against the reference" value="—" hint="No reference monitor: devices are only compared with each other" />
        )}
      </div>

      {(result.reference_health || result.group_correction) && (
        <div className="grid gap-3 md:grid-cols-2">
          {result.reference_health && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Reference monitor</CardTitle></CardHeader>
              <CardContent className="text-sm space-y-1">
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
              <CardContent className="text-sm space-y-1">
                <p className="font-mono">corrected = (raw − {fmt(result.group_correction.a)}) ÷ {fmt(result.group_correction.b, 3)}</p>
                <p className="text-muted-foreground">The median fit of {result.group_correction.devices} devices against the reference (hourly). Use it as a starting point; it isn’t applied automatically.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {findings.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-semibold">Likely causes</h2>
          <div className="grid gap-3 2xl:grid-cols-2">
            {findings.map((f) => <LikelyCauseCard key={f.cause_code} diagnosis={f} date={day} compact />)}
          </div>
        </div>
      )}

      {result.data_notes.length > 0 && (
        <Card><CardContent className="p-4 space-y-1">{result.data_notes.map((n) => <p key={n} className="text-sm text-muted-foreground">{n}</p>)}</CardContent></Card>
      )}
    </div>
  )
}

// ── Devices ──────────────────────────────────────────────────────────────────

function DevicesTab({ group, session }: { group: string; session: SessionDetail }) {
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<SessionDevice | null>(null)
  const { update } = useCollocationActions(group)
  const canEdit = session.permissions.can_manage && (session.status === "draft" || session.status === "running")
  const hasRef = session.references.length > 0

  const remove = async (device: SessionDevice) => {
    try {
      await update.mutateAsync({ id: session.id, input: { remove_device_ids: [device.device_id] } })
      toast({ title: `${device.device_name} left the session` })
    } catch (error) {
      toast({ title: "Couldn't remove it", description: (error as Error).message, variant: "destructive" })
    }
    setRemoving(null)
  }

  return (
    <div className="space-y-3">
      {canEdit && <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setAdding(true)}>Add devices</Button></div>}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Device</TableHead>
              <TableHead>Verdict</TableHead>
              <TableHead className="text-right">Complete</TableHead>
              <TableHead className="text-right hidden md:table-cell">S1 vs S2 r</TableHead>
              {session.same_location && <TableHead className="text-right hidden md:table-cell">R² vs others</TableHead>}
              {hasRef && <TableHead className="text-right">R² vs ref</TableHead>}
              {hasRef && <TableHead className="text-right hidden lg:table-cell">Slope</TableHead>}
              {hasRef && <TableHead className="text-right hidden lg:table-cell">RMSE</TableHead>}
              <TableHead className="hidden lg:table-cell">Health</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {session.devices.map((d) => {
              const r = d.result
              const expanded = open === d.device_id
              return (
                <React.Fragment key={d.device_id}>
                  <TableRow className="cursor-pointer" onClick={() => setOpen(expanded ? null : d.device_id)} aria-expanded={expanded}>
                    <TableCell>
                      <div className="font-medium">{d.device_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {d.sensor_layout === "dual" ? "two PM sensors" : "one PM sensor"}{!d.is_active && " · left the session"}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[16rem]">
                      <VerdictBadge verdict={r?.verdict} />
                      <RowReasons reasons={verdictReasons(r?.reasons, r?.verdict)} verdict={r?.verdict} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{pct(r?.completeness?.pct ?? null)}</TableCell>
                    <TableCell className="text-right tabular-nums hidden md:table-cell">{fmt(r?.intra?.correlation)}</TableCell>
                    {session.same_location && <TableCell className="text-right tabular-nums hidden md:table-cell">{fmt(r?.peer?.r2)}</TableCell>}
                    {hasRef && <TableCell className="text-right tabular-nums">{fmt(r?.reference?.r2)}</TableCell>}
                    {hasRef && <TableCell className="text-right tabular-nums hidden lg:table-cell">{fmt(r?.reference?.slope)}</TableCell>}
                    {hasRef && <TableCell className="text-right tabular-nums hidden lg:table-cell">{fmt(r?.reference?.rmse)}</TableCell>}
                    <TableCell className="hidden lg:table-cell text-xs text-muted-foreground">
                      {r?.diagnosis?.days_diagnosed ? `${r.diagnosis.days_diagnosed} days diagnosed${r.diagnosis.days_excluded ? `, ${r.diagnosis.days_excluded} set aside` : ""}` : "Not diagnosed"}
                    </TableCell>
                  </TableRow>
                  {expanded && (
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableCell colSpan={9} className="p-4">
                        <DeviceDetail device={d} sessionDate={(session.result?.computed_at || "").slice(0, 10)} onRemove={canEdit && d.is_active ? () => setRemoving(d) : undefined} />
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              )
            })}
          </TableBody>
        </Table>
      </Card>

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Take {removing?.device_name} out of the session?</AlertDialogTitle>
            <AlertDialogDescription>Its data so far stays in the results; from now on it’s free for other sessions.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => removing && remove(removing)}>Take it out</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {adding && <AddDevicesDialog group={group} session={session} onClose={() => setAdding(false)} />}
    </div>
  )
}

function RowReasons({ reasons, verdict }: { reasons: Reason[]; verdict: Verdict | null | undefined }) {
  if (!reasons.length || !verdict) return null
  const shown = reasons.slice(0, 3)
  return (
    <ul className={cn("mt-1 space-y-0.5 text-xs", VERDICT_TEXT[verdict])} aria-label={`Why: ${verdictMeta(verdict).label}`}>
      {shown.map((reason) => (
        <li key={reason.code}>
          {reasonTitle(reason)}
          {reason.short && <span className="text-muted-foreground tabular-nums"> · {reason.short}</span>}
        </li>
      ))}
      {reasons.length > shown.length && <li className="text-muted-foreground">and {reasons.length - shown.length} more</li>}
    </ul>
  )
}

function DeviceDetail({ device, sessionDate, onRemove }: { device: SessionDevice; sessionDate: string; onRemove?: () => void }) {
  const r = device.result
  if (!r) return <p className="text-sm text-muted-foreground">No results for this device yet.</p>
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {reasonsByGroup(r.reasons).map((g) => (
          <div key={g.group}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</p>
            <ul className="mt-1 space-y-1.5">
              {g.reasons.map((reason) => <ReasonLine key={reason.code} reason={reason} brief />)}
            </ul>
          </div>
        ))}
        {r.correction && (
          <p className="text-sm"><span className="text-muted-foreground">Suggested correction: </span><span className="font-mono">(raw − {fmt(r.correction.a)}) ÷ {fmt(r.correction.b, 3)}</span></p>
        )}
        {r.suspect_sensor && (
          <p className="text-sm text-muted-foreground">Sensor {r.suspect_sensor.sensor} is {fmt(r.suspect_sensor.mae_suspect)} µg/m³ from the {r.suspect_sensor.against} on average; the other sensor {fmt(r.suspect_sensor.mae_other)}.</p>
        )}
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline"><Link href={`${ROUTES.DEVICES}/${device.device_id}`}>Open device</Link></Button>
          {onRemove && <Button size="sm" variant="ghost" className="text-destructive" onClick={onRemove}>Take out of session</Button>}
        </div>
      </div>
      {r.findings.length > 0 && (
        <div className="space-y-3">
          {r.findings.map((f) => <LikelyCauseCard key={f.cause_code} diagnosis={f} date={sessionDate || new Date().toISOString().slice(0, 10)} compact />)}
        </div>
      )}
    </div>
  )
}

function AddDevicesDialog({ group, session, onClose }: { group: string; session: SessionDetail; onClose: () => void }) {
  const [search, setSearch] = useState("")
  const [chosen, setChosen] = useState<string[]>([])
  const { update } = useCollocationActions(group)
  const candidates = useCollocationCandidates(group, { search: search || undefined, session_id: session.id, limit: 100 })
  const present = useMemo(() => new Set(session.devices.filter((d) => d.is_active).map((d) => d.device_id)), [session.devices])
  const add = async () => {
    try {
      await update.mutateAsync({ id: session.id, input: { add_device_ids: chosen } })
      toast({ title: `${chosen.length} device(s) added` })
      onClose()
    } catch (error) {
      const e = error as CollocationApiError
      toast({ title: "Couldn't add them", description: e.busy.length ? `${e.busy.length} device(s) are busy in another session.` : e.message, variant: "destructive" })
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add devices</DialogTitle>
          <DialogDescription>Added devices join from now on.</DialogDescription>
        </DialogHeader>
        <Input type="search" placeholder="Search devices" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search devices" />
        <div className="max-h-80 overflow-y-auto divide-y rounded-lg border">
          {(candidates.data?.devices ?? []).filter((d) => !present.has(d.device_id)).map((d) => (
            <label key={d.device_id} className={cn("flex items-center gap-3 px-3 py-2", d.busy ? "opacity-60" : "cursor-pointer hover:bg-muted/50")}>
              <Checkbox disabled={Boolean(d.busy)} checked={chosen.includes(d.device_id)}
                onCheckedChange={() => setChosen((c) => (c.includes(d.device_id) ? c.filter((x) => x !== d.device_id) : [...c, d.device_id]))} />
              <span className="flex-1 text-sm">{d.device_name}</span>
              {d.busy && <ToneBadge tone="warn">Busy</ToneBadge>}
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!chosen.length || update.isPending} onClick={add}>Add {chosen.length || ""}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

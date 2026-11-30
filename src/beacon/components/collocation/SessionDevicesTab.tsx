"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { AqChevronDown, AqChevronUp, AqMarkerPin01, AqSearchMd } from "@airqo/icons-react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToneBadge } from "@/components/collocation/CollocationBadges"
import { CauseSummary, CheckChip, CheckGauge, SectionLabel, STATUS_TEXT, StatusIcon } from "@/components/collocation/SessionChecks"
import { VerdictPill } from "@/components/collocation/SessionOverviewTab"
import { toast } from "@/hooks/use-toast"
import { useCollocationActions, useCollocationCandidates } from "@/hooks/use-collocation"
import {
  CHECKS, CHECK_SECTIONS, checkCell, fmt, kmLabel, neighbours, reasonTitle, siteLabel, splitShort, verdictMeta,
  type CheckDef,
} from "@/lib/collocation"
import { ROUTES } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import { CollocationApiError } from "@/services/collocation.service"
import type { ReasonStatus, SessionDetail, SessionDevice, Verdict } from "@/types/collocation.types"

type Filter = "all" | Verdict

const CHECK_BY_CODE = new Map(CHECKS.map((c) => [c.code, c]))

/** A row's failing and nearly failing checks, as chips: "Too little data · 66%". */
function rowChips(device: SessionDevice): { key: string; status: ReasonStatus; text: string }[] {
  const r = device.result
  if (!r) return []
  const chips: { key: string; status: ReasonStatus; text: string }[] = []
  const wanted: ReasonStatus[] = r.verdict === "insufficient_data" ? ["fail", "warn", "na"] : ["fail", "warn"]
  for (const status of wanted) {
    for (const reason of r.reasons.filter((x) => x.status === status)) {
      const def = CHECK_BY_CODE.get(reason.code)
      const value = def ? def.value(device) : null
      const number = def && value !== null ? def.text(value) : splitShort(reason.short).value
      const title = status === "warn" && def ? `${def.label} near the limit` : reasonTitle(reason)
      chips.push({ key: reason.code, status, text: number && status !== "na" ? `${title} · ${number}` : title })
    }
  }
  return chips
}

export function DevicesTab({ group, session }: { group: string; session: SessionDetail }) {
  const [open, setOpen] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>("all")
  const [search, setSearch] = useState("")
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<SessionDevice | null>(null)
  const { update } = useCollocationActions(group)
  const canEdit = session.permissions.can_manage && (session.status === "draft" || session.status === "running")
  const hasRef = session.references.length > 0
  const anyDual = session.devices.some((d) => d.sensor_layout === "dual")

  const count = (v: Verdict) => session.devices.filter((d) => d.result?.verdict === v).length
  const filters: { key: Filter; label: string; dot?: string; n: number }[] = [
    { key: "all", label: "All", n: session.devices.length },
    { key: "fail", label: "Failed", dot: "bg-red-500", n: count("fail") },
    { key: "warn", label: "Warning", dot: "bg-orange-500", n: count("warn") },
    { key: "pass", label: "Passed", dot: "bg-green-500", n: count("pass") },
    ...(count("insufficient_data") ? [{ key: "insufficient_data" as Filter, label: "Not enough data", dot: "bg-slate-400", n: count("insufficient_data") }] : []),
  ]
  const shown = session.devices.filter((d) =>
    (filter === "all" || d.result?.verdict === filter) &&
    (!search.trim() || (d.device_name || d.device_id).toLowerCase().includes(search.trim().toLowerCase())))
  const columns = 3 + (anyDual ? 1 : 0) + (session.same_location ? 1 : 0) + (hasRef ? 1 : 0) + 1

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Show devices" className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                filter === f.key ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-muted")}>
              {f.dot && <span aria-hidden className={cn("h-2 w-2 rounded-full", f.dot)} />}
              {f.label} {f.n}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <AqSearchMd aria-hidden className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input type="search" aria-label="Search devices" placeholder="Search devices" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56 pl-9" />
          </div>
          {canEdit && <Button variant="outline" onClick={() => setAdding(true)}>Add devices</Button>}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <Table className="min-w-[860px] tabular-nums">
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="w-[24%] px-5 text-xs font-semibold">Device</TableHead>
              <TableHead className="text-xs font-semibold">Why</TableHead>
              <TableHead className="text-right text-xs font-semibold">Complete</TableHead>
              {anyDual && <TableHead className="text-right text-xs font-semibold">S1 vs S2 r</TableHead>}
              {session.same_location && <TableHead className="text-right text-xs font-semibold">R² vs others</TableHead>}
              {hasRef && <TableHead className="text-right text-xs font-semibold">R² vs ref</TableHead>}
              <TableHead className="w-12 pr-5"><span className="sr-only">Open</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <TableRow><TableCell colSpan={columns} className="py-8 text-center text-sm text-muted-foreground">No devices match.</TableCell></TableRow>
            )}
            {shown.map((d) => {
              const r = d.result
              const expanded = open === d.device_id
              const chips = rowChips(d)
              const cell = (code: string) => {
                const c = checkCell(CHECK_BY_CODE.get(code)!, d, session.targets)
                return <span className={cn(c.status === "fail" || c.status === "warn" ? cn("font-semibold", STATUS_TEXT[c.status]) : undefined)}>{c.text}</span>
              }
              return (
                <React.Fragment key={d.device_id}>
                  <TableRow className={cn("align-top", expanded && "border-b-0 bg-muted/40 hover:bg-muted/40")}>
                    <TableCell className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{d.device_name}</span>
                        {r && <VerdictPill verdict={r.verdict} />}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {siteLabel(d) || (d.sensor_layout === "dual" ? "Two PM sensors" : "One PM sensor")}
                        {!d.is_active && " · left the session"}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5">
                      {r ? (
                        chips.length ? (
                          <div className="flex flex-wrap gap-1.5">{chips.map((c) => <CheckChip key={c.key} status={c.status}>{c.text}</CheckChip>)}</div>
                        ) : <span className="text-sm text-muted-foreground">Meets every target</span>
                      ) : <span className="text-sm text-muted-foreground">No results yet</span>}
                    </TableCell>
                    <TableCell className="py-3.5 text-right">{r ? cell("completeness") : "—"}</TableCell>
                    {anyDual && <TableCell className="py-3.5 text-right">{r ? cell("intra_sensor_r") : "—"}</TableCell>}
                    {session.same_location && <TableCell className="py-3.5 text-right">{r ? cell("inter_device_r2") : "—"}</TableCell>}
                    {hasRef && <TableCell className="py-3.5 text-right">{r ? cell("reference_r2") : "—"}</TableCell>}
                    <TableCell className="py-2.5 pr-5">
                      <Button variant="ghost" size="icon" className={cn("h-8 w-8", expanded && "bg-muted")} aria-expanded={expanded}
                        aria-label={`${expanded ? "Hide" : "Show"} ${d.device_name}'s checks`} onClick={() => setOpen(expanded ? null : d.device_id)}>
                        {expanded ? <AqChevronUp className="h-4 w-4" /> : <AqChevronDown className="h-4 w-4" />}
                      </Button>
                    </TableCell>
                  </TableRow>
                  {expanded && (
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableCell colSpan={columns} className="px-5 pb-6 pt-1">
                        <DeviceDetail device={d} session={session} onRemove={canEdit && d.is_active ? () => setRemoving(d) : undefined} />
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              )
            })}
          </TableBody>
        </Table>
      </div>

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

function CheckRow({ def, device, session }: { def: CheckDef; device: SessionDevice; session: SessionDetail }) {
  const cell = checkCell(def, device, session.targets)
  const strong = cell.status === "fail" || cell.status === "warn"
  return (
    <div className="flex h-9 items-center gap-3 text-sm">
      <StatusIcon status={cell.status} />
      <span className={cn("min-w-0 flex-1 truncate", strong ? "font-medium" : "text-foreground/80")}>{def.label}</span>
      <span className={cn("w-[72px] shrink-0 text-right font-semibold", strong && cell.status && STATUS_TEXT[cell.status])}>{cell.text}</span>
      <CheckGauge spec={cell.gauge} status={cell.status === "info" ? "pass" : cell.status} className="hidden w-[120px] shrink-0 sm:block" />
      <span className="hidden w-[132px] shrink-0 text-xs text-muted-foreground sm:inline">{def.target(session.targets)}</span>
    </div>
  )
}

function DeviceDetail({ device, session, onRemove }: { device: SessionDevice; session: SessionDetail; onRemove?: () => void }) {
  const r = device.result
  if (!r) return <p className="text-sm text-muted-foreground">No results for this device yet.</p>
  const codes = new Set(r.reasons.map((x) => x.code))
  const sections = (Object.keys(CHECK_SECTIONS) as CheckDef["section"][])
    .map((key) => ({ key, defs: CHECKS.filter((c) => c.section === key && codes.has(c.code)) }))
    .filter((s) => s.defs.length)
  const notes = r.reasons.filter((x) => !CHECK_BY_CODE.has(x.code) && x.status !== "pass")
  const place = neighbours(device, session.devices)
  const label = siteLabel(device)
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-0 flex-[3_1_440px] rounded-lg border bg-card px-4 pb-2.5 pt-1.5">
        {sections.map((s, i) => (
          <div key={s.key} className={cn(i > 0 && "mt-2 border-t border-border/60 pt-2.5")}>
            <SectionLabel className="mb-0.5 mt-2">{CHECK_SECTIONS[s.key]}</SectionLabel>
            {s.defs.map((def) => <CheckRow key={def.code} def={def} device={device} session={session} />)}
          </div>
        ))}
        {notes.length > 0 && (
          <div className={cn(sections.length > 0 && "mt-2 border-t border-border/60 pt-2.5")}>
            <SectionLabel className="mb-0.5 mt-2">Notes</SectionLabel>
            {notes.map((n) => (
              <div key={n.code} className="flex min-h-9 items-center gap-3 py-1 text-sm">
                <StatusIcon status={n.status} />
                <span className="min-w-0 flex-1">{reasonTitle(n)}</span>
                {n.short && <span className="shrink-0 text-xs text-muted-foreground">{n.short}</span>}
              </div>
            ))}
          </div>
        )}
        {r.correction && (
          <p className="mt-2 border-t border-border/60 pt-2.5 text-sm">
            <span className="text-muted-foreground">Suggested correction: </span>
            <span className="font-mono">(raw − {fmt(r.correction.a)}) ÷ {fmt(r.correction.b, 3)}</span>
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-[2_1_300px] flex-col gap-3">
        {label && (
          <div className="space-y-2.5 rounded-lg border bg-card p-4">
            <SectionLabel>Where it’s registered</SectionLabel>
            <p className="flex items-center gap-2 font-semibold"><AqMarkerPin01 aria-hidden className="h-[18px] w-[18px] shrink-0" />{label}</p>
            {(place.nearest || place.farthest) && (
              <div className="grid grid-cols-2 gap-2">
                {place.nearest && (
                  <div className="rounded-md bg-muted/60 p-2.5">
                    <p className="text-xs text-muted-foreground">Nearest device</p>
                    <p className="font-semibold">{kmLabel(place.nearest.km)}</p>
                    <p className="truncate text-xs text-muted-foreground">{place.nearest.name}</p>
                  </div>
                )}
                {place.farthest && (
                  <div className={cn("rounded-md p-2.5", place.farthest.km > 1 && session.same_location ? "bg-amber-50 dark:bg-amber-950/30" : "bg-muted/60")}>
                    <p className="text-xs text-muted-foreground">Farthest device</p>
                    <p className="font-semibold">{kmLabel(place.farthest.km)}</p>
                    <p className="truncate text-xs text-muted-foreground">{place.farthest.place ? `in ${place.farthest.place}` : place.farthest.name}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        <CauseSummary findings={r.findings} />
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline"><Link href={`${ROUTES.DEVICES}/${device.device_id}`}>Open device</Link></Button>
          {onRemove && <Button size="sm" variant="ghost" className="text-red-700 hover:text-red-800 dark:text-red-400" onClick={onRemove}>Take out of session</Button>}
        </div>
        {r.diagnosis?.days_diagnosed ? (
          <p className="text-xs text-muted-foreground">{r.diagnosis.days_diagnosed} days diagnosed{r.diagnosis.days_excluded ? `, ${r.diagnosis.days_excluded} set aside` : ""} · {verdictMeta(r.verdict).label}</p>
        ) : null}
      </div>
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
        <div className="max-h-80 divide-y overflow-y-auto rounded-lg border">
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

"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AqArrowLeft, AqCheck, AqChevronSelectorVertical } from "@airqo/icons-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { ToneBadge } from "@/components/collocation/CollocationBadges"
import { toast } from "@/hooks/use-toast"
import { useCollocationActions, useCollocationCandidates, useReferenceMonitors, useTargetDefaults } from "@/hooks/use-collocation"
import {
  MAX_BACKFILL_DAYS,
  NEAR_REFERENCE_METERS,
  TONE_CLASSES,
  applicableChecks,
  distanceLabel,
  fromLocalInputValue,
  isStale,
  pct,
  toLocalInputValue,
  validateWizard,
  type WizardState,
} from "@/lib/collocation"
import { ROUTES } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import { CollocationApiError } from "@/services/collocation.service"
import type { CandidateDevice, ReferenceMonitor, SessionCreateInput } from "@/types/collocation.types"

const STEPS = [
  { id: "basics", label: "Basics" },
  { id: "devices", label: "Devices" },
  { id: "location", label: "Location" },
  { id: "reference", label: "Reference" },
  { id: "review", label: "Review" },
] as const
type StepId = (typeof STEPS)[number]["id"]

export function NewSessionWizard({ group }: { group: string }) {
  const router = useRouter()
  const { create } = useCollocationActions(group)
  const defaults = useTargetDefaults(group)
  const [step, setStep] = useState<StepId>("basics")
  const [state, setState] = useState<WizardState>({
    name: "", startMode: "now", startAt: null, endMode: "open", endAt: null, allDevices: false, deviceIds: [],
    sameLocation: true, siteId: null, latitude: null, longitude: null, referenceIds: [],
  })
  const [notes, setNotes] = useState("")
  const [label, setLabel] = useState("")
  const [search, setSearch] = useState("")
  const [averaging, setAveraging] = useState<"24h" | "1h">("24h")
  const [excludeBadDays, setExcludeBadDays] = useState(true)
  const [primaryRef, setPrimaryRef] = useState<string | null>(null)
  const [refInfo, setRefInfo] = useState<Record<string, ReferenceMonitor>>({})
  const [pickerOpen, setPickerOpen] = useState(false)
  const [deviceInfo, setDeviceInfo] = useState<Record<string, CandidateDevice>>({})
  const [busyOverride, setBusyOverride] = useState(false)
  // The coordinates as typed, so "-" and "0." survive until the number is complete.
  const [coordText, setCoordText] = useState({ latitude: "", longitude: "" })

  const candidates = useCollocationCandidates(group, { search: search || undefined, limit: 100 }, step === "devices" || step === "location")
  const deviceList = candidates.data?.devices ?? []
  const chosen = state.allDevices ? deviceList : state.deviceIds.map((id) => deviceInfo[id]).filter(Boolean)
  const site = state.siteId ? chosen.find((d) => d.site?.id === state.siteId)?.site : null
  const refParams = useMemo(() => {
    if (state.latitude !== null && state.longitude !== null) return { latitude: state.latitude, longitude: state.longitude, radius_km: 10 }
    if (state.siteId) return { site_id: state.siteId, radius_km: 10 }
    if (state.deviceIds.length) return { device_ids: state.deviceIds.slice(0, 50), radius_km: 10 }
    return { radius_km: 10 }
  }, [state.latitude, state.longitude, state.siteId, state.deviceIds])
  const references = useReferenceMonitors(group, refParams, step === "reference" || step === "review")
  // Every reference the organisation can use that reported in the last 7 days, nearest first, for
  // devices that were beside one further than the nearby search reaches.
  const allReferences = useReferenceMonitors(group, { ...refParams, scope: "all", with_data: true, limit: 100 }, step === "reference")
  const nearby = references.data?.monitors ?? []
  const withData = allReferences.data?.monitors ?? []
  const nearbyIds = new Set(nearby.map((m) => m.device_id))
  const pickedFromList = state.referenceIds
    .filter((id) => !nearbyIds.has(id))
    .map((id) => refInfo[id] || withData.find((m) => m.device_id === id))
    .filter((m): m is ReferenceMonitor => Boolean(m))
  const errors = validateWizard(state)
  const stepIndex = STEPS.findIndex((s) => s.id === step)
  const blocking = step === "review" ? [] : (errors as Record<string, string[]>)[step] ?? []

  const set = <K extends keyof WizardState>(key: K, value: WizardState[K]) => setState((s) => ({ ...s, [key]: value }))

  const toggleDevice = (device: CandidateDevice) => {
    setDeviceInfo((m) => ({ ...m, [device.device_id]: device }))
    setState((s) => ({
      ...s,
      deviceIds: s.deviceIds.includes(device.device_id) ? s.deviceIds.filter((d) => d !== device.device_id) : [...s.deviceIds, device.device_id],
    }))
  }
  const toggleReference = (monitor: ReferenceMonitor) => {
    const id = monitor.device_id
    setRefInfo((m) => ({ ...m, [id]: monitor }))
    setState((s) => {
      const has = s.referenceIds.includes(id)
      const next = has ? s.referenceIds.filter((r) => r !== id) : [...s.referenceIds, id].slice(0, 3)
      if (!next.includes(primaryRef || "")) setPrimaryRef(next[0] ?? null)
      return { ...s, referenceIds: next }
    })
  }
  const sharedSites = useMemo(() => {
    const sites = new Map<string, { id: string; name: string | null; count: number }>()
    for (const d of chosen) {
      if (!d.site?.id) continue
      const entry = sites.get(d.site.id) || { id: d.site.id, name: d.site.name, count: 0 }
      entry.count += 1
      sites.set(d.site.id, entry)
    }
    return [...sites.values()].sort((a, b) => b.count - a.count)
  }, [chosen])

  const submit = async (startNow: boolean) => {
    // Rules that depend on the time can lapse while Review is open (a scheduled start passing, say).
    const current = validateWizard(state, new Date()) as Record<string, string[]>
    const failing = STEPS.find((s) => current[s.id]?.length)
    if (failing) {
      setStep(failing.id)
      toast({ title: "Check the details", description: current[failing.id][0], variant: "destructive" })
      return
    }
    const input: SessionCreateInput = {
      name: state.name.trim(), notes: notes || null,
      start_now: startNow,
      start_at: state.startMode === "now" ? null : state.startAt,
      end_at: state.endMode === "date" ? state.endAt : null,
      device_ids: state.allDevices ? [] : state.deviceIds,
      all_devices: state.allDevices,
      skip_busy: busyOverride,
      same_location: state.sameLocation,
      location: state.sameLocation
        ? { site_id: state.siteId, latitude: state.latitude, longitude: state.longitude, label: label || null }
        : null,
      reference_device_ids: state.referenceIds,
      primary_reference_id: primaryRef,
      targets: { averaging },
      options: { exclude_engine_failing_days: excludeBadDays },
    }
    try {
      const session = await create.mutateAsync(input)
      if (session.status === "completed") {
        toast({ title: "Past period added", description: "Its results are being worked out now; this takes a minute." })
      } else {
        toast({ title: startNow ? "Collocation started" : "Draft saved", description: startNow ? "Results appear after the next data sync." : "Start it when the devices are in place." })
      }
      router.push(`${ROUTES.COLLOCATIONS}/${session.id}`)
    } catch (error) {
      if (error instanceof CollocationApiError && error.busy.length) {
        setBusyOverride(true)
        toast({
          title: "Some devices are busy",
          description: `${error.busy.length} device(s) are running in another session. Submit again to leave them out.`,
          variant: "destructive",
        })
        return
      }
      toast({ title: "Couldn't create the session", description: (error as Error).message, variant: "destructive" })
    }
  }

  const anyDual = chosen.some((d) => d.sensor_layout === "dual")
  // A backfilled period that has already ended is analysed and completed straight away.
  const periodEnded = state.endMode === "date" && Boolean(state.endAt) && new Date(state.endAt as string) <= new Date()
  const deviceCount = state.allDevices ? candidates.data?.meta.total ?? deviceList.length : state.deviceIds.length
  const checks = applicableChecks({ sameLocation: state.sameLocation, hasReference: state.referenceIds.length > 0, deviceCount, anyDualSensor: anyDual || state.allDevices })

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-4xl mx-auto pb-16">
      <div className="space-y-2">
        <Link href={ROUTES.COLLOCATIONS} className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <AqArrowLeft className="mr-1 h-4 w-4" /> Collocation
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">New collocation</h1>
      </div>

      <ol className="flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => i <= stepIndex && setStep(s.id)}
              aria-current={s.id === step ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
                s.id === step ? "border-primary bg-primary text-primary-foreground" : i < stepIndex ? "border-primary/40 text-foreground" : "text-muted-foreground",
              )}
            >
              <span className="tabular-nums">{i + 1}</span> {s.label}
            </button>
          </li>
        ))}
      </ol>

      <Card>
        {step === "basics" && (
          <>
            <CardHeader>
              <CardTitle>What and when</CardTitle>
              <CardDescription>EPA recommends at least 30 days beside a reference; 7 days give a first, provisional result.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="name">Name</Label>
                <Input id="name" value={state.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Riverside units at the city station" />
              </div>
              <div className="space-y-2">
                <Label>Start</Label>
                <div className="flex flex-wrap gap-2">
                  {([["now", "Now"], ["past", "Earlier (backfill)"], ["scheduled", "Later"]] as const).map(([mode, text]) => (
                    <Button key={mode} type="button" variant={state.startMode === mode ? "default" : "outline"} size="sm" onClick={() => set("startMode", mode)}>
                      {text}
                    </Button>
                  ))}
                </div>
                {state.startMode !== "now" && (
                  <Input type="datetime-local" aria-label="Start time" value={toLocalInputValue(state.startAt)} onChange={(e) => set("startAt", fromLocalInputValue(e.target.value))} className="max-w-xs" />
                )}
                {state.startMode === "past" && (
                  <p className="text-xs text-muted-foreground">Up to {MAX_BACKFILL_DAYS} days back: older hourly readings are no longer kept.</p>
                )}
              </div>
              <div className="space-y-2">
                <Label>End</Label>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant={state.endMode === "open" ? "default" : "outline"} onClick={() => set("endMode", "open")}>Open (end it yourself)</Button>
                  {[7, 14, 30].map((days) => (
                    <Button
                      key={days}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const start = state.startMode === "now" || !state.startAt ? new Date() : new Date(state.startAt)
                        setState((s) => ({ ...s, endMode: "date", endAt: new Date(start.getTime() + days * 86400000).toISOString() }))
                      }}
                    >
                      {days} days
                    </Button>
                  ))}
                  <Button type="button" size="sm" variant={state.endMode === "date" ? "default" : "outline"} onClick={() => set("endMode", "date")}>Pick a date</Button>
                </div>
                {state.endMode === "date" && (
                  <Input type="datetime-local" aria-label="End time" value={toLocalInputValue(state.endAt)} onChange={(e) => set("endAt", fromLocalInputValue(e.target.value))} className="max-w-xs" />
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Where they are, who set them up" />
              </div>
            </CardContent>
          </>
        )}

        {step === "devices" && (
          <>
            <CardHeader>
              <CardTitle>Which devices</CardTitle>
              <CardDescription>A device can run in one collocation at a time. Reference monitors are chosen in a later step.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <Switch id="all" checked={state.allDevices} onCheckedChange={(v) => set("allDevices", v)} />
                <Label htmlFor="all" className="cursor-pointer">
                  All of the organisation’s devices
                  <span className="block text-xs font-normal text-muted-foreground">Busy devices are left out when the session starts.</span>
                </Label>
              </div>
              {!state.allDevices && (
                <>
                  <Input type="search" placeholder="Search devices" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search devices" />
                  <div className="max-h-[420px] overflow-y-auto rounded-lg border divide-y">
                    {candidates.isLoading && <p className="p-4 text-sm text-muted-foreground">Loading devices…</p>}
                    {candidates.isError && !candidates.data && (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                        <span className="text-destructive">{candidates.error.message || "Couldn't load devices."}</span>
                        <Button type="button" size="sm" variant="outline" onClick={() => candidates.refetch()}>Try again</Button>
                      </div>
                    )}
                    {candidates.data && deviceList.length === 0 && <p className="p-4 text-sm text-muted-foreground">No devices match.</p>}
                    {deviceList.map((d) => {
                      const checked = state.deviceIds.includes(d.device_id)
                      const busy = d.busy
                      // A period that has already ended doesn't hold its devices, so a busy device can join it.
                      const blocked = Boolean(busy) && !periodEnded
                      return (
                        <label key={d.device_id} className={cn("flex items-center gap-3 px-3 py-2.5", blocked ? "opacity-60" : "cursor-pointer hover:bg-muted/50")}>
                          <Checkbox checked={checked} disabled={blocked} onCheckedChange={() => toggleDevice(d)} aria-label={`Choose ${d.device_name}`} />
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium truncate">{d.device_name}</span>
                            <span className="block text-xs text-muted-foreground truncate">
                              {d.site?.name || "Not deployed"} · {d.sensor_layout === "dual" ? "two PM sensors" : "one PM sensor"}
                            </span>
                          </span>
                          {busy && (
                            <ToneBadge tone="warn">
                              {"session_name" in busy ? `In “${busy.session_name}”` : "In another organisation's session"}
                            </ToneBadge>
                          )}
                        </label>
                      )
                    })}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {state.deviceIds.length} chosen
                    {state.deviceIds.length > 0 && state.deviceIds.length < 3 && " · with fewer than 3 devices they can't be compared with each other"}
                  </p>
                </>
              )}
            </CardContent>
          </>
        )}

        {step === "location" && (
          <>
            <CardHeader>
              <CardTitle>Are the devices together?</CardTitle>
              <CardDescription>Devices in one place should read the same air, so they’re compared with each other.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant={state.sameLocation ? "default" : "outline"} onClick={() => set("sameLocation", true)}>Yes, side by side</Button>
                <Button type="button" variant={!state.sameLocation ? "default" : "outline"} onClick={() => set("sameLocation", false)}>No, in different places</Button>
              </div>
              {state.sameLocation && (
                <div className="space-y-4">
                  {sharedSites.length > 0 && (
                    <div className="space-y-2">
                      <Label>Their site</Label>
                      <div className="flex flex-wrap gap-2">
                        {sharedSites.slice(0, 6).map((s) => (
                          <Button key={s.id} type="button" size="sm" variant={state.siteId === s.id ? "default" : "outline"}
                            onClick={() => setState((st) => ({ ...st, siteId: st.siteId === s.id ? null : s.id, latitude: null, longitude: null }))}>
                            {s.name || s.id} <span className="ml-1 opacity-70">({s.count})</span>
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="lat">Latitude</Label>
                      <Input id="lat" inputMode="decimal" value={state.latitude === null ? "" : coordText.latitude} placeholder={site ? String(site.latitude) : "0.3476"}
                        onChange={(e) => {
                          const text = e.target.value
                          setCoordText((c) => ({ ...c, latitude: text }))
                          setState((s) => ({ ...s, latitude: text.trim() === "" ? null : Number(text), siteId: null }))
                        }} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="lon">Longitude</Label>
                      <Input id="lon" inputMode="decimal" value={state.longitude === null ? "" : coordText.longitude} placeholder={site ? String(site.longitude) : "32.5825"}
                        onChange={(e) => {
                          const text = e.target.value
                          setCoordText((c) => ({ ...c, longitude: text }))
                          setState((s) => ({ ...s, longitude: text.trim() === "" ? null : Number(text), siteId: null }))
                        }} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="label">Label (optional)</Label>
                    <Input id="label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Lab bench 2, roof of block C" />
                  </div>
                </div>
              )}
            </CardContent>
          </>
        )}

        {step === "reference" && (
          <>
            <CardHeader>
              <CardTitle>Is a reference monitor nearby?</CardTitle>
              <CardDescription>
                A reference-grade monitor (a BAM) beside the devices is the ground truth for accuracy. You can use your own
                and public ones. Choose none to compare the devices only with each other.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Within 10 km</p>
                {references.isLoading && <p className="text-sm text-muted-foreground">Looking for reference monitors…</p>}
                {references.data && nearby.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    {references.data.origin
                      ? "None within 10 km. If one was beside the devices, choose it from the list below."
                      : "Set a location to search nearby, or choose one from the list below."}
                  </p>
                )}
                {nearby.length > 0 && (
                  <div className="divide-y rounded-lg border">
                    {nearby.map((m) => (
                      <MonitorRow key={m.device_id} monitor={m} checked={state.referenceIds.includes(m.device_id)}
                        primary={primaryRef === m.device_id} several={state.referenceIds.length > 1}
                        onToggle={() => toggleReference(m)} onMakePrimary={() => setPrimaryRef(m.device_id)} />
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">All reference monitors with data</p>
                  <p className="text-sm text-muted-foreground">Yours and public ones that reported in the last 7 days, nearest first.</p>
                </div>
                <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" role="combobox" aria-expanded={pickerOpen} className="w-full justify-between font-normal">
                      <span className="truncate">
                        {allReferences.isLoading
                          ? "Loading reference monitors…"
                          : `Choose from ${withData.length} reference monitor${withData.length === 1 ? "" : "s"} with data`}
                      </span>
                      <AqChevronSelectorVertical className="h-4 w-4 shrink-0 opacity-60" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
                    <Command>
                      <CommandInput placeholder="Search by name or site" />
                      <CommandList className="max-h-80">
                        <CommandEmpty>No reference monitor with data matches.</CommandEmpty>
                        {([["Yours", withData.filter((m) => m.access === "own")], ["Public", withData.filter((m) => m.access !== "own")]] as const).map(([heading, list]) =>
                          list.length > 0 && (
                            <CommandGroup key={heading} heading={heading}>
                              {list.map((m) => {
                                const checked = state.referenceIds.includes(m.device_id)
                                return (
                                  <CommandItem key={m.device_id} value={`${m.device_name} ${m.site?.name ?? ""} ${m.device_id}`}
                                    disabled={!checked && state.referenceIds.length >= 3} onSelect={() => toggleReference(m)} className="items-start">
                                    <AqCheck className={cn("mt-0.5", checked ? "opacity-100" : "opacity-0")} />
                                    <span className="min-w-0 flex-1">
                                      <span className="block font-medium">{m.device_name}</span>
                                      <span className="block text-xs text-muted-foreground">
                                        {m.site?.name || "Unknown site"} · {distanceLabel(m.distance_m)} · data for {pct(m.completeness_7d)} of the last 7 days
                                      </span>
                                    </span>
                                  </CommandItem>
                                )
                              })}
                            </CommandGroup>
                          ))}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                {pickedFromList.length > 0 && (
                  <div className="divide-y rounded-lg border">
                    {pickedFromList.map((m) => (
                      <MonitorRow key={m.device_id} monitor={m} checked primary={primaryRef === m.device_id} several={state.referenceIds.length > 1}
                        onToggle={() => toggleReference(m)} onMakePrimary={() => setPrimaryRef(m.device_id)} />
                    ))}
                  </div>
                )}
                {state.referenceIds.length >= 3 && <p className="text-xs text-muted-foreground">Up to 3 reference monitors per session.</p>}
              </div>
            </CardContent>
          </>
        )}

        {step === "review" && (
          <>
            <CardHeader>
              <CardTitle>Review</CardTitle>
              <CardDescription>Targets follow the US EPA PM2.5 sensor targets; they’re fixed when the session ends.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Name</dt><dd className="font-medium">{state.name}</dd></div>
                <div><dt className="text-muted-foreground">Devices</dt><dd className="font-medium">{state.allDevices ? "All of the organisation's devices" : `${state.deviceIds.length} chosen`}</dd></div>
                <div><dt className="text-muted-foreground">Together</dt><dd className="font-medium">{state.sameLocation ? "Yes" : "No"}</dd></div>
                <div><dt className="text-muted-foreground">Reference</dt><dd className="font-medium">{state.referenceIds.length ? state.referenceIds.map((id) => refInfo[id]?.device_name || id).join(", ") : "None"}</dd></div>
              </dl>
              <div className="space-y-2">
                <p className="text-sm font-medium">What each device will be judged on</p>
                <ul className="space-y-1.5">
                  {checks.map((c) => (
                    <li key={c.label} className="flex items-start gap-2 text-sm">
                      <ToneBadge tone={c.applies ? "good" : "muted"}>{c.applies ? "Yes" : "No"}</ToneBadge>
                      <span><span className="font-medium">{c.label}.</span> <span className="text-muted-foreground">{c.why}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border p-3">
                  <Label>Averaging for accuracy and precision</Label>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant={averaging === "24h" ? "default" : "outline"} onClick={() => setAveraging("24h")}>24-hour (EPA)</Button>
                    <Button type="button" size="sm" variant={averaging === "1h" ? "default" : "outline"} onClick={() => setAveraging("1h")}>1-hour</Button>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-lg border p-3">
                  <Switch id="exclude" checked={excludeBadDays} onCheckedChange={setExcludeBadDays} />
                  <Label htmlFor="exclude" className="cursor-pointer">
                    Set aside days the diagnosis found a PM sensor fault
                    <span className="block text-xs font-normal text-muted-foreground">They still count against completeness, and the results say so.</span>
                  </Label>
                </div>
              </div>
              {defaults.data && (
                <p className="text-xs text-muted-foreground">
                  Against a reference: R² ≥ {defaults.data.targets.reference.r2_min}, slope {defaults.data.targets.reference.slope_min}–{defaults.data.targets.reference.slope_max},
                  intercept within ±{defaults.data.targets.reference.intercept_abs_max} µg/m³, RMSE ≤ {defaults.data.targets.reference.rmse_max} µg/m³ or NRMSE ≤ {defaults.data.targets.reference.nrmse_max_pct}%.
                  Between devices: SD ≤ {defaults.data.targets.precision.sd_max} µg/m³ or CV ≤ {defaults.data.targets.precision.cv_max_pct}%. Data completeness ≥ {defaults.data.targets.completeness_min_pct}%.
                </p>
              )}
              {periodEnded && (
                <p className={cn("rounded-lg border px-3 py-2 text-xs font-medium", TONE_CLASSES.info)}>
                  This period has already ended, so the session is analysed and completed straight away; its devices stay free.
                </p>
              )}
              {busyOverride && (
                <ToneBadge tone="warn">Busy devices will be left out when you submit again</ToneBadge>
              )}
            </CardContent>
          </>
        )}

        {blocking.length > 0 && (
          <div className="border-t px-6 py-3">
            {blocking.map((e) => <p key={e} className="text-sm text-destructive">{e}</p>)}
          </div>
        )}
        <div className="flex items-center justify-between gap-2 border-t px-6 py-4">
          <Button type="button" variant="ghost" disabled={stepIndex === 0} onClick={() => setStep(STEPS[stepIndex - 1].id)}>Back</Button>
          {step !== "review" ? (
            <Button type="button" disabled={blocking.length > 0} onClick={() => setStep(STEPS[stepIndex + 1].id)}>Continue</Button>
          ) : (
            <div className="flex gap-2">
              {!periodEnded && <Button type="button" variant="outline" disabled={create.isPending} onClick={() => submit(false)}>Save as draft</Button>}
              <Button type="button" disabled={create.isPending || Object.values(errors).flat().length > 0} onClick={() => submit(true)}>
                {create.isPending ? "Starting…" : periodEnded ? "Analyse this period" : state.startMode === "scheduled" ? "Schedule" : "Start collocation"}
              </Button>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}

/** A reference monitor to tick: its name, whose it is, its site, distance and recent data. */
function MonitorRow({ monitor: m, checked, primary, several, onToggle, onMakePrimary }: {
  monitor: ReferenceMonitor
  checked: boolean
  primary: boolean
  several: boolean
  onToggle: () => void
  onMakePrimary: () => void
}) {
  const far = m.distance_m !== null && m.distance_m > NEAR_REFERENCE_METERS
  const stale = isStale(m.last_reading_at)
  return (
    <label className="flex cursor-pointer items-start gap-3 px-3 py-3 hover:bg-muted/50">
      <Checkbox checked={checked} onCheckedChange={onToggle} aria-label={`Use ${m.device_name}`} className="mt-1" />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{m.device_name}</span>
          <ToneBadge tone={m.access === "own" ? "info" : "muted"}>{m.access === "own" ? "Yours" : "Public"}</ToneBadge>
          {checked && primary && several && <ToneBadge tone="good">Primary</ToneBadge>}
        </span>
        <span className="block text-xs text-muted-foreground">
          {m.site?.name || "Unknown site"} · {distanceLabel(m.distance_m)} · data for {pct(m.completeness_7d)} of the last 7 days
        </span>
        {(far || stale) && (
          <span className="flex flex-wrap gap-1">
            {far && <ToneBadge tone="warn">More than {NEAR_REFERENCE_METERS} m away: accuracy will be shown for information</ToneBadge>}
            {stale && <ToneBadge tone="bad">No data for over 2 days</ToneBadge>}
          </span>
        )}
      </span>
      {checked && several && !primary && (
        <Button type="button" variant="ghost" size="sm" onClick={(e) => { e.preventDefault(); onMakePrimary() }}>Make primary</Button>
      )}
    </label>
  )
}

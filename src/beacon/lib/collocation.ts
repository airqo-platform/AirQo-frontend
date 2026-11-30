import type { ComponentRow } from "@/lib/device-diagnosis"
import type { LifecycleState } from "@/types/diagnostics"
import type {
  DiagnosisDay,
  Reason,
  ReasonStatus,
  SessionDetail,
  SessionDiagnosisDevice,
  SessionSeries,
  SessionStatus,
  SessionWhy,
  Verdict,
  WhyCause,
} from "@/types/collocation.types"

// Pure helpers for collocation sessions: labels, what a session will be judged on, wizard checks,
// and shaping API data for charts and the health grid.

export type Tone = "good" | "warn" | "bad" | "muted" | "info"

export const VERDICT_META: Record<Verdict, { label: string; tone: Tone; description: string }> = {
  pass: { label: "Pass", tone: "good", description: "Meets every target that applies." },
  warn: { label: "Warning", tone: "warn", description: "Meets the targets, but close to a limit or on little data." },
  fail: { label: "Fail", tone: "bad", description: "Misses at least one target." },
  insufficient_data: { label: "Not enough data", tone: "muted", description: "Too little data yet to judge." },
}

export const STATUS_META: Record<SessionStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "muted" },
  running: { label: "Running", tone: "info" },
  completed: { label: "Completed", tone: "good" },
  cancelled: { label: "Cancelled", tone: "muted" },
}

export const REASON_TONE: Record<ReasonStatus, Tone> = {
  pass: "good", warn: "warn", fail: "bad", na: "muted", info: "info",
}

export const TONE_CLASSES: Record<Tone, string> = {
  good: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
  warn: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
  bad: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900",
  muted: "bg-muted text-muted-foreground border-border",
  info: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900",
}

export const verdictMeta = (verdict: Verdict | null | undefined) =>
  verdict ? VERDICT_META[verdict] : { label: "Not judged yet", tone: "muted" as Tone, description: "Results appear after the next data sync." }

export const REASON_GROUP_LABELS: Record<string, string> = {
  completeness: "Data completeness",
  intra_sensor: "Sensor 1 vs sensor 2",
  inter_device: "Agreement with the other devices",
  reference: "Accuracy against the reference",
  precision: "Precision between devices",
  diagnosis: "Diagnosis",
  devices: "Devices",
  placement: "Device placement",
}

export function reasonsByGroup(reasons: Reason[]): { group: string; label: string; reasons: Reason[] }[] {
  const order = ["completeness", "intra_sensor", "inter_device", "reference", "precision", "devices", "placement", "diagnosis"]
  const groups = new Map<string, Reason[]>()
  for (const reason of reasons) {
    const list = groups.get(reason.group) || []
    list.push(reason)
    groups.set(reason.group, list)
  }
  const rank = (group: string) => (order.includes(group) ? order.indexOf(group) : order.length)
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([group, list]) => ({ group, label: REASON_GROUP_LABELS[group] || group, reasons: list }))
}

// ── Why a device or session got its verdict ─────────────────────────────────

/** Checks that tell the same story share a cause. Mirrors the API's, for results worked out before it said why. */
const CAUSES: { key: string; codes: string[]; title: string; meaning: string; action: string }[] = [
  { key: "too_little_data", codes: ["completeness"], title: "Too little data",
    meaning: "With too many missing hours there isn't enough data to judge a device fairly.",
    action: "Check each device's power and network; the Diagnosis tab shows which days had outages." },
  { key: "sensors_disagree", codes: ["intra_sensor_r", "intra_sensor_error", "intra_sensor_tolerance"],
    title: "The two sensors inside a device disagree",
    meaning: "A device's two PM sensors breathe the same air, so when they disagree at least one is faulty, dirty or blocked.",
    action: "Clean or replace the PM sensor that reads unlike the others, then collocate the device again." },
  { key: "not_following_peers", codes: ["inter_device_r2"], title: "Doesn't follow the other devices",
    meaning: "Devices side by side should rise and fall together. A device that doesn't is sampling different air (it isn't at the same place, or sits near a local source) or is faulty.",
    action: "Confirm each device is physically with the others, then check its inlet and sensors." },
  { key: "offset_from_peers", codes: ["inter_device_bias"], title: "Reads above or below the other devices",
    meaning: "It follows the other devices' ups and downs but at a different level, which usually points to calibration or a blocked inlet.",
    action: "Check the inlet and flow, then apply a correction or recalibrate." },
  { key: "not_following_reference", codes: ["reference_r2"], title: "Doesn't follow the reference",
    meaning: "Its readings don't rise and fall with the reference monitor's, so they don't track the true level.",
    action: "Check the device's placement next to the reference, its sensors and its clock." },
  { key: "reference_slope", codes: ["reference_slope"], title: "Over- or under-reads as pollution rises",
    meaning: "The size of its response to a change in pollution differs from the reference's.",
    action: "Apply the suggested correction, or recalibrate against the reference." },
  { key: "reference_intercept", codes: ["reference_intercept"], title: "Constant offset from the reference",
    meaning: "It reads a fixed amount above or below the reference at every level.",
    action: "Apply the suggested correction, or recalibrate against the reference." },
  { key: "far_from_reference", codes: ["reference_error"], title: "Too far from the reference",
    meaning: "Its readings are on average too far from the reference's, in µg/m³ and as a share of the level.",
    action: "Apply the suggested correction, or recalibrate against the reference." },
  { key: "not_enough_paired", codes: ["intra_sensor"], title: "Not enough readings from both sensors",
    meaning: "The two sensors can't be compared without enough hours from both.",
    action: "Check that both PM sensors report; one may be disconnected or dead." },
  { key: "not_enough_overlap", codes: ["inter_device"], title: "Not enough overlap with the other devices",
    meaning: "A device can only be compared with the others over hours they all reported.",
    action: "Wait for more data, or check the devices' power and network." },
  { key: "not_enough_reference", codes: ["reference"], title: "Not enough time alongside the reference",
    meaning: "A device can only be judged against the reference over enough shared valid days.",
    action: "Extend the session, or check the reference's own data." },
]
const CAUSE_OF = new Map(CAUSES.flatMap((c) => c.codes.map((code) => [code, c] as const)))
const FALLBACK_TITLES: Record<string, string> = {
  intra_sensor_r: "Its two sensors disagree",
  intra_sensor_error: "Its two sensors read different levels",
  intra_sensor_tolerance: "Its two sensors seldom agree",
  precision: "Devices read too differently",
}

/** What a check's result means in a few words: "Too little data", "Doesn't follow the reference". */
export function reasonTitle(reason: Reason): string {
  if (reason.title) return reason.title
  if (reason.status === "fail") return FALLBACK_TITLES[reason.code] || CAUSE_OF.get(reason.code)?.title || reason.message
  if (reason.status === "na") return CAUSE_OF.get(reason.code)?.title || reason.message
  return reason.label || REASON_GROUP_LABELS[reason.group] || reason.message
}

/** The checks behind a device's verdict: its failures, else its warnings, else what couldn't be checked. */
export function verdictReasons(reasons: Reason[] | undefined, verdict: Verdict | null | undefined): Reason[] {
  const list = reasons || []
  const want: ReasonStatus | null = verdict === "fail" ? "fail" : verdict === "warn" ? "warn" : verdict === "insufficient_data" ? "na" : null
  return want ? list.filter((r) => r.status === want) : []
}

function groupCauses(session: SessionDetail, status: ReasonStatus): WhyCause[] {
  const grouped = new Map<string, WhyCause>()
  for (const device of session.devices) {
    const hits = new Map<string, Reason[]>()
    for (const reason of device.result?.reasons || []) {
      const cause = CAUSE_OF.get(reason.code)
      if (!cause || reason.status !== status) continue
      hits.set(cause.key, [...(hits.get(cause.key) || []), reason])
    }
    for (const [key, reasons] of hits) {
      const cause = CAUSES.find((c) => c.key === key)!
      const entry = grouped.get(key) || { key, title: cause.title, meaning: cause.meaning, action: cause.action, count: 0, devices: [] }
      entry.devices.push({
        device_id: device.device_id, device_name: device.device_name || device.device_id, title: reasonTitle(reasons[0]),
        short: reasons.map((r) => r.short || r.message).join("; "), message: reasons.map((r) => r.message).join(" "),
        codes: reasons.map((r) => r.code),
      })
      entry.count = entry.devices.length
      grouped.set(key, entry)
    }
  }
  const order = CAUSES.map((c) => c.key)
  return [...grouped.values()].sort((a, b) => b.count - a.count || order.indexOf(a.key) - order.indexOf(b.key))
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

/** Why the session got its verdict: the API's account, or one rebuilt from the devices' reasons for older results. */
export function sessionWhy(session: SessionDetail): SessionWhy | null {
  const result = session.result
  if (!result) return null
  if (result.why) return result.why
  const verdict = result.verdict
  const total = session.devices.filter((d) => d.result).length
  const causes = groupCauses(session, "fail")
  const warnings = groupCauses(session, "warn")
  const notChecked = groupCauses(session, "na")
  const failed = session.devices.filter((d) => d.result?.verdict === "fail").length
  const devices = (n: number) => plural(n, "device", "devices")
  let headline: string
  if (verdict === "fail") {
    const parts: string[] = []
    if (total && failed / total >= 0.25) parts.push(`${failed} of ${total} devices failed their checks (a quarter or more fails a session)`)
    if (result.precision_status === "fail") parts.push("the devices read too differently from each other")
    headline = parts.length ? `Failed because ${parts.join(" and ")}.` : "Failed."
    if (causes.length) headline += ` Most common cause: ${causes[0].title.toLowerCase()} (${causes[0].count} of ${total} ${devices(total)}).`
  } else if (verdict === "warn") {
    headline = failed
      ? `Passed with warnings: ${failed} of ${total} ${devices(total)} failed, fewer than the quarter that fails a session.`
      : warnings.length
        ? `Passed with warnings: ${warnings[0].count} of ${total} ${devices(total)} ${plural(warnings[0].count, "is", "are")} close to a limit (${warnings[0].title.toLowerCase()}).`
        : "Passed with warnings."
  } else if (verdict === "insufficient_data") {
    headline = notChecked.length
      ? `Not enough data to judge yet: ${notChecked[0].title.toLowerCase()} for ${notChecked[0].count} of ${total} ${devices(total)}.`
      : "Not enough data to judge yet."
  } else {
    headline = "Passed: every device met its targets."
  }
  return {
    verdict, headline, causes, warnings, not_checked: notChecked,
    session_reasons: (result.session_reasons || []).filter((r) => r.status === "fail" || r.status === "warn" || r.status === "na"),
  }
}

export interface CheckContext {
  sameLocation: boolean
  hasReference: boolean
  deviceCount: number
  anyDualSensor: boolean
}

/** What a session will be judged on, in words, for the wizard's review step. */
export function applicableChecks(ctx: CheckContext): { label: string; applies: boolean; why: string }[] {
  const peers = ctx.sameLocation && ctx.deviceCount >= 3
  return [
    { label: "Data completeness", applies: true, why: "Every device: the share of hours it reported." },
    {
      label: "Sensor 1 vs sensor 2",
      applies: ctx.anyDualSensor,
      why: ctx.anyDualSensor ? "Devices with two PM sensors: do they agree?" : "None of the chosen devices has two PM sensors.",
    },
    {
      label: "Agreement with the other devices",
      applies: peers,
      why: !ctx.sameLocation
        ? "The devices aren't together, so they aren't compared with each other."
        : peers
          ? "Each device against the median of the others."
          : "Needs at least 3 devices in the same place.",
    },
    {
      label: "Precision between devices",
      applies: peers,
      why: peers ? "How far apart the devices read at the same time (EPA SD and CV)." : "Needs at least 3 devices in the same place.",
    },
    {
      label: "Accuracy against the reference",
      applies: ctx.hasReference && ctx.sameLocation,
      why: !ctx.hasReference
        ? "No reference monitor chosen."
        : ctx.sameLocation
          ? "R², slope, intercept and RMSE against the reference (EPA targets)."
          : "Shown for information only, because the devices aren't beside the reference.",
    },
  ]
}

export interface WizardState {
  name: string
  startMode: "now" | "past" | "scheduled"
  startAt: string | null
  endMode: "open" | "date"
  endAt: string | null
  allDevices: boolean
  deviceIds: string[]
  sameLocation: boolean
  siteId: string | null
  latitude: number | null
  longitude: number | null
  referenceIds: string[]
}

export const MAX_BACKFILL_DAYS = 29

/** Problems that block a wizard step, by step. Dates are ISO strings; `now` is injectable for tests. */
export function validateWizard(state: WizardState, now: Date = new Date()): Record<"basics" | "devices" | "location" | "reference", string[]> {
  const errors = { basics: [] as string[], devices: [] as string[], location: [] as string[], reference: [] as string[] }
  if (!state.name.trim()) errors.basics.push("Give the session a name.")
  const start = state.startMode === "now" ? now : state.startAt ? new Date(state.startAt) : null
  if (state.startMode !== "now" && !state.startAt) errors.basics.push("Choose when the session starts.")
  if (start && state.startMode === "past") {
    if (start > now) errors.basics.push("A past start can't be in the future.")
    if (now.getTime() - start.getTime() > MAX_BACKFILL_DAYS * 24 * 3600 * 1000)
      errors.basics.push(`A session can start at most ${MAX_BACKFILL_DAYS} days ago, while hourly data is still kept.`)
  }
  if (start && state.startMode === "scheduled" && start <= now) errors.basics.push("A scheduled start must be in the future.")
  if (state.endMode === "date") {
    if (!state.endAt) errors.basics.push("Choose when the session ends, or leave it open.")
    else if (start && new Date(state.endAt) <= start) errors.basics.push("The end must be after the start.")
  }
  if (!state.allDevices && state.deviceIds.length === 0) errors.devices.push("Choose at least one device.")
  if (state.sameLocation) {
    const hasPoint = state.latitude !== null && state.longitude !== null
    if (state.latitude !== null && (state.latitude < -90 || state.latitude > 90)) errors.location.push("Latitude must be between -90 and 90.")
    if (state.longitude !== null && (state.longitude < -180 || state.longitude > 180)) errors.location.push("Longitude must be between -180 and 180.")
    if (!hasPoint && (state.latitude !== null || state.longitude !== null)) errors.location.push("Enter both latitude and longitude.")
  }
  if (state.referenceIds.length > 3) errors.reference.push("Choose at most 3 reference monitors.")
  return errors
}

/** Device against reference points for a scatter, from a series where both have a value. */
export function seriesToScatter(series: SessionSeries | undefined, deviceId: string): { x: number; y: number }[] {
  if (!series?.reference) return []
  const device = series.devices.find((d) => d.device_id === deviceId)
  if (!device?.values) return []
  const points: { x: number; y: number }[] = []
  series.reference.values.forEach((x, i) => {
    const y = device.values?.[i]
    if (x !== null && x !== undefined && y !== null && y !== undefined) points.push({ x, y })
  })
  return points
}

/** Rows for a time-series chart: one object per time with each device, the peer median and the reference. */
export function seriesToRows(series: SessionSeries | undefined): Record<string, number | string | null>[] {
  if (!series) return []
  return series.times.map((time, i) => {
    const row: Record<string, number | string | null> = { time, peer_median: series.peer_median[i] ?? null }
    if (series.reference) row.reference = series.reference.values[i] ?? null
    for (const device of series.devices) row[device.device_id] = device.values?.[i] ?? null
    return row
  })
}

const STATE_RANK: Record<string, number> = { FAILED: 0, LIKELY_FAILURE: 1, SUSPICIOUS: 2, DEGRADING: 3, RECOVERING: 4, HEALTHY: 5, NO_DATA: 6 }

/** The health grid for a session: one row per device, the overall row is the mean score of the day
 * with the worst state any device had. */
export function deviceDayRows(devices: SessionDiagnosisDevice[]): {
  days: string[]
  overall: Record<string, { score: number; state: LifecycleState }>
  rows: ComponentRow[]
  excluded: Record<string, string[]>
} {
  const dates = new Set<string>()
  const rows: ComponentRow[] = []
  const totals: Record<string, { sum: number; n: number; state: string }> = {}
  const excluded: Record<string, string[]> = {}
  for (const device of devices) {
    const scores: Record<string, number> = {}
    const days: DiagnosisDay[] = device.diagnosis.days || []
    for (const day of days) {
      dates.add(day.date)
      if (day.score === null || day.score === undefined) continue
      scores[day.date] = day.score
      const t = (totals[day.date] ||= { sum: 0, n: 0, state: "HEALTHY" })
      t.sum += day.score
      t.n += 1
      if (day.state && (STATE_RANK[day.state] ?? 9) < (STATE_RANK[t.state] ?? 9)) t.state = day.state
      if (day.excluded) (excluded[device.device_id] ||= []).push(day.date)
    }
    const latestDate = Object.keys(scores).sort().pop()
    rows.push({
      key: device.device_id,
      label: device.device_name,
      components: [device.device_id],
      scores,
      latest: latestDate ? scores[latestDate] : null,
    })
  }
  const overall: Record<string, { score: number; state: LifecycleState }> = {}
  for (const [date, t] of Object.entries(totals)) {
    overall[date] = { score: Math.round((t.sum / t.n) * 10) / 10, state: t.state as LifecycleState }
  }
  rows.sort((a, b) => (a.latest ?? 101) - (b.latest ?? 101) || a.label.localeCompare(b.label))
  return { days: [...dates].sort(), overall, rows, excluded }
}

/** A heat colour for a correlation. */
export function matrixColor(r: number | null | undefined): string {
  if (r === null || r === undefined) return "bg-muted text-muted-foreground"
  if (r >= 0.9) return "bg-emerald-500 text-white"
  if (r >= 0.8) return "bg-emerald-300 text-emerald-950"
  if (r >= 0.7) return "bg-amber-300 text-amber-950"
  if (r >= 0.5) return "bg-orange-400 text-white"
  return "bg-red-500 text-white"
}

export function distanceLabel(meters: number | null | undefined): string {
  if (meters === null || meters === undefined) return "Distance unknown"
  if (meters < 1000) return `${Math.round(meters)} m away`
  return `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} km away`
}

export const STALE_REFERENCE_HOURS = 48

export function isStale(lastReadingAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!lastReadingAt) return true
  return now.getTime() - new Date(lastReadingAt).getTime() > STALE_REFERENCE_HOURS * 3600 * 1000
}

/** EPA siting: a reference within 20 m (and the inlets 1 to 5 m apart) samples the same air. */
export const NEAR_REFERENCE_METERS = 20

/** A number to at most `digits` decimals, without trailing zeros; a dash when missing. */
export const fmt = (value: number | null | undefined, digits = 2): string =>
  value === null || value === undefined || Number.isNaN(value) ? "—" : String(parseFloat(Number(value).toFixed(digits)))

export const pct = (value: number | null | undefined, digits = 0): string =>
  value === null || value === undefined ? "—" : `${Number(value).toFixed(digits)}%`

export function sessionPeriod(start: string | null, end: string | null, ended: string | null): string {
  const f = (d: string) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
  if (!start) return "Not started"
  const stop = ended || end
  return stop ? `${f(start)} – ${f(stop)}` : `${f(start)} – open`
}

/** A finding's title as Beacon shows it: "aq_1 (sensor) fault: …" reads "Sensor fault: …". */
export function causeTitleFor(title: string): string {
  const match = /^\S+ \(([^)]+)\) (.+)$/.exec(title.trim())
  if (!match) return title
  const [, kind, what] = match
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)} ${what}`
}

import type { ComponentRow } from "@/lib/device-diagnosis"
import type { LifecycleState } from "@/types/diagnostics"
import type {
  DiagnosisDay,
  Reason,
  ReasonStatus,
  SessionDetail,
  SessionDevice,
  SessionDiagnosisDevice,
  SessionSeries,
  SessionStatus,
  SessionWhy,
  Targets,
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

/** Why the session got its verdict: the API's account, or one rebuilt from the devices' reasons for older
 * results. Null when there is no result or no verdict yet, so the caller shows its no-result state. */
export function sessionWhy(session: SessionDetail): SessionWhy | null {
  const result = session.result
  if (!result) return null
  if (result.why) return result.why
  const verdict = result.verdict
  if (!verdict) return null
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
    // Text that isn't a number arrives as NaN, which no bounds comparison rejects.
    if (state.latitude !== null && !(Number.isFinite(state.latitude) && state.latitude >= -90 && state.latitude <= 90))
      errors.location.push("Latitude must be a number between -90 and 90.")
    if (state.longitude !== null && !(Number.isFinite(state.longitude) && state.longitude >= -180 && state.longitude <= 180))
      errors.location.push("Longitude must be a number between -180 and 180.")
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

/** A value with enough decimals that it doesn't read as the limit it misses: 74.98 beside 75, not 75. */
export function beside(value: number, limit: number, digits = 1): string {
  if (value === limit) return fmt(value, digits)
  for (let d = digits; d <= 3; d++) if (fmt(value, d) !== fmt(limit, d)) return fmt(value, d)
  return fmt(value, 4)
}

/** A number to at most `digits` decimals, without trailing zeros; a dash when missing. */
export const fmt = (value: number | null | undefined, digits = 2): string =>
  value === null || value === undefined || Number.isNaN(value) ? "—" : String(parseFloat(Number(value).toFixed(digits)))

export const pct = (value: number | null | undefined, digits = 0): string =>
  value === null || value === undefined ? "—" : `${Number(value).toFixed(digits)}%`

// ── Dates in the viewer's time zone ──────────────────────────────────────────
// A datetime-local input has no time zone: it shows and takes the viewer's clock. The API takes
// and sends ISO instants in UTC, so these convert between the two.

const pad2 = (n: number) => String(n).padStart(2, "0")

/** An ISO instant as a datetime-local value on the viewer's clock: "2026-01-15T15:00". Empty when missing. */
export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** A datetime-local value, read on the viewer's clock, as an ISO instant in UTC. Null when empty or invalid. */
export function fromLocalInputValue(value: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value || "")
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** A calendar day ("2026-01-15") as local midnight, so formatting it shows that same day in any time zone. */
export function calendarDate(day: string): Date {
  const [y, m, d] = day.slice(0, 10).split("-").map(Number)
  return new Date(y, m - 1, d)
}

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

// ── Checks as values and gauges ──────────────────────────────────────────────

/** A gauge on a 0–100 track: a fill from the left, a target tick, or a band with a dot. */
export interface GaugeSpec {
  fill?: number
  tick?: number
  band?: [number, number]
  dot?: number
}

export interface CheckDef {
  code: string
  /** Shown on the Overview grid only when a device misses or nearly misses it. */
  secondary?: boolean
  /** Column heading on the Overview grid. */
  column: string
  /** Row label inside a device's checks. */
  label: string
  /** The section a device's checks are grouped under. */
  section: "data" | "sensors" | "others" | "reference"
  target: (t: Targets) => string
  value: (d: SessionDevice) => number | null
  /** The value as people read it; with targets, never rounded onto a limit it misses. */
  text: (v: number, t?: Targets) => string
  gauge: (v: number, t: Targets) => GaugeSpec
}

const clamp = (v: number) => Math.max(0, Math.min(100, v))
const signedPct = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v * 100))}%`
const sharePct = (v: number) => `${Math.round(v * 100)}%`
/** Small correlations keep one significant digit, so 0.0018 reads 0.002 rather than 0. */
const coef = (v: number) => (v !== 0 && Math.abs(v) < 0.01 ? String(Number(v.toPrecision(1))) : v.toFixed(2))
const centred = (v: number, half: number, scale: number): GaugeSpec => ({
  band: [clamp(50 - (half / scale) * 50), clamp(50 + (half / scale) * 50)],
  dot: clamp(50 + (v / scale) * 50),
})

export const CHECKS: CheckDef[] = [
  { code: "completeness", column: "Data completeness", label: "Completeness", section: "data",
    target: (t) => `at least ${t.completeness_min_pct}%`,
    value: (d) => d.result?.completeness?.pct ?? null, text: (v, t) => `${t ? beside(v, t.completeness_min_pct) : fmt(v, 1)}%`,
    gauge: (v, t) => ({ fill: clamp(v), tick: clamp(t.completeness_min_pct) }) },
  { code: "intra_sensor_r", column: "Sensor 1 vs sensor 2", label: "Correlation", section: "sensors",
    target: (t) => `r at least ${t.intra_sensor.r_min}`,
    value: (d) => d.result?.intra?.correlation ?? null, text: (v) => `r ${coef(v)}`,
    gauge: (v, t) => ({ fill: clamp(v * 100), tick: clamp(t.intra_sensor.r_min * 100) }) },
  { code: "intra_sensor_error", secondary: true, column: "Sensor difference", label: "Difference", section: "sensors",
    target: (t) => `at most ${sharePct(t.intra_sensor.relative_error_max)}`,
    value: (d) => d.result?.intra?.relative_error ?? null, text: sharePct,
    gauge: (v, t) => ({ fill: clamp(v * 100), tick: clamp(t.intra_sensor.relative_error_max * 100) }) },
  { code: "intra_sensor_tolerance", secondary: true, column: "Hours the sensors agree", label: "Hours in agreement", section: "sensors",
    target: (t) => `at least ${sharePct(t.intra_sensor.within_tolerance_min)}`,
    value: (d) => d.result?.intra?.within_tolerance_rate ?? null, text: sharePct,
    gauge: (v, t) => ({ fill: clamp(v * 100), tick: clamp(t.intra_sensor.within_tolerance_min * 100) }) },
  { code: "inter_device_r2", column: "Follows the other devices", label: "Follows the others", section: "others",
    target: (t) => `R² at least ${t.inter_device.r2_min.toFixed(2)}`,
    value: (d) => d.result?.peer?.r2 ?? null, text: (v) => `R² ${coef(v)}`,
    gauge: (v, t) => ({ fill: clamp(v * 100), tick: clamp(t.inter_device.r2_min * 100) }) },
  { code: "inter_device_bias", column: "Level vs the others", label: "Level vs the others", section: "others",
    target: (t) => `within ±${sharePct(t.inter_device.relative_bias_max)}`,
    value: (d) => d.result?.peer?.relative_bias ?? null, text: signedPct,
    gauge: (v, t) => centred(v, t.inter_device.relative_bias_max, Math.max(t.inter_device.relative_bias_max / 0.6, Math.abs(v))) },
  { code: "reference_r2", column: "Follows the reference", label: "Follows the reference", section: "reference",
    target: (t) => `R² at least ${t.reference.r2_min.toFixed(2)}`,
    value: (d) => d.result?.reference?.r2 ?? null, text: (v) => `R² ${coef(v)}`,
    gauge: (v, t) => ({ fill: clamp(v * 100), tick: clamp(t.reference.r2_min * 100) }) },
  { code: "reference_slope", column: "Slope vs the reference", label: "Slope", section: "reference",
    target: (t) => `${t.reference.slope_min} to ${t.reference.slope_max}`,
    value: (d) => d.result?.reference?.slope ?? null, text: (v) => fmt(v),
    gauge: (v, t) => {
      const scale = Math.max(2, t.reference.slope_max * 1.5, v)
      return { band: [clamp((t.reference.slope_min / scale) * 100), clamp((t.reference.slope_max / scale) * 100)], dot: clamp((v / scale) * 100) }
    } },
  { code: "reference_intercept", column: "Offset vs the reference", label: "Offset in clean air", section: "reference",
    target: (t) => `within ±${t.reference.intercept_abs_max} µg/m³`,
    value: (d) => d.result?.reference?.intercept ?? null, text: (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v), 1)} µg/m³`,
    gauge: (v, t) => centred(v, t.reference.intercept_abs_max, Math.max(t.reference.intercept_abs_max / 0.6, Math.abs(v))) },
  { code: "reference_error", column: "Error vs the reference", label: "Error (RMSE)", section: "reference",
    target: (t) => `at most ${t.reference.rmse_max} µg/m³ or ${t.reference.nrmse_max_pct}%`,
    value: (d) => d.result?.reference?.rmse ?? null, text: (v, t) => `${t ? beside(v, t.reference.rmse_max) : fmt(v, 1)} µg/m³`,
    gauge: (v, t) => ({ fill: clamp((v / (t.reference.rmse_max * 2)) * 100), tick: 50 }) },
]

export const CHECK_SECTIONS: Record<CheckDef["section"], string> = {
  data: "Data",
  sensors: "Own sensors",
  others: "Other devices",
  reference: "Reference",
}

/** A device's result for one check: its status (from the API's reason), value and gauge. */
export interface CheckCell {
  def: CheckDef
  status: ReasonStatus | null
  value: number | null
  text: string
  gauge: GaugeSpec | null
}

export function checkCell(def: CheckDef, device: SessionDevice, targets: Targets): CheckCell {
  const reason = device.result?.reasons.find((r) => r.code === def.code)
  const value = def.value(device)
  return {
    def,
    status: reason?.status ?? null,
    value,
    text: value === null ? "—" : def.text(value, targets),
    gauge: value === null ? null : def.gauge(value, targets),
  }
}

/** The checks that decided something for at least one device, in a fixed order; a secondary
 * check only when some device misses or nearly misses it. */
export function sessionChecks(session: SessionDetail): CheckDef[] {
  const reasons = session.devices.flatMap((d) => d.result?.reasons || [])
  const decided = new Set(reasons.filter((r) => r.status !== "info").map((r) => r.code))
  const flagged = new Set(reasons.filter((r) => r.status === "fail" || r.status === "warn").map((r) => r.code))
  return CHECKS.filter((c) => decided.has(c.code) && (!c.secondary || flagged.has(c.code)))
}

/** Device names without the prefix they all share ("site_g5379" → "g5379"), for tight spaces. */
export function shortNames(names: string[]): string[] {
  if (names.length < 2) return names
  let prefix = names[0]
  for (const name of names) while (!name.startsWith(prefix)) prefix = prefix.slice(0, -1)
  const cut = Math.max(prefix.lastIndexOf("_"), prefix.lastIndexOf("-")) + 1
  return cut > 0 ? names.map((n) => n.slice(cut) || n) : names
}

// ── Where the devices are registered ─────────────────────────────────────────

type Point = { latitude: number; longitude: number }

/** A device's registered site as a point, or null when the site has no coordinates. */
function sitePoint(device: SessionDevice): Point | null {
  const site = device.site
  if (!site || site.latitude === null || site.longitude === null) return null
  if (!Number.isFinite(site.latitude) || !Number.isFinite(site.longitude)) return null
  return { latitude: site.latitude, longitude: site.longitude }
}

export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180
  const dLat = (b.latitude - a.latitude) * rad
  const dLon = (b.longitude - a.longitude) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export const kmLabel = (km: number) => (km >= 10 ? `${Math.round(km)} km` : `${(Math.round(km * 10) / 10).toFixed(1)} km`)

export interface SiteCluster {
  label: string
  sites: { name: string; devices: string[] }[]
  deviceIds: string[]
}

/** Devices grouped by place: sites within `linkKm` of each other join one cluster, named by the city its
 * sites share, else the region they share, else the commonest city. */
export function siteClusters(devices: SessionDevice[], linkKm = 50): SiteCluster[] {
  const located = devices.filter((d) => sitePoint(d))
  const parent = located.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (let i = 0; i < located.length; i++) {
    for (let j = i + 1; j < located.length; j++) {
      if (distanceKm(sitePoint(located[i])!, sitePoint(located[j])!) <= linkKm) parent[find(i)] = find(j)
    }
  }
  const groups = new Map<number, SessionDevice[]>()
  located.forEach((d, i) => groups.set(find(i), [...(groups.get(find(i)) || []), d]))
  const clusters = [...groups.values()].map((members) => {
    const sites = new Map<string, string[]>()
    const cities = new Map<string, number>()
    for (const d of members) {
      const name = d.site!.name || d.site!.site_id || "Unnamed site"
      sites.set(name, [...(sites.get(name) || []), d.device_name || d.device_id])
      if (d.site!.city) cities.set(d.site!.city, (cities.get(d.site!.city) || 0) + 1)
    }
    const shared = (pick: (d: SessionDevice) => string | null | undefined) => {
      const values = new Set(members.map((d) => pick(d) || ""))
      return values.size === 1 ? [...values][0] : ""
    }
    const city = shared((d) => d.site!.city) || shared((d) => d.site!.region) ||
      [...cities.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    return {
      label: city || [...sites.keys()][0],
      sites: [...sites.entries()].map(([name, names]) => ({ name, devices: names.sort() })),
      deviceIds: members.map((d) => d.device_id),
    }
  })
  return clusters.sort((a, b) => b.deviceIds.length - a.deviceIds.length || a.label.localeCompare(b.label))
}

/** The shortest and longest distance between two clusters' devices. */
export function clusterGap(a: SiteCluster, b: SiteCluster, devices: SessionDevice[]): [number, number] {
  const point = new Map(devices.map((d) => [d.device_id, sitePoint(d)] as const))
  const gaps = a.deviceIds.flatMap((x) => b.deviceIds.map((y) => {
    const p = point.get(x)
    const q = point.get(y)
    return p && q ? distanceKm(p, q) : NaN
  })).filter((km) => Number.isFinite(km))
  return [Math.min(...gaps), Math.max(...gaps)]
}

/** How far a device is registered from the nearest and the farthest other device. */
export function neighbours(device: SessionDevice, devices: SessionDevice[]): {
  nearest: { km: number; name: string } | null
  farthest: { km: number; name: string; place: string | null } | null
} {
  const here = sitePoint(device)
  if (!here) return { nearest: null, farthest: null }
  const others = devices
    .filter((d) => d.device_id !== device.device_id && sitePoint(d))
    .map((d) => ({ km: distanceKm(here, sitePoint(d)!), name: d.device_name || d.device_id, place: d.site!.city || d.site!.name }))
    .sort((a, b) => a.km - b.km)
  if (!others.length) return { nearest: null, farthest: null }
  return { nearest: others[0], farthest: others[others.length - 1] }
}

/** "Collins Owhondah Dr, Port Harcourt" */
export function siteLabel(device: SessionDevice): string | null {
  const site = device.site
  if (!site) return null
  const city = site.city && !(site.name || "").toLowerCase().includes(site.city.toLowerCase()) ? site.city : null
  return [site.name, city].filter(Boolean).join(", ") || null
}

/** What to do about a cause, as an instruction. */
export function nextStepTitle(cause: WhyCause, apart: boolean): string {
  const n = cause.count
  const devices = `${n} device${n === 1 ? "" : "s"}`
  const only = cause.devices[0]?.device_name
  switch (cause.key) {
    case "not_following_peers":
      return apart ? "Confirm the devices were side by side" : `Check why ${n === 1 ? only : devices} don't follow the others`
    case "too_little_data":
      return `Restore power and network on ${n === 1 ? only : devices}`
    case "sensors_disagree":
      return n === 1 ? `Check ${only}'s PM sensors` : `Check the PM sensors on ${devices}`
    case "offset_from_peers":
      return `Check the inlet and calibration on ${n === 1 ? only : devices}`
    case "not_following_reference":
      return "Check placement beside the reference"
    case "reference_slope":
    case "reference_intercept":
    case "far_from_reference":
      return `Recalibrate ${n === 1 ? only : devices} against the reference`
    default:
      return cause.title
  }
}

/** A reason's short line split into its number and its target: "66% of hours, needs 75%". */
export function splitShort(short: string | undefined): { value: string; target: string } {
  if (!short) return { value: "", target: "" }
  const first = short.split("; ")[0]
  const i = first.indexOf(", ")
  return i < 0 ? { value: first, target: "" } : { value: first.slice(0, i), target: first.slice(i + 2) }
}

import { DEMO_GROUPS, DEMO_USER } from "./identity"
import { DAY, HOUR, devicesForGroup, findDevice, findGroup, findSite, noise, seeded, type DemoDevice } from "./fleet"
import type { MockRequest, MockResult, MockRouter } from "./router"

/**
 * Collocation sessions on the mock backend. Results are worked out here from deterministic
 * synthetic readings: each device reads `a + b × reference` plus noise, with a few devices made
 * to fail in the ways the real analysis explains (a split sensor, an offset, data loss).
 */

const SYSTEM = DEMO_GROUPS[0]
const MANAGE = new Set(["SUPER_ADMIN", "SYSTEM_ADMIN", "ADMIN_FULL_ACCESS", "GROUP_MANAGEMENT", "DEVICE_MAINTAIN", "ORG_UPDATE"])

const TARGETS = {
  pollutant: "pm2_5", averaging: "24h", completeness_min_pct: 75,
  reference: { r2_min: 0.7, slope_min: 0.65, slope_max: 1.35, intercept_abs_max: 5, rmse_max: 7, nrmse_max_pct: 30 },
  precision: { sd_max: 5, cv_max_pct: 30 },
  intra_sensor: { r_min: 0.65, relative_error_max: 0.35, within_tolerance_min: 0.7, tolerance_abs: 5, tolerance_rel: 0.2, min_pairs: 10 },
  inter_device: { r2_min: 0.7, relative_bias_max: 0.3 },
  min_data: { valid_days: 7, valid_hours: 72, recommended_days: 30, min_devices_for_precision: 3 },
  warn_margin: 0.1,
}
const OPTIONS = {
  exclude_engine_failing_days: true, sensor_split_abs: 5, sensor_split_rel: 0.7, stuck_hours: 6,
  value_min: 0, value_max: 1000, reference_value_min: -5, reference_value_max: 985,
}

/** Targets with the given ones laid over, one level deep, so a partial `reference` keeps its other limits. */
function mergeTargets(base: typeof TARGETS, over: Record<string, unknown> | null | undefined): typeof TARGETS {
  const out: Record<string, unknown> = JSON.parse(JSON.stringify(base))
  for (const [key, value] of Object.entries(over || {})) {
    out[key] = value && typeof value === "object" && !Array.isArray(value) ? { ...(out[key] as object), ...value } : value
  }
  return out as typeof TARGETS
}

interface RefMonitor {
  _id: string
  name: string
  network: string
  owner: string | null       // group title, or null for a public monitor
  visible: boolean
  latitude: number
  longitude: number
  site: string
}

/** Reference monitors kept apart from DEVICES so the other mocks' counts don't change. */
export const REFERENCE_MONITORS: RefMonitor[] = [
  { _id: "ref-public-1", name: "demo_bam_city", network: "metone", owner: null, visible: true, latitude: 0.3476, longitude: 32.5825, site: "City reference station" },
  { _id: "ref-riverside-1", name: "riverside_bam_1", network: "metone", owner: "riverside_city", visible: false, latitude: 0.3141, longitude: 32.6232, site: "Riverside depot" },
  { _id: "ref-lakeshore-1", name: "lakeshore_bam_1", network: "metone", owner: "lakeshore_university", visible: false, latitude: 0.335, longitude: 32.567, site: "Lakeshore roof" },
]

interface MockMember { device_id: string; joined_at: string; left_at: string | null; is_running: boolean }
interface MockRef { device_id: string; is_primary: boolean; time_offset_hours: number }
interface MockSession {
  id: string
  owner: string
  name: string
  notes: string | null
  status: "draft" | "running" | "completed" | "cancelled"
  start_at: string | null
  end_at: string | null
  ended_at: string | null
  same_location: boolean
  location: { site_id: string | null; latitude: number | null; longitude: number | null; label: string | null } | null
  timezone: string
  targets: typeof TARGETS
  options: typeof OPTIONS
  source: string
  members: MockMember[]
  refs: MockRef[]
  created_at: string
  created_by_name: string
  refresh_expires_at: number | null
  deleted: boolean
}

const iso = (ms: number) => new Date(ms).toISOString()
const hourFloor = (ms: number) => Math.floor(ms / HOUR) * HOUR
const isLowcost = (d: DemoDevice) => (d.category || "lowcost").toLowerCase() !== "bam"

const sessions: MockSession[] = []

function seedSessions() {
  if (sessions.length) return
  const now = Date.now()
  const riverside = devicesForGroup("riverside_city").filter(isLowcost).slice(0, 6)
  const fleet = devicesForGroup(SYSTEM.grp_title).filter(isLowcost)
  const lab = fleet.filter((d) => !riverside.includes(d)).slice(0, 8)
  const base = (over: Partial<MockSession>): MockSession => ({
    id: `col-${sessions.length + 1}`, owner: "riverside_city", name: "Session", notes: null, status: "running",
    start_at: iso(hourFloor(now - 18 * DAY)), end_at: null, ended_at: null, same_location: true,
    location: { site_id: null, latitude: 0.3478, longitude: 32.5823, label: "Beside the city reference station" },
    timezone: "Africa/Kampala", targets: JSON.parse(JSON.stringify(TARGETS)), options: { ...OPTIONS }, source: "session",
    members: [], refs: [], created_at: iso(now - 18 * DAY), created_by_name: DEMO_USER.firstName || "Demo user",
    refresh_expires_at: null, deleted: false, ...over,
  })
  const s1 = base({ name: "Riverside calibration, city station" })
  s1.members = riverside.map((d) => ({ device_id: d._id, joined_at: s1.start_at!, left_at: null, is_running: true }))
  s1.refs = [{ device_id: "ref-public-1", is_primary: true, time_offset_hours: 0 }]
  sessions.push(s1)

  const s2 = base({
    id: "col-2", owner: SYSTEM.grp_title, name: "Lab bench batch 14", status: "completed", source: "inlab_batch",
    start_at: iso(hourFloor(now - 30 * DAY)), end_at: iso(hourFloor(now - 9 * DAY)), ended_at: iso(hourFloor(now - 9 * DAY)),
    location: { site_id: null, latitude: null, longitude: null, label: "Lab bench 2" }, notes: "Moved from an in-lab batch.",
  })
  s2.members = lab.map((d) => ({ device_id: d._id, joined_at: s2.start_at!, left_at: null, is_running: false }))
  sessions.push(s2)

  const s3 = base({ id: "col-3", name: "Depot spare units", status: "draft", start_at: null, same_location: false, location: null })
  s3.members = devicesForGroup("riverside_city").filter(isLowcost).slice(6, 9).map((d) => ({ device_id: d._id, joined_at: iso(now), left_at: null, is_running: false }))
  sessions.push(s3)
}

// ── Access ────────────────────────────────────────────────────────────────────

function ctxOf(request: MockRequest) {
  const group = findGroup(request.query.get("group"))
  if (!group) return { error: { status: 403, body: { success: false, detail: "You are not a member of this organisation." } } }
  const perms = (group.role?.role_permissions || []).map((p: { permission: string }) => p.permission)
  // Any member runs their own organisation's collocations; the fleet-wide system organisation
  // still needs an admin or a device maintainer, as the real API does.
  const isSystem = group === SYSTEM
  return { group, canManage: !isSystem || perms.some((p: string) => MANAGE.has(p)), isSystem }
}

const forbidden = { status: 403, body: { success: false, detail: "Only organisation admins and device maintainers can do this." } }
const notFound = { status: 404, body: { success: false, detail: "Collocation session not found." } }

function ownedDevices(group: { grp_title: string }) {
  return devicesForGroup(group.grp_title).filter(isLowcost)
}

function referenceAccess(group: { grp_title: string }, isSystem: boolean, ref: RefMonitor): "own" | "public" | null {
  if (isSystem || ref.owner === group.grp_title) return "own"
  return ref.visible ? "public" : null
}

function distanceM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000
  const toRad = (x: number) => (x * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
}

// ── Synthetic readings and analysis ──────────────────────────────────────────

const truth = (hour: number) => 28 + 14 * Math.sin((2 * Math.PI * hour) / 24) + 6 * Math.sin((2 * Math.PI * hour) / 131)

interface Behaviour { a: number; b: number; split: boolean; uptime: number }

function behaviour(device: DemoDevice): Behaviour {
  const r = noise(`col:${device._id}`)
  const kind = r < 0.12 ? "split" : r < 0.22 ? "offset" : r < 0.3 ? "lossy" : "good"
  return {
    a: kind === "offset" ? 9 : 1 + 2 * noise(`a:${device._id}`),
    b: kind === "offset" ? 1.5 : 0.95 + 0.25 * noise(`b:${device._id}`),
    split: kind === "split" && device.dualPm,
    uptime: kind === "lossy" || device.health === "offline" ? 0.55 : device.health === "degraded" ? 0.82 : 0.97,
  }
}

function windowOf(s: MockSession, now = Date.now()) {
  if (!s.start_at) return null
  const start = Math.ceil(Date.parse(s.start_at) / HOUR) * HOUR
  const stop = s.ended_at || s.end_at
  const horizon = hourFloor(now - 2 * HOUR)
  const end = Math.min(stop ? hourFloor(Date.parse(stop)) : horizon, horizon)
  return { start, end: Math.max(start, end), hours: Math.max(0, Math.round((Math.max(start, end) - start) / HOUR)) }
}

function deviceHourly(device: DemoDevice, start: number, hours: number) {
  const bh = behaviour(device)
  const rand = seeded(Math.abs(device._id.split("").reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)))
  const values: (number | null)[] = []
  const s1: (number | null)[] = []
  const s2: (number | null)[] = []
  for (let i = 0; i < hours; i++) {
    const h = Math.floor(start / HOUR) + i
    if (rand() > bh.uptime) {
      values.push(null); s1.push(null); s2.push(null)
      continue
    }
    const x = truth(h)
    const one = bh.a + bh.b * x + (rand() - 0.5) * 3
    const two = bh.split ? one * 2.3 + 10 * Math.sin(h) : one + (rand() - 0.5) * 2
    s1.push(round(one)); s2.push(device.dualPm ? round(two) : null)
    values.push(round(device.dualPm && !bh.split ? (one + two) / 2 : one))
  }
  return { values, s1, s2 }
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d

function referenceHourly(start: number, hours: number) {
  return Array.from({ length: hours }, (_, i) => round(truth(Math.floor(start / HOUR) + i)))
}

function ols(x: (number | null)[], y: (number | null)[]) {
  const pts = x.map((v, i) => [v, y[i]]).filter((p): p is [number, number] => p[0] !== null && p[1] !== null)
  const n = pts.length
  if (n < 3) return null
  const mx = pts.reduce((s, p) => s + p[0], 0) / n
  const my = pts.reduce((s, p) => s + p[1], 0) / n
  let sxx = 0, sxy = 0, syy = 0
  for (const [a, b] of pts) { sxx += (a - mx) ** 2; sxy += (a - mx) * (b - my); syy += (b - my) ** 2 }
  if (!sxx) return null
  const slope = sxy / sxx
  const r = syy ? sxy / Math.sqrt(sxx * syy) : 0
  const diffs = pts.map(([a, b]) => b - a)
  const rmse = Math.sqrt(diffs.reduce((s, d) => s + d * d, 0) / n)
  return {
    n, slope: round(slope, 4), intercept: round(my - slope * mx, 4), r: round(r, 4), r2: round(r * r, 4),
    rmse: round(rmse, 4), nrmse_pct: round((100 * rmse) / mx, 4), mae: round(diffs.reduce((s, d) => s + Math.abs(d), 0) / n, 4),
    bias: round(diffs.reduce((s, d) => s + d, 0) / n, 4),
  }
}

const daily = (values: (number | null)[]) => {
  const out: (number | null)[] = []
  for (let i = 0; i + 24 <= values.length; i += 24) {
    const day = values.slice(i, i + 24).filter((v): v is number => v !== null)
    out.push(day.length >= 18 ? round(day.reduce((s, v) => s + v, 0) / day.length) : null)
  }
  return out
}

function median(values: number[]) {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function reason(code: string, group: string, status: string, message: string, metric: string | null = null, value: unknown = null, limit: unknown = null) {
  return { code, group, metric, value, limit, status, message }
}

function finding(code: string, title: string, device: string, confidence: number, evidence: string[], action: string, category: string) {
  return {
    cause_code: code, title, component_name: device, affected_components: [device], category,
    confidence_percentage: confidence, severity: confidence >= 80 ? "HIGH" : confidence >= 50 ? "MEDIUM" : "LOW",
    supporting_evidence: evidence.map((e, i) => ({ evidence: e, contribution: round(0.6 - i * 0.2, 2) })),
    refuting_evidence: [], recommended_action: action,
  }
}

function analyse(s: MockSession) {
  const t = s.targets
  const win = windowOf(s)
  const devices = s.members.map((m) => findDevice(m.device_id)).filter((d): d is DemoDevice => Boolean(d))
  const ref = s.refs.find((r) => r.is_primary) || s.refs[0]
  if (!win || !win.hours) return { win, devices, ref, hourly: new Map<string, ReturnType<typeof deviceHourly>>(), refValues: null as (number | null)[] | null, results: [], summary: null }
  const hourly = new Map(devices.map((d) => [d._id, deviceHourly(d, win.start, win.hours)]))
  const refValues = ref ? referenceHourly(win.start, win.hours) : null
  const peers = s.same_location && devices.length >= t.min_data.min_devices_for_precision
  const results = devices.map((d) => {
    const h = hourly.get(d._id)!
    const valid = h.values.filter((v) => v !== null).length
    const completeness = { elapsed_hours: win.hours, valid_hours: valid, excluded_hours: 0, pct: round((100 * valid) / win.hours), valid_days: daily(h.values).filter((v) => v !== null).length }
    const reasons: ReturnType<typeof reason>[] = []
    const minPct = t.completeness_min_pct
    reasons.push(completeness.pct < minPct ? reason("completeness", "completeness", "fail", `Data completeness ${completeness.pct}% is below the target of ${minPct}%.`, "pct", completeness.pct, minPct)
      : reason("completeness", "completeness", completeness.pct < minPct + minPct * t.warn_margin ? "warn" : "pass", `Data completeness ${completeness.pct}% meets the target of ${minPct}%.`, "pct", completeness.pct, minPct))
    let intra = null
    if (d.dualPm) {
      const fit = ols(h.s1, h.s2)
      const pairs = h.s1.map((a, i) => [a, h.s2[i]]).filter((p): p is [number, number] => p[0] !== null && p[1] !== null)
      const mae = pairs.reduce((s, [a, b]) => s + Math.abs(a - b), 0) / Math.max(1, pairs.length)
      const level = pairs.reduce((s, [a, b]) => s + (a + b) / 2, 0) / Math.max(1, pairs.length)
      const within = pairs.filter(([a, b]) => Math.abs(a - b) <= Math.max(t.intra_sensor.tolerance_abs, t.intra_sensor.tolerance_rel * Math.abs((a + b) / 2))).length / Math.max(1, pairs.length)
      intra = { paired_count: pairs.length, correlation: fit?.r ?? null, mean_abs_error: round(mae), p95_abs_error: null, bias: null, relative_error: round(mae / Math.max(1, level), 4), within_tolerance_rate: round(within, 4) }
      const { r_min: rMin, relative_error_max: errMax } = t.intra_sensor
      const rOk = (intra.correlation ?? 0) >= rMin
      const errOk = intra.relative_error <= errMax
      reasons.push(reason("intra_sensor_r", "intra_sensor", rOk ? "pass" : "fail", `Sensor 1 vs sensor 2 correlation ${intra.correlation} ${rOk ? "meets" : "is below"} the target of ${rMin}.`, "correlation", intra.correlation, rMin))
      reasons.push(reason("intra_sensor_error", "intra_sensor", errOk ? "pass" : "fail", `Sensor 1 vs sensor 2 relative error ${intra.relative_error} ${errOk ? "is within" : "is above"} the limit of ${errMax}.`, "relative_error", intra.relative_error, errMax))
    }
    let peer = null
    if (peers) {
      const others = devices.filter((o) => o !== d).map((o) => hourly.get(o._id)!.values)
      const med = h.values.map((_, i) => median(others.map((v) => v[i]).filter((v): v is number => v !== null)))
      const fit = ols(med, h.values)
      const medValues = med.filter((v): v is number => v !== null)
      const meanPeer = medValues.reduce((sum, v) => sum + v, 0) / Math.max(1, medValues.length)
      const relBias = fit ? round(fit.bias / Math.max(1, meanPeer), 4) : null
      peer = fit ? { n: fit.n, slope: fit.slope, intercept: fit.intercept, r2: fit.r2, mae: fit.mae, bias: fit.bias, relative_bias: relBias, within_tolerance_rate: null } : null
      if (peer) {
        const { r2_min: r2Min, relative_bias_max: biasMax } = t.inter_device
        reasons.push(reason("inter_device_r2", "inter_device", (peer.r2 ?? 0) >= r2Min ? "pass" : "fail", `R² against the other devices ${peer.r2}.`, "r2", peer.r2, r2Min))
        reasons.push(reason("inter_device_bias", "inter_device", Math.abs(peer.relative_bias ?? 0) <= biasMax ? "pass" : "fail", `Offset from the other devices ${round(Math.abs(peer.relative_bias ?? 0) * 100, 0)}% of their level.`, "relative_bias", Math.abs(peer.relative_bias ?? 0), biasMax))
      }
    }
    let reference = null
    let correction = null
    if (refValues) {
      const dayFit = ols(daily(refValues), daily(h.values))
      const hourFit = ols(refValues, h.values)
      reference = dayFit ? { averaging: "24h", ...dayFit } : { averaging: "24h", n: 0 }
      correction = hourFit && hourFit.slope > 0.05 ? { a: hourFit.intercept, b: hourFit.slope, r2: hourFit.r2, n: hourFit.n, formula: "corrected = (raw - a) / b" } : null
      const tr = t.reference
      const { valid_days: needDays, recommended_days: wantDays } = t.min_data
      if (dayFit && dayFit.n >= needDays) {
        const st = (ok: boolean) => (s.same_location ? (ok ? "pass" : "fail") : "info")
        reasons.push(reason("reference_r2", "reference", st(dayFit.r2 >= tr.r2_min), `R² against the reference ${dayFit.r2}.`, "r2", dayFit.r2, tr.r2_min))
        reasons.push(reason("reference_slope", "reference", st(dayFit.slope >= tr.slope_min && dayFit.slope <= tr.slope_max), `Slope ${dayFit.slope} against ${tr.slope_min} to ${tr.slope_max}.`, "slope", dayFit.slope, [tr.slope_min, tr.slope_max]))
        reasons.push(reason("reference_intercept", "reference", st(Math.abs(dayFit.intercept) <= tr.intercept_abs_max), `Intercept size ${round(Math.abs(dayFit.intercept))} µg/m³ against a limit of ${tr.intercept_abs_max}.`, "intercept", Math.abs(dayFit.intercept), tr.intercept_abs_max))
        reasons.push(reason("reference_error", "reference", st(dayFit.rmse <= tr.rmse_max || dayFit.nrmse_pct <= tr.nrmse_max_pct), `Error against the reference: RMSE ${dayFit.rmse} µg/m³, NRMSE ${dayFit.nrmse_pct}%.`, "rmse", dayFit.rmse, tr.rmse_max))
        if (dayFit.n < wantDays && s.same_location) reasons.push(reason("provisional", "reference", "warn", `Only ${dayFit.n} valid days with the reference; ${wantDays} are recommended.`, "n", dayFit.n, wantDays))
      } else {
        reasons.push(reason("reference", "reference", s.same_location ? "na" : "info", `${dayFit?.n ?? 0} valid days with the reference; ${needDays} are needed.`, "r2"))
      }
    }
    const statuses = reasons.map((r) => r.status)
    const verdict = statuses.includes("fail") ? "fail" : statuses.includes("na") ? "insufficient_data" : statuses.includes("warn") ? "warn" : "pass"
    const findings = []
    const bh = behaviour(d)
    if (bh.split) findings.push(finding(`COLLOCATION_SENSOR_FAULT:${d.name}`, `${d.name} (sensor) fault: sensor 2 reads unlike the other devices`, d.name, 82, ["Sensor 1 and sensor 2 disagree on most hours.", "Sensor 2 is far from the other devices; sensor 1 is close."], `Clean or replace PM sensor 2 on ${d.name}, then collocate it again.`, "HARDWARE_FAILURE"))
    if (bh.b > 1.4 && peer) findings.push(finding(`COLLOCATION_PEER_OFFSET:${d.name}`, `${d.name} (calibration) offset: reads ${round(Math.abs(peer.relative_bias ?? 0) * 100, 0)}% above the other devices`, d.name, 74, ["It reads well above the other devices while following their ups and downs.", "Its two sensors agree with each other, so both carry the same offset."], `Check ${d.name}'s inlet and flow, then apply the suggested correction or recalibrate it.`, "CALIBRATION"))
    if (completeness.pct < minPct) findings.push(finding(`COLLOCATION_DATA_LOSS:${d.name}`, `${d.name} (connectivity) gaps left data for ${completeness.pct}% of hours`, d.name, 64, [`It reported in ${valid} of ${win.hours} hours.`], `Check ${d.name}'s network signal, SIM and data plan.`, "CONNECTIVITY"))
    const days = Array.from({ length: Math.min(Math.ceil(win.hours / 24), 45) }, (_, i) => {
      const date = new Date(win.start + i * DAY).toISOString().slice(0, 10)
      const score = Math.round(Math.max(20, Math.min(100, (bh.split ? 55 : 92) + (noise(`${d._id}:${date}`) - 0.5) * 20 - (bh.uptime < 0.8 ? 25 : 0))))
      const state = score >= 85 ? "HEALTHY" : score >= 70 ? "DEGRADING" : score >= 50 ? "SUSPICIOUS" : "LIKELY_FAILURE"
      return { date, score, state, top_cause_code: score < 70 ? (bh.split ? "SENSOR_DISAGREEMENT:pm_sensor_primary" : "COMPONENT_FAULT:device_modem") : null, max_severity: score < 70 ? "HIGH" : null, headline: null, issue_codes: [], class: bh.split && score < 60 ? "sensor_fault" : bh.uptime < 0.8 && score < 70 ? "data_loss" : "ok", excluded: bh.split && score < 60 }
    })
    const diagnosis = { days, days_diagnosed: days.length, days_excluded: days.filter((x) => x.excluded).length, sensor_fault_days: days.filter((x) => x.class === "sensor_fault").length, data_loss_days: days.filter((x) => x.class === "data_loss").length, worst_state: days.reduce((w, x) => (x.score < (w?.score ?? 101) ? x : w), null as any)?.state ?? null, worst_score: Math.min(...days.map((x) => x.score)), latest_top_diagnosis: null, top_causes: [] }
    return { device: d, verdict, reasons, findings, diagnosis, metrics: { completeness, intra, peer, reference, correction, reference_lag: null, suspect_sensor: bh.split ? { sensor: 2, against: "other devices", mae_suspect: 18.4, mae_other: 1.6 } : null } }
  })
  const counts = { pass: 0, warn: 0, fail: 0, insufficient_data: 0 } as Record<string, number>
  results.forEach((r) => counts[r.verdict]++)
  let precision = null
  if (peers) {
    const dailyValues = devices.map((d) => daily(hourly.get(d._id)!.values))
    const nDays = dailyValues[0]?.length || 0
    const required = Math.max(t.min_data.min_devices_for_precision, Math.ceil(0.75 * devices.length))
    let dev2 = 0, count = 0, means: number[] = []
    for (let k = 0; k < nDays; k++) {
      const vals = dailyValues.map((v) => v[k]).filter((v): v is number => v !== null)
      if (vals.length < required) continue
      const m = vals.reduce((s, v) => s + v, 0) / vals.length
      means.push(m)
      vals.forEach((v) => { dev2 += (v - m) ** 2; count++ })
    }
    if (means.length) {
      const sd = Math.sqrt(dev2 / Math.max(1, count - 1))
      const grand = means.reduce((s, v) => s + v, 0) / means.length
      precision = { sd: round(sd, 3), cv_pct: round((100 * sd) / grand, 2), n_points: means.length, n_devices: devices.length, devices_required: required, mean_level: round(grand), averaging: "24h" }
    }
  }
  const precisionStatus = precision ? ((precision.sd <= t.precision.sd_max || precision.cv_pct <= t.precision.cv_max_pct) ? "pass" : "fail") : peers ? "na" : null
  const total = results.length
  const verdict = precisionStatus === "fail" || (total && counts.fail / total >= 0.25) ? "fail"
    : !total || counts.insufficient_data === total || precisionStatus === "na" ? "insufficient_data"
    : counts.fail || counts.warn || counts.insufficient_data ? "warn" : "pass"
  const fits = results.map((r) => r.metrics.correction).filter(Boolean) as { a: number; b: number }[]
  const summary = {
    verdict, counts, precision, precisionStatus,
    group_correction: fits.length ? { a: median(fits.map((f) => f.a)), b: median(fits.map((f) => f.b)), devices: fits.length, formula: "corrected = (raw - a) / b" } : null,
    median_valid_days: median(results.map((r) => r.metrics.completeness.valid_days)),
  }
  return { win, devices, ref, hourly, refValues, results, summary }
}

// ── Response shapes ──────────────────────────────────────────────────────────

function refInfo(s: MockSession, group: { grp_title: string }, isSystem: boolean) {
  return s.refs.map((r) => {
    const m = REFERENCE_MONITORS.find((x) => x._id === r.device_id)!
    const site = findSite(s.location?.site_id)
    const origin = s.location?.latitude != null && s.location?.longitude != null
      ? { latitude: s.location.latitude, longitude: s.location.longitude }
      : site ? { latitude: site.latitude, longitude: site.longitude } : null
    return {
      device_id: m._id, device_name: m.name, network: m.network, access: referenceAccess(group, isSystem, m) || "public",
      is_primary: r.is_primary, distance_m: origin ? distanceM(origin.latitude, origin.longitude, m.latitude, m.longitude) : null,
      time_offset_hours: r.time_offset_hours, eligible: Boolean(referenceAccess(group, isSystem, m)),
    }
  })
}

function listItem(s: MockSession, group: { grp_title: string }, isSystem: boolean, analysis = analyse(s)) {
  const refs = refInfo(s, group, isSystem)
  const primary = refs.find((r) => r.is_primary) || refs[0]
  return {
    id: s.id, name: s.name, status: s.status, start_at: s.start_at, end_at: s.end_at, ended_at: s.ended_at,
    same_location: s.same_location, location: s.location, device_count: new Set(s.members.map((m) => m.device_id)).size,
    reference: primary ? { device_id: primary.device_id, device_name: primary.device_name, access: primary.access, distance_m: primary.distance_m } : null,
    session_verdict: analysis.summary?.verdict ?? null,
    verdict_counts: analysis.summary?.counts ?? { pass: 0, warn: 0, fail: 0, insufficient_data: 0 },
    provisional: s.status !== "completed" || (Boolean(s.refs.length) && (analysis.summary?.median_valid_days ?? 0) < 30),
    elapsed_hours: analysis.win?.hours ?? 0, last_computed_at: analysis.summary ? iso(hourFloor(Date.now())) : null,
    source: s.source, created_by_name: s.created_by_name, created_at: s.created_at,
  }
}

function detail(s: MockSession, ctx: { group: { grp_title: string }; canManage: boolean; isSystem: boolean }) {
  const analysis = analyse(s)
  const byId = new Map(analysis.results.map((r) => [r.device._id, r]))
  const devices = s.members.map((m) => {
    const d = findDevice(m.device_id)!
    const r = byId.get(d._id)
    return {
      device_id: d._id, device_name: d.name, category: d.category, network_id: d.network, sensor_layout: d.dualPm ? "dual" : "single",
      firmware_version: "v2.4.1", joined_at: m.joined_at, left_at: m.left_at, is_active: !m.left_at,
      result: r ? { verdict: r.verdict, reasons: r.reasons, ...r.metrics, diagnosis: { days_diagnosed: r.diagnosis.days_diagnosed, days_excluded: r.diagnosis.days_excluded, worst_state: r.diagnosis.worst_state, worst_score: r.diagnosis.worst_score, latest_top_diagnosis: null }, findings: r.findings } : null,
    }
  })
  const order: Record<string, number> = { fail: 0, warn: 1, insufficient_data: 2, pass: 3 }
  devices.sort((a, b) => (order[a.result?.verdict ?? ""] ?? 4) - (order[b.result?.verdict ?? ""] ?? 4) || a.device_name.localeCompare(b.device_name))
  const ids = devices.map((d) => d.device_id).slice(0, 60)
  const sum = analysis.summary
  return {
    ...listItem(s, ctx.group, ctx.isSystem, analysis),
    notes: s.notes, timezone: s.timezone, targets: s.targets, options: s.options, permissions: { can_manage: ctx.canManage },
    refresh: { state: "idle", available_at: s.refresh_expires_at && s.refresh_expires_at > Date.now() ? iso(s.refresh_expires_at) : null, error: null },
    references: refInfo(s, ctx.group, ctx.isSystem), devices,
    result: sum ? {
      verdict: sum.verdict, is_final: s.status === "completed", computed_at: iso(hourFloor(Date.now())), engine_version: "collocation-1.0.0",
      window: { start: iso(analysis.win!.start), end: iso(analysis.win!.end), horizon: iso(analysis.win!.end) },
      precision: sum.precision, precision_status: sum.precisionStatus, session_reasons: [],
      reference_health: analysis.ref ? { device_id: analysis.ref.device_id, health: { pct: 96.5, status_fault_rate: 0.01 }, reliable: true, best_lag_hours: 0, configured_offset_hours: analysis.ref.time_offset_hours } : null,
      group_correction: sum.group_correction, median_valid_days: sum.median_valid_days,
      pairwise: s.same_location ? pairwise(ids, analysis.hourly) : null,
      findings: [], data_notes: s.source === "inlab_batch" ? ["Hourly data before the last 30 days is no longer available."] : [],
    } : null,
  }
}

function pairwise(ids: string[], hourly: Map<string, { values: (number | null)[] }>) {
  const r = ids.map((a) => ids.map((b) => (a === b ? 1 : ols(hourly.get(a)!.values, hourly.get(b)!.values)?.r ?? null)))
  return { device_ids: ids, r, n: ids.map(() => ids.map(() => 0)), truncated: false }
}

// ── Routes ────────────────────────────────────────────────────────────────────

const ok = (body: Record<string, unknown>, status = 200): MockResult => ({ status, body: { success: true, message: "OK", ...body } })

function sessionFor(request: MockRequest, ctx: { group: { grp_title: string }; isSystem: boolean }) {
  seedSessions()
  const s = sessions.find((x) => x.id === request.params.id && !x.deleted)
  return s && (s.owner === ctx.group.grp_title || (ctx.isSystem && s.owner === SYSTEM.grp_title)) ? s : null
}

function busyOf(deviceId: string, except?: string) {
  return sessions.find((s) => !s.deleted && s.id !== except && s.members.some((m) => m.device_id === deviceId && m.is_running))
}

export function registerCollocationRoutes(api: MockRouter) {
  api.get("/collocation/targets/defaults", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    return ok({ targets: TARGETS, options: OPTIONS })
  })

  api.get("/collocation/reference-monitors", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    const q = request.query
    const lat = q.get("latitude") ? Number(q.get("latitude")) : null
    const lon = q.get("longitude") ? Number(q.get("longitude")) : null
    const ids = (q.get("device_ids") || "").split(",").filter(Boolean)
    const chosen = ids.map((id) => findDevice(id)).filter((d): d is DemoDevice => Boolean(d))
    let origin: { latitude: number; longitude: number; source: string } | null = null
    const site = findSite(q.get("site_id"))
    if (lat !== null && lon !== null) origin = { latitude: lat, longitude: lon, source: "point" }
    else if (site) origin = { latitude: site.latitude, longitude: site.longitude, source: "site" }
    else if (chosen.length) origin = { latitude: chosen.reduce((s, d) => s + d.latitude, 0) / chosen.length, longitude: chosen.reduce((s, d) => s + d.longitude, 0) / chosen.length, source: "devices" }
    const radius = Number(q.get("radius_km") || 10)
    const monitors = REFERENCE_MONITORS.map((m) => ({ m, access: referenceAccess(ctx.group, ctx.isSystem, m) }))
      .filter((x) => x.access)
      .map(({ m, access }) => ({
        device_id: m._id, device_name: m.name, network: m.network, access,
        site: { id: `site-${m._id}`, name: m.site, latitude: m.latitude, longitude: m.longitude },
        distance_m: origin ? distanceM(origin.latitude, origin.longitude, m.latitude, m.longitude) : null,
        default_time_offset_hours: 0, last_reading_at: iso(hourFloor(Date.now() - 2 * HOUR)), completeness_7d: 96.4, status_ok_rate_7d: null,
      }))
      .filter((m) => q.get("scope") === "all" || m.distance_m === null || m.distance_m <= radius * 1000)
      .sort((a, b) => (a.distance_m ?? 0) - (b.distance_m ?? 0))
    return ok({ origin, radius_km: radius, scope: q.get("scope") || "near", with_data: q.get("with_data") === "true", monitors })
  })

  api.get("/collocation/sessions/candidates", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    seedSessions()
    const q = request.query
    const search = (q.get("search") || "").toLowerCase()
    const except = q.get("session_id") || undefined
    const all = ownedDevices(ctx.group).filter((d) => !search || d.name.toLowerCase().includes(search))
    const skip = Number(q.get("skip") || 0)
    const limit = Number(q.get("limit") || 50)
    const devices = all.slice(skip, skip + limit).map((d) => {
      const busy = busyOf(d._id, except)
      return {
        device_id: d._id, device_name: d.name, category: d.category, network_id: d.network, sensor_layout: d.dualPm ? "dual" : "single",
        site: d.site ? { id: d.site._id, name: d.site.name, latitude: d.latitude, longitude: d.longitude } : null,
        busy: busy ? (busy.owner === ctx.group.grp_title ? { session_id: busy.id, session_name: busy.name } : { other_organisation: true }) : null,
      }
    })
    return ok({ devices, meta: { total: all.length, skip, limit } })
  })

  api.get("/collocation/sessions", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    seedSessions()
    const statuses = (request.query.get("status") || "").split(",").filter(Boolean)
    const search = (request.query.get("search") || "").toLowerCase()
    const mine = sessions.filter((s) => !s.deleted && s.owner === ctx.group.grp_title)
      .filter((s) => !statuses.length || statuses.includes(s.status))
      .filter((s) => !search || s.name.toLowerCase().includes(search))
    const skip = Number(request.query.get("skip") || 0)
    const limit = Number(request.query.get("limit") || 20)
    return ok({ sessions: mine.slice(skip, skip + limit).map((s) => listItem(s, ctx.group, ctx.isSystem)), meta: { total: mine.length, skip, limit } })
  })

  api.post("/collocation/sessions", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    if (!ctx.canManage) return forbidden
    seedSessions()
    const body = request.body || {}
    const name = String(body.name || "").trim()
    if (!name) return { status: 422, body: { success: false, detail: "Give the session a name." } }
    if (sessions.some((s) => !s.deleted && s.owner === ctx.group.grp_title && s.name.toLowerCase() === name.toLowerCase()))
      return { status: 409, body: { success: false, detail: `A collocation session named '${name}' already exists.` } }
    const owned = ownedDevices(ctx.group)
    const ids: string[] = body.all_devices ? owned.map((d) => d._id) : body.device_ids || []
    const notOwned = ids.filter((id) => !owned.some((d) => d._id === id))
    if (notOwned.length) return { status: 422, body: { success: false, detail: { message: "These devices don't belong to this organisation.", not_in_organisation: notOwned } } }
    const refIds: string[] = body.reference_device_ids || []
    const unavailable = refIds.filter((id) => { const m = REFERENCE_MONITORS.find((x) => x._id === id); return !m || !referenceAccess(ctx.group, ctx.isSystem, m) })
    if (unavailable.length) return { status: 422, body: { success: false, detail: { message: "These reference monitors aren't available to this organisation.", not_available: unavailable } } }
    const running = body.start_now !== false
    const pastPeriod = running && body.end_at && Date.parse(body.end_at) <= Date.now()
    const busy = running && !pastPeriod ? ids.map((id) => ({ id, s: busyOf(id) })).filter((x) => x.s) : []
    if (busy.length && !body.skip_busy)
      return { status: 409, body: { success: false, detail: { message: "Some devices are already running in another collocation session.", busy: busy.map((b) => ({ device_id: b.id, session_id: b.s!.id, session_name: b.s!.name })) } } }
    const start = body.start_at || (running ? iso(Date.now()) : null)
    // A period that has already ended is analysed and completed straight away.
    const ended = running && body.end_at && Date.parse(body.end_at) <= Date.now()
    const s: MockSession = {
      id: `col-${Date.now().toString(36)}`, owner: ctx.group.grp_title, name, notes: body.notes || null,
      status: ended ? "completed" : running ? "running" : "draft", start_at: start, end_at: body.end_at || null, ended_at: ended ? body.end_at : null,
      same_location: body.same_location !== false, location: body.location ? { site_id: body.location.site_id ?? null, latitude: body.location.latitude ?? null, longitude: body.location.longitude ?? null, label: body.location.label ?? null } : null,
      timezone: body.timezone || "Africa/Kampala", targets: mergeTargets(TARGETS, body.targets), options: { ...OPTIONS, ...(body.options || {}) },
      source: "session", members: ids.filter((id) => !busy.some((b) => b.id === id)).map((id) => ({ device_id: id, joined_at: start || iso(Date.now()), left_at: null, is_running: running && !ended })),
      refs: refIds.map((id, i) => ({ device_id: id, is_primary: (body.primary_reference_id || refIds[0]) === id || (!body.primary_reference_id && i === 0), time_offset_hours: body.reference_time_offsets?.[id] ?? 0 })),
      created_at: iso(Date.now()), created_by_name: DEMO_USER.firstName || "Demo user", refresh_expires_at: null, deleted: false,
    }
    sessions.unshift(s)
    return ok({ session: detail(s, ctx) }, 201)
  })

  api.get("/collocation/sessions/:id", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    const s = sessionFor(request, ctx)
    return s ? ok({ session: detail(s, ctx) }) : notFound
  })

  api.patch("/collocation/sessions/:id", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    if (!ctx.canManage) return forbidden
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    const body = request.body || {}
    if (["completed", "cancelled"].includes(s.status) && Object.keys(body).some((k) => !["name", "notes"].includes(k)))
      return { status: 409, body: { success: false, detail: "A finished session can only be renamed or have its notes changed." } }
    if (body.name) s.name = String(body.name).trim()
    if ("notes" in body) s.notes = body.notes
    if (body.end_at) s.end_at = body.end_at
    if (body.clear_end_at) s.end_at = null
    if ("same_location" in body) s.same_location = Boolean(body.same_location)
    if (body.targets) s.targets = mergeTargets(s.targets, body.targets)
    if (body.options) s.options = { ...s.options, ...body.options }
    for (const id of body.remove_device_ids || []) {
      const m = s.members.find((x) => x.device_id === id && !x.left_at)
      if (m) { m.left_at = iso(Date.now()); m.is_running = false }
    }
    for (const id of body.add_device_ids || []) {
      if (!s.members.some((x) => x.device_id === id && !x.left_at)) s.members.push({ device_id: id, joined_at: iso(Date.now()), left_at: null, is_running: s.status === "running" })
    }
    if (body.reference_device_ids) s.refs = body.reference_device_ids.map((id: string, i: number) => ({ device_id: id, is_primary: (body.primary_reference_id || body.reference_device_ids[0]) === id || i === 0 && !body.primary_reference_id, time_offset_hours: body.reference_time_offsets?.[id] ?? 0 }))
    return ok({ session: detail(s, ctx) })
  })

  const transition = (to: "running" | "completed" | "cancelled") => (request: MockRequest): MockResult => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    if (!ctx.canManage) return forbidden
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    const allowed = to === "running" ? s.status === "draft" : to === "completed" ? s.status === "running" : ["draft", "running"].includes(s.status)
    if (!allowed) return { status: 409, body: { success: false, detail: "This session can't do that now." } }
    if (to === "running") {
      // Starting reserves the devices, so the busy rule applies as it does on create.
      const busy = s.members.filter((m) => !m.left_at).map((m) => ({ id: m.device_id, s: busyOf(m.device_id, s.id) })).filter((x) => x.s)
      if (busy.length && !request.body?.skip_busy)
        return { status: 409, body: { success: false, detail: { message: "Some devices are already running in another collocation session.", busy: busy.map((b) => ({ device_id: b.id, session_id: b.s!.id, session_name: b.s!.name })) } } }
      s.members = s.members.filter((m) => m.left_at || !busy.some((b) => b.id === m.device_id))
    }
    s.status = to
    if (to === "running") {
      s.start_at = s.start_at || iso(Date.now())
      // A member that already left keeps the period it was in.
      s.members.forEach((m) => { m.is_running = !m.left_at; if (!m.left_at) m.joined_at = s.start_at! })
    } else {
      s.ended_at = iso(Date.now())
      s.members.forEach((m) => { m.is_running = false })
    }
    return ok({ session: detail(s, ctx) }, to === "completed" ? 202 : 200)
  }
  api.post("/collocation/sessions/:id/start", transition("running"))
  api.post("/collocation/sessions/:id/complete", transition("completed"))
  api.post("/collocation/sessions/:id/cancel", transition("cancelled"))

  api.delete("/collocation/sessions/:id", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    if (!ctx.canManage) return forbidden
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    s.deleted = true
    s.members.forEach((m) => { m.is_running = false })
    return ok({ message: "Collocation session deleted" })
  })

  api.post("/collocation/sessions/:id/refresh", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    if (s.refresh_expires_at && s.refresh_expires_at > Date.now()) {
      const wait = Math.ceil((s.refresh_expires_at - Date.now()) / 1000)
      return { status: 429, headers: { "Retry-After": String(wait) }, body: { success: false, message: `This session was refreshed recently. Try again in ${wait} seconds.`, retry_after: wait } }
    }
    s.refresh_expires_at = Date.now() + 10 * 60 * 1000
    return ok({ message: "Refreshing the session's results", readings_refreshing: 0 }, 202)
  })

  api.get("/collocation/sessions/:id/series", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    const a = analyse(s)
    const averaging = request.query.get("averaging") === "24h" ? "24h" : "1h"
    if (!a.win || !a.win.hours) return ok({ series: { averaging, timezone: s.timezone, times: [], reference: null, peer_median: [], devices: [], truncated: false } })
    const wanted = (request.query.get("device_ids") || "").split(",").filter(Boolean)
    const max = Number(request.query.get("max_devices") || 20)
    const order: Record<string, number> = { fail: 0, warn: 1, insufficient_data: 2, pass: 3 }
    const ranked = [...a.results].sort((x, y) => order[x.verdict] - order[y.verdict]).map((r) => r.device)
    const chosen = (wanted.length ? ranked.filter((d) => wanted.includes(d._id)) : ranked).slice(0, max)
    const times = averaging === "24h"
      ? Array.from({ length: Math.floor(a.win.hours / 24) }, (_, i) => new Date(a.win!.start + i * DAY).toISOString().slice(0, 10))
      : Array.from({ length: a.win.hours }, (_, i) => iso(a.win!.start + i * HOUR))
    const pick = (v: (number | null)[]) => (averaging === "24h" ? daily(v) : v)
    const all = a.devices.map((d) => pick(a.hourly.get(d._id)!.values))
    const peer = times.map((_, i) => median(all.map((v) => v[i]).filter((v): v is number => v !== null)))
    const fields = (request.query.get("fields") || "value").split(",")
    return ok({
      series: {
        averaging, timezone: s.timezone, times, truncated: (wanted.length ? wanted.length : a.devices.length) > max,
        reference: a.refValues && a.ref ? { device_id: a.ref.device_id, values: pick(a.refValues) } : null,
        peer_median: peer,
        devices: chosen.map((d) => {
          const h = a.hourly.get(d._id)!
          const entry: Record<string, unknown> = { device_id: d._id, device_name: d.name, values: pick(h.values) }
          if (averaging === "1h" && fields.includes("s1")) entry.s1 = h.s1
          if (averaging === "1h" && fields.includes("s2")) entry.s2 = h.s2
          return entry
        }),
      },
    })
  })

  api.get("/collocation/sessions/:id/diagnosis", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    const a = analyse(s)
    return ok({
      devices: a.results.map((r) => ({ device_id: r.device._id, device_name: r.device.name, verdict: r.verdict, diagnosis: r.diagnosis, findings: r.findings })),
      findings: [], exclude_engine_failing_days: s.options.exclude_engine_failing_days,
    })
  })

  api.get("/collocation/sessions/:id/report", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    const a = analyse(s)
    const times = a.win && a.win.hours ? Array.from({ length: Math.floor(a.win.hours / 24) }, (_, i) => new Date(a.win!.start + i * DAY).toISOString().slice(0, 10)) : []
    return ok({
      report: {
        ...detail(s, ctx),
        series_24h: {
          averaging: "24h", timezone: s.timezone, times, truncated: false,
          reference: a.refValues && a.ref ? { device_id: a.ref.device_id, values: daily(a.refValues) } : null,
          // No analysed hours yet (a session started within the last two hours, say): no device series.
          peer_median: [], devices: a.devices.flatMap((d) => {
            const h = a.hourly.get(d._id)
            return h ? [{ device_id: d._id, device_name: d.name, values: daily(h.values) }] : []
          }),
        },
      },
    })
  })

  api.get("/collocation/sessions/:id/export.csv", (request) => {
    const ctx = ctxOf(request)
    if ("error" in ctx) return ctx.error!
    const s = sessionFor(request, ctx)
    if (!s) return notFound
    const a = analyse(s)
    const lines = ["hour_start_utc,device_id,device_name,role,pm2_5_sensor1,pm2_5_sensor2,pm2_5,valid,flags"]
    if (a.win) {
      for (const d of a.devices) {
        const h = a.hourly.get(d._id)
        if (!h) continue
        h.values.forEach((v, i) => lines.push([iso(a.win!.start + i * HOUR), d._id, d.name, "member", h.s1[i] ?? "", h.s2[i] ?? "", v ?? "", v !== null, ""].join(",")))
      }
    }
    return new Response(lines.join("\n") + "\n", { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${s.name.replace(/\W+/g, "_")}_hourly.csv"` } })
  })
}

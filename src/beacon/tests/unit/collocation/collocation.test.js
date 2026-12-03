import test from "node:test"
import assert from "node:assert/strict"
import "../test-env.mjs"

import { beaconConfig } from "@/beacon.config"
import { getDeviceNavSections } from "@/components/dashboard/nav-config"
import {
  CHECKS,
  applicableChecks,
  beside,
  calendarDate,
  checkCell,
  clusterGap,
  deviceDayRows,
  distanceLabel,
  fmt,
  fromLocalInputValue,
  isStale,
  kmLabel,
  matrixColor,
  neighbours,
  nextStepTitle,
  pct,
  reasonTitle,
  reasonsByGroup,
  seriesToRows,
  seriesToScatter,
  sessionChecks,
  sessionPeriod,
  sessionWhy,
  shortNames,
  siteClusters,
  siteLabel,
  splitShort,
  toLocalInputValue,
  validateWizard,
  verdictMeta,
  verdictReasons,
} from "@/lib/collocation"
import { handleMockRequest } from "@/lib/mock"
import { DEMO_GROUPS } from "@/lib/mock/identity"
import { ROUTES, getNavigationAccess, getPageTitle, isAdminRoute, isRouteAccessible } from "@/lib/navigation"
import { CollocationApiError, parseError } from "@/services/collocation.service"

const system = beaconConfig.auth.systemGroupSlug
const accessFor = (activeGroup, { admin = false, permissions = [] } = {}) =>
  getNavigationAccess({
    activeGroup,
    isActiveGroupAdmin: admin,
    hasPermission: (p) => permissions.includes(p),
    hasAnyPermission: (ps) => ps.some((p) => permissions.includes(p)),
  })

// ── Helpers ──────────────────────────────────────────────────────────────────

test("verdict labels", () => {
  assert.equal(verdictMeta("fail").label, "Fail")
  assert.equal(verdictMeta("insufficient_data").tone, "muted")
  assert.equal(verdictMeta(null).label, "Not judged yet")
})

test("what a session will be judged on", () => {
  const all = applicableChecks({ sameLocation: true, hasReference: true, deviceCount: 4, anyDualSensor: true })
  assert.ok(all.every((c) => c.applies))
  const apart = applicableChecks({ sameLocation: false, hasReference: true, deviceCount: 4, anyDualSensor: false })
  const byLabel = Object.fromEntries(apart.map((c) => [c.label, c]))
  assert.equal(byLabel["Agreement with the other devices"].applies, false)
  assert.equal(byLabel["Accuracy against the reference"].applies, false)
  assert.match(byLabel["Accuracy against the reference"].why, /information only/)
  assert.equal(byLabel["Sensor 1 vs sensor 2"].applies, false)
  const two = applicableChecks({ sameLocation: true, hasReference: false, deviceCount: 2, anyDualSensor: true })
  assert.match(two.find((c) => c.label === "Precision between devices").why, /at least 3/)
})

test("wizard validation", () => {
  const now = new Date("2026-11-30T12:00:00Z")
  const base = {
    name: "Bench", startMode: "now", startAt: null, endMode: "open", endAt: null, allDevices: false,
    deviceIds: ["d1"], sameLocation: true, siteId: null, latitude: null, longitude: null, referenceIds: [],
  }
  const clean = validateWizard(base, now)
  assert.deepEqual(Object.values(clean).flat(), [])
  const bad = validateWizard({
    ...base, name: " ", startMode: "past", startAt: "2026-10-01T00:00:00Z", endMode: "date", endAt: "2026-09-01T00:00:00Z",
    deviceIds: [], latitude: 120, longitude: null, referenceIds: ["a", "b", "c", "d"],
  }, now)
  assert.equal(bad.basics.length, 3)
  assert.match(bad.basics[1], /29 days/)
  assert.deepEqual(bad.devices, ["Choose at least one device."])
  assert.equal(bad.location.length, 2)
  assert.equal(bad.reference.length, 1)
  assert.match(validateWizard({ ...base, startMode: "scheduled", startAt: "2026-11-29T00:00:00Z" }, now).basics[0], /future/)
  assert.match(validateWizard({ ...base, startMode: "past", startAt: null }, now).basics[0], /when the session starts/)
  assert.match(validateWizard({ ...base, endMode: "date" }, now).basics[0], /leave it open/)
  assert.deepEqual(validateWizard({ ...base, allDevices: true, deviceIds: [] }, now).devices, [])
  // Pasted text that isn't a number arrives as NaN and must not pass as a point.
  assert.deepEqual(validateWizard({ ...base, latitude: Number("north"), longitude: 32.5 }, now).location, ["Latitude must be a number between -90 and 90."])
  assert.deepEqual(validateWizard({ ...base, latitude: 0.3, longitude: Number.POSITIVE_INFINITY }, now).location, ["Longitude must be a number between -180 and 180."])
  assert.deepEqual(validateWizard({ ...base, latitude: -90, longitude: 180 }, now).location, [])
  assert.deepEqual(validateWizard({ ...base, latitude: 0.3, longitude: null }, now).location, ["Enter both latitude and longitude."])
})

test("date inputs show and take the viewer's clock and send UTC", (t) => {
  const zone = process.env.TZ
  t.after(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })
  process.env.TZ = "America/New_York"
  assert.equal(toLocalInputValue("2026-01-15T17:00:00Z"), "2026-01-15T12:00")
  assert.equal(fromLocalInputValue("2026-01-15T12:00"), "2026-01-15T17:00:00.000Z")
  assert.equal(calendarDate("2026-01-15").getDate(), 15)
  process.env.TZ = "Africa/Nairobi"
  assert.equal(toLocalInputValue("2026-01-15T09:00:00Z"), "2026-01-15T12:00")
  assert.equal(fromLocalInputValue(toLocalInputValue("2026-01-15T09:00:00Z")), "2026-01-15T09:00:00.000Z")
  assert.equal(calendarDate("2026-01-15").getDate(), 15)
  assert.equal(toLocalInputValue(null), "")
  assert.equal(toLocalInputValue("not a date"), "")
  assert.equal(fromLocalInputValue(""), null)
  assert.equal(fromLocalInputValue("2026-01"), null)
})

test("series shaping", () => {
  const series = {
    averaging: "1h", timezone: "UTC", times: ["t0", "t1", "t2"], truncated: false,
    reference: { device_id: "r", values: [10, null, 30] }, peer_median: [11, 21, 31],
    devices: [{ device_id: "a", device_name: "A", values: [12, 22, null] }],
  }
  assert.deepEqual(seriesToScatter(series, "a"), [{ x: 10, y: 12 }])
  assert.deepEqual(seriesToScatter(series, "missing"), [])
  assert.deepEqual(seriesToScatter({ ...series, reference: null }, "a"), [])
  const rows = seriesToRows(series)
  assert.deepEqual(rows[1], { time: "t1", peer_median: 21, reference: null, a: 22 })
  assert.deepEqual(seriesToRows(undefined), [])
})

test("health grid rows per device", () => {
  const grid = deviceDayRows([
    { device_id: "a", device_name: "A", verdict: "pass", findings: [], diagnosis: { days: [
      { date: "2026-11-02", score: 90, state: "HEALTHY", excluded: false },
      { date: "2026-11-01", score: 80, state: "DEGRADING", excluded: false },
    ] } },
    { device_id: "b", device_name: "B", verdict: "fail", findings: [], diagnosis: { days: [
      { date: "2026-11-01", score: 40, state: "LIKELY_FAILURE", excluded: true },
      { date: "2026-11-03", score: null, state: "NO_DATA", excluded: false },
    ] } },
  ])
  assert.deepEqual(grid.days, ["2026-11-01", "2026-11-02", "2026-11-03"])
  assert.deepEqual(grid.overall["2026-11-01"], { score: 60, state: "LIKELY_FAILURE" })
  assert.equal(grid.rows[0].key, "b")             // weakest first
  assert.deepEqual(grid.excluded, { b: ["2026-11-01"] })
})

test("small formatters", () => {
  assert.equal(fmt(1.5), "1.5")
  assert.equal(fmt(10), "10")
  assert.equal(fmt(0.12345, 3), "0.123")
  assert.equal(fmt(null), "—")
  assert.equal(pct(96.44, 1), "96.4%")
  assert.equal(distanceLabel(12.4), "12 m away")
  assert.equal(distanceLabel(1500), "1.5 km away")
  assert.equal(distanceLabel(null), "Distance unknown")
  assert.equal(matrixColor(0.95), "bg-emerald-500 text-white")
  assert.equal(matrixColor(null), "bg-muted text-muted-foreground")
  const now = new Date("2026-11-30T12:00:00Z")
  assert.equal(isStale("2026-11-30T00:00:00Z", now), false)
  assert.equal(isStale("2026-11-27T00:00:00Z", now), true)
  assert.equal(isStale(null, now), true)
  assert.equal(sessionPeriod(null, null, null), "Not started")
  assert.match(sessionPeriod("2026-11-01T00:00:00Z", null, null), /open$/)
  const grouped = reasonsByGroup([
    { group: "reference", code: "r", status: "pass" }, { group: "completeness", code: "c", status: "pass" }, { group: "odd", code: "o", status: "info" },
  ])
  assert.deepEqual(grouped.map((g) => g.group), ["completeness", "reference", "odd"])
})

test("API errors carry the lists the API sends", async () => {
  const busy = await parseError(new Response(JSON.stringify({ detail: { message: "busy", busy: [{ device_id: "d1" }] } }), { status: 409 }), "x")
  assert.ok(busy instanceof CollocationApiError)
  assert.equal(busy.status, 409)
  assert.equal(busy.busy[0].device_id, "d1")
  const limited = await parseError(new Response(JSON.stringify({ message: "later", retry_after: 30 }), { status: 429, headers: { "Retry-After": "42" } }), "x")
  assert.equal(limited.retryAfter, 42)
  assert.equal(limited.message, "later")
  const plain = await parseError(new Response(JSON.stringify({ detail: "nope" }), { status: 404 }), "x")
  assert.equal(plain.message, "nope")
  const validation = await parseError(new Response(JSON.stringify({ detail: [{ msg: "bad name" }] }), { status: 422 }), "x")
  assert.equal(validation.message, "bad name")
  const empty = await parseError(new Response("oops", { status: 500 }), "Failed")
  assert.equal(empty.message, "Failed (500)")
})

test("Retry-After as an HTTP date becomes seconds, never NaN", async () => {
  const limited = (header, body = {}) => parseError(new Response(JSON.stringify(body), { status: 429, headers: { "Retry-After": header } }), "x")
  const soon = new Date(Date.now() + 90_000).toUTCString()
  const wait = (await limited(soon)).retryAfter
  assert.ok(wait >= 88 && wait <= 91, String(wait))
  const past = (await limited("Wed, 21 Oct 2026 07:28:00 GMT")).retryAfter
  assert.ok(Number.isFinite(past) && past >= 0, String(past))
  assert.equal((await limited("soon", { retry_after: 30 })).retryAfter, 30)
  assert.equal((await limited("soon")).retryAfter, null)
})

// ── Navigation ───────────────────────────────────────────────────────────────

test("any member runs collocation; the system organisation needs a maintainer", () => {
  const member = accessFor("riverside_city", { permissions: ["DATA_VIEW"] })
  assert.equal(member.canAccessCollocations, true)
  assert.equal(member.canManageCollocations, true)
  assert.equal(isRouteAccessible(ROUTES.COLLOCATIONS, member), true)
  assert.equal(isRouteAccessible("/dashboard/collocations/col-1", member), true)
  assert.equal(isRouteAccessible(ROUTES.COLLOCATIONS_NEW, member), true)
  const manager = accessFor("riverside_city", { permissions: ["DEVICE_MAINTAIN"] })
  assert.equal(isRouteAccessible(ROUTES.COLLOCATIONS_NEW, manager), true)
  const labels = getDeviceNavSections(manager).flatMap((s) => s.items.map((i) => i.label))
  assert.ok(labels.includes("Collocation"))
  // In the system organisation it follows the fleet tools: maintainers only.
  assert.equal(accessFor(system).canAccessCollocations, false)
  assert.equal(accessFor(system).canManageCollocations, false)
  assert.equal(isRouteAccessible(ROUTES.COLLOCATIONS_NEW, accessFor(system)), false)
  assert.equal(accessFor(system, { admin: true }).canManageCollocations, true)
})

test("the new pages aren't admin pages, the old in-lab page still is", () => {
  assert.equal(isAdminRoute(ROUTES.COLLOCATIONS), false)
  assert.equal(isAdminRoute("/dashboard/collocations/col-1"), false)
  assert.equal(isAdminRoute("/dashboard/collocation/inlab"), true)
  assert.equal(getPageTitle(ROUTES.COLLOCATIONS), "Collocation")
  assert.equal(getPageTitle(ROUTES.COLLOCATIONS_NEW), "New Collocation")
  assert.equal(getPageTitle("/dashboard/collocations/col-1"), "Collocation Session")
})

// ── Mock backend flows ───────────────────────────────────────────────────────

const call = async (method, path, group, body = null, query = {}) => {
  const response = await handleMockRequest("beacon", method, `api/v1/collocation/${path}`, new URLSearchParams({ group, ...query }), body)
  const text = await response.text()
  let json = null
  try { json = JSON.parse(text) } catch { json = text }
  return { status: response.status, body: json, headers: response.headers }
}

const manager = DEMO_GROUPS[1].grp_title     // an admin of a partner organisation
const member = DEMO_GROUPS[2].grp_title      // a member-only organisation

test("mock: create, change, complete and the busy rule", async () => {
  const candidates = (await call("GET", "sessions/candidates", manager)).body.devices
  const free = candidates.filter((d) => !d.busy).map((d) => d.device_id)
  const busy = candidates.find((d) => d.busy)
  assert.ok(free.length >= 2 && busy)

  const refused = await call("POST", "sessions", manager, { name: "Busy one", device_ids: [busy.device_id], reference_device_ids: [] })
  assert.equal(refused.status, 409)
  assert.equal(refused.body.detail.busy[0].device_id, busy.device_id)

  const created = await call("POST", "sessions", manager, {
    name: "Unit test run", device_ids: free.slice(0, 2), reference_device_ids: ["ref-public-1"], same_location: true,
    location: { latitude: 0.3478, longitude: 32.5823, label: "Bench" },
  })
  assert.equal(created.status, 201)
  const id = created.body.session.id
  assert.equal(created.body.session.references[0].access, "public")
  assert.equal((await call("POST", "sessions", manager, { name: "unit TEST run", device_ids: [free[2] || free[0]] })).status, 409)

  const patched = await call("PATCH", `sessions/${id}`, manager, { name: "Renamed run", remove_device_ids: [free[1]] })
  assert.equal(patched.body.session.name, "Renamed run")
  assert.equal(patched.body.session.devices.find((d) => d.device_id === free[1]).is_active, false)

  assert.equal((await call("POST", `sessions/${id}/complete`, manager)).status, 202)
  assert.equal((await call("PATCH", `sessions/${id}`, manager, { targets: { averaging: "1h" } })).status, 409)
  assert.equal((await call("DELETE", `sessions/${id}`, manager)).status, 200)
  assert.equal((await call("GET", `sessions/${id}`, manager)).status, 404)
})

test("mock: members run their own sessions and never see another client's private monitor", async () => {
  const list = await call("GET", "sessions", member)
  assert.equal(list.status, 200)
  const free = (await call("GET", "sessions/candidates", member)).body.devices.find((d) => !d.busy)
  assert.ok(free, "the member organisation has a free device")
  const created = await call("POST", "sessions", member, { name: "Member run", device_ids: [free.device_id], start_now: false })
  assert.equal(created.status, 201)
  assert.equal(created.body.session.status, "draft")
  assert.equal(created.body.session.permissions.can_manage, true)
  assert.equal((await call("DELETE", `sessions/${created.body.session.id}`, member)).status, 200)
  const monitors = (await call("GET", "reference-monitors", manager)).body.monitors.map((m) => m.device_id)
  assert.ok(monitors.includes("ref-public-1"))
  assert.ok(monitors.includes("ref-riverside-1"))
  assert.ok(!monitors.includes("ref-lakeshore-1"))
  const unavailable = await call("POST", "sessions", manager, { name: "Private ref", device_ids: [], all_devices: true, reference_device_ids: ["ref-lakeshore-1"] })
  assert.equal(unavailable.status, 422)
  assert.deepEqual(unavailable.body.detail.not_available, ["ref-lakeshore-1"])
  assert.equal((await call("GET", "sessions", "nobody")).status, 403)
})

test("mock: results, series and the refresh limit", async () => {
  const session = (await call("GET", "sessions/col-1", manager)).body.session
  assert.ok(session.result)
  assert.ok(session.devices.length >= 3)
  assert.ok(session.devices.every((d) => d.result && d.result.reasons.length))
  const hourly = (await call("GET", "sessions/col-1/series", manager, null, { fields: "value,s1,s2" })).body.series
  assert.equal(hourly.times.length, hourly.devices[0].values.length)
  assert.ok(hourly.reference)
  const daily = (await call("GET", "sessions/col-1/series", manager, null, { averaging: "24h" })).body.series
  assert.ok(daily.times.length < hourly.times.length)
  const csv = await call("GET", "sessions/col-1/export.csv", manager)
  assert.match(String(csv.body), /^hour_start_utc,device_id/)
  assert.equal((await call("POST", "sessions/col-1/refresh", manager)).status, 202)
  const again = await call("POST", "sessions/col-1/refresh", manager)
  assert.equal(again.status, 429)
  assert.ok(Number(again.headers.get("Retry-After")) > 0)
})

test("the PDF report builds from a session's report data", async () => {
  const { buildCollocationReportPdf } = await import("@/lib/reports/collocation-report-pdf")
  const { causeTitleFor } = await import("@/lib/collocation")
  const report = (await call("GET", "sessions/col-1/report", manager)).body.report
  const pdf = buildCollocationReportPdf(report, new Date("2026-11-30T12:00:00Z"))
  assert.ok(pdf.getNumberOfPages() >= 1)
  const bytes = pdf.output("arraybuffer")
  assert.ok(bytes.byteLength > 2000)
  assert.equal(causeTitleFor("aq_1 (sensor) fault: sensor 2 reads unlike the others"), "Sensor fault: sensor 2 reads unlike the others")
  assert.equal(causeTitleFor("plain title"), "plain title")
})

test("mock: a period that has already ended is analysed straight away and frees its devices", async () => {
  const candidates = (await call("GET", "sessions/candidates", manager)).body.devices
  const busy = candidates.find((d) => d.busy)
  const start = new Date(Date.now() - 20 * 864e5).toISOString()
  const end = new Date(Date.now() - 6 * 864e5).toISOString()
  const created = await call("POST", "sessions", manager, { name: "Past fortnight", device_ids: [busy.device_id], start_at: start, end_at: end })
  assert.equal(created.status, 201)
  assert.equal(created.body.session.status, "completed")
  assert.ok(created.body.session.ended_at)
})

test("mock: starting a draft applies the busy rule, and a member that left keeps its period", async () => {
  const candidates = (await call("GET", "sessions/candidates", manager)).body.devices
  const busy = candidates.find((d) => d.busy)
  const free = candidates.filter((d) => !d.busy).map((d) => d.device_id)
  const draft = await call("POST", "sessions", manager, { name: "Draft with a busy device", start_now: false, device_ids: [busy.device_id, free[0], free[1]] })
  assert.equal(draft.status, 201)
  const id = draft.body.session.id
  const left = (await call("PATCH", `sessions/${id}`, manager, { remove_device_ids: [free[1]] })).body.session.devices.find((d) => d.device_id === free[1])

  const refused = await call("POST", `sessions/${id}/start`, manager, { skip_busy: false })
  assert.equal(refused.status, 409)
  assert.deepEqual(refused.body.detail.busy.map((b) => b.device_id), [busy.device_id])

  const started = (await call("POST", `sessions/${id}/start`, manager, { skip_busy: true })).body.session
  assert.equal(started.status, "running")
  assert.ok(!started.devices.some((d) => d.device_id === busy.device_id))
  const after = started.devices.find((d) => d.device_id === free[1])
  assert.equal(after.joined_at, left.joined_at)
  assert.ok(after.joined_at <= after.left_at)
  assert.equal((await call("DELETE", `sessions/${id}`, manager)).status, 200)
})

test("mock: a session with no analysed hours yet still gives a report and a CSV", async () => {
  const free = (await call("GET", "sessions/candidates", manager)).body.devices.filter((d) => !d.busy).map((d) => d.device_id)
  const created = await call("POST", "sessions", manager, { name: "Just started", device_ids: free.slice(0, 3) })
  assert.equal(created.status, 201)
  const id = created.body.session.id
  const report = await call("GET", `sessions/${id}/report`, manager)
  assert.equal(report.status, 200)
  assert.deepEqual(report.body.report.series_24h.devices, [])
  const csv = await call("GET", `sessions/${id}/export.csv`, manager)
  assert.equal(csv.status, 200)
  assert.match(String(csv.body), /^hour_start_utc,device_id/)
  assert.equal((await call("DELETE", `sessions/${id}`, manager)).status, 200)
})

test("mock: a session is judged against its own targets", async () => {
  const strict = await call("PATCH", "sessions/col-1", manager, { targets: { completeness_min_pct: 100, reference: { r2_min: 0.99 } } })
  assert.equal(strict.status, 200)
  const session = strict.body.session
  assert.equal(session.targets.reference.slope_min, 0.65)       // the other limits stay
  for (const d of session.devices) {
    const completeness = d.result.reasons.find((r) => r.code === "completeness")
    assert.equal(completeness.limit, 100)
    if (d.result.completeness.pct < 100) assert.equal(completeness.status, "fail")
    const r2 = d.result.reasons.find((r) => r.code === "reference_r2")
    if (r2) assert.equal(r2.limit, 0.99)
  }
  const restored = await call("PATCH", "sessions/col-1", manager, { targets: { completeness_min_pct: 75, reference: { r2_min: 0.7 } } })
  assert.ok(restored.body.session.devices.every((d) => d.result.reasons.find((r) => r.code === "completeness").limit === 75))
})

test("the PDF report breaks a paragraph longer than a page across pages", async () => {
  const { buildCollocationReportPdf } = await import("@/lib/reports/collocation-report-pdf")
  const report = (await call("GET", "sessions/col-1/report", manager)).body.report
  const short = buildCollocationReportPdf(report).getNumberOfPages()
  const long = { ...report, result: { ...report.result, data_notes: [Array.from({ length: 3000 }, (_, i) => `word${i}`).join(" ")] } }
  // About 3000 words wrap to well over 100 rows, several pages' worth.
  assert.ok(buildCollocationReportPdf(long).getNumberOfPages() >= short + 3)
})

test("reasons read as what they mean, even from older results", () => {
  assert.equal(reasonTitle({ code: "completeness", group: "completeness", status: "fail", title: "Too little data", message: "m" }), "Too little data")
  assert.equal(reasonTitle({ code: "inter_device_r2", group: "inter_device", status: "fail", message: "R² against the other devices 0.2." }), "Doesn't follow the other devices")
  assert.equal(reasonTitle({ code: "intra_sensor_r", group: "intra_sensor", status: "fail", message: "m" }), "Its two sensors disagree")
  assert.equal(reasonTitle({ code: "reference", group: "reference", status: "na", message: "m" }), "Not enough time alongside the reference")
  assert.equal(reasonTitle({ code: "completeness", group: "completeness", status: "pass", message: "m" }), "Data completeness")
  const reasons = [
    { code: "completeness", group: "completeness", status: "fail", message: "a" },
    { code: "intra_sensor_r", group: "intra_sensor", status: "warn", message: "b" },
    { code: "reference", group: "reference", status: "na", message: "c" },
  ]
  assert.deepEqual(verdictReasons(reasons, "fail").map((r) => r.code), ["completeness"])
  assert.deepEqual(verdictReasons(reasons, "warn").map((r) => r.code), ["intra_sensor_r"])
  assert.deepEqual(verdictReasons(reasons, "insufficient_data").map((r) => r.code), ["reference"])
  assert.deepEqual(verdictReasons(reasons, "pass"), [])
})

test("a session says why it failed, grouped by cause", () => {
  const device = (id, reasons, verdict = "fail") => ({ device_id: id, device_name: id, result: { verdict, reasons } })
  const peer = (r2) => ({ code: "inter_device_r2", group: "inter_device", status: r2 < 0.7 ? "fail" : "pass", short: `R² ${r2}, needs 0.7`, message: `R² ${r2}` })
  const session = {
    devices: [
      device("g1", [peer(0.21), { code: "completeness", group: "completeness", status: "fail", short: "66% of hours, needs 75%", message: "m" }]),
      device("g2", [peer(0.09)]),
      device("g3", [peer(0.95)], "pass"),
    ],
    result: { verdict: "fail", precision_status: "pass", session_reasons: [{ code: "precision", status: "pass", message: "ok" }] },
  }
  const why = sessionWhy(session)
  assert.match(why.headline, /^Failed because 2 of 3 devices failed their checks/)
  assert.match(why.headline, /Most common cause: doesn't follow the other devices \(2 of 3 devices\)/)
  assert.deepEqual(why.causes.map((c) => c.key), ["not_following_peers", "too_little_data"])
  assert.deepEqual(why.causes[0].devices.map((d) => [d.device_name, d.short]), [["g1", "R² 0.21, needs 0.7"], ["g2", "R² 0.09, needs 0.7"]])
  assert.deepEqual(why.session_reasons, [])

  const fromApi = { headline: "From the API", causes: [], warnings: [], not_checked: [], session_reasons: [] }
  assert.equal(sessionWhy({ ...session, result: { ...session.result, why: fromApi } }), fromApi)
  assert.equal(sessionWhy({ devices: [], result: null }), null)
  assert.equal(sessionWhy({ devices: [], result: { verdict: "pass", session_reasons: [] } }).headline, "Passed: every device met its targets.")
  // No verdict is not a pass: the caller shows its no-result state.
  assert.equal(sessionWhy({ devices: [], result: { verdict: null, session_reasons: [] } }), null)
})

const site = (name, city, latitude, longitude, region = null) => ({ site_id: name, name, city, region, latitude, longitude })
const placed = (id, s, reasons = [], extra = {}) => ({
  device_id: id, device_name: id, sensor_layout: "dual", site: s,
  result: { verdict: "fail", reasons, completeness: { pct: 66.05 }, intra: { correlation: 0.41, relative_error: 0.18, within_tolerance_rate: 0.94 }, peer: { r2: 0.0018, relative_bias: -0.2517 }, reference: null, findings: [], ...extra },
})
const TARGETS = {
  completeness_min_pct: 75, warn_margin: 0.1,
  intra_sensor: { r_min: 0.65, relative_error_max: 0.35, within_tolerance_min: 0.7 },
  inter_device: { r2_min: 0.7, relative_bias_max: 0.3 },
  reference: { r2_min: 0.7, slope_min: 0.65, slope_max: 1.35, intercept_abs_max: 5, rmse_max: 7, nrmse_max_pct: 30 },
}

test("check values read as people say them, with a gauge against the target", () => {
  const device = placed("airqo_g5454", null, [
    { code: "completeness", status: "fail" }, { code: "inter_device_r2", status: "fail" }, { code: "inter_device_bias", status: "pass" },
  ])
  const byCode = Object.fromEntries(CHECKS.map((c) => [c.code, checkCell(c, device, TARGETS)]))
  assert.equal(byCode.completeness.text, "66%")
  assert.deepEqual(byCode.completeness.gauge, { fill: 66.05, tick: 75 })
  assert.equal(byCode.completeness.status, "fail")
  assert.equal(byCode.inter_device_r2.text, "R² 0.002")
  assert.equal(byCode.intra_sensor_r.text, "r 0.41")
  assert.equal(byCode.intra_sensor_r.status, null)
  assert.equal(byCode.inter_device_bias.text, "−25%")
  const bias = byCode.inter_device_bias.gauge
  assert.deepEqual(bias.band.map(Math.round), [20, 80])
  assert.equal(Math.round(bias.dot), 25)
  assert.equal(byCode.reference_r2.text, "—")
  assert.equal(byCode.reference_r2.gauge, null)
  assert.equal(CHECKS.find((c) => c.code === "inter_device_r2").target(TARGETS), "R² at least 0.70")

  const session = { devices: [device, placed("b", null, [{ code: "reference_r2", status: "info" }, { code: "intra_sensor_error", status: "pass" }])] }
  assert.deepEqual(sessionChecks(session).map((c) => c.code), ["completeness", "inter_device_r2", "inter_device_bias"])
  const flagged = { devices: [placed("c", null, [{ code: "intra_sensor_error", status: "warn" }])] }
  assert.deepEqual(sessionChecks(flagged).map((c) => c.code), ["intra_sensor_error"])
  assert.equal(checkCell(CHECKS.find((c) => c.code === "intra_sensor_r"), placed("d", null, [], { intra: { correlation: 0.9974 } }), TARGETS).text, "r 1.00")
})

test("short names drop the prefix every device shares", () => {
  assert.deepEqual(shortNames(["airqo_g5379", "airqo_g5450", "airqo_g5454"]), ["g5379", "g5450", "g5454"])
  assert.deepEqual(shortNames(["alpha", "beta"]), ["alpha", "beta"])
  assert.deepEqual(shortNames(["only_one"]), ["only_one"])
  assert.deepEqual(splitShort("66% of hours, needs 75%"), { value: "66% of hours", target: "needs 75%" })
  assert.deepEqual(splitShort("R² 0.21, needs 0.7; r 0.41, needs 0.65"), { value: "R² 0.21", target: "needs 0.7" })
  assert.deepEqual(splitShort("5 of 5"), { value: "5 of 5", target: "" })
  assert.deepEqual(splitShort(undefined), { value: "", target: "" })
})

test("devices registered far apart group into places", () => {
  const devices = [
    placed("g5379", site("Aruna Ikorodu", "Ikorodu", 6.62, 3.51, "Lagos")),
    placed("g5469", site("Ebute Jetty Ikorodu", "Ikorodu", 6.60, 3.49, "Lagos")),
    placed("g5505", site("Ikeja Local Government", "Ikeja", 6.60, 3.35, "Lagos")),
    placed("g5450", site("Rumuchita", "Port Harcourt", 4.86, 7.01)),
    placed("g5454", site("Collins Owhondah Dr", "Port Harcourt", 4.83, 6.97)),
    placed("nowhere", null),
  ]
  const clusters = siteClusters(devices)
  assert.deepEqual(clusters.map((c) => [c.label, c.sites.length, c.deviceIds.length]), [["Lagos", 3, 3], ["Port Harcourt", 2, 2]])
  const [near, far] = clusterGap(clusters[0], clusters[1], devices)
  assert.ok(near > 400 && far < 460 && near <= far)
  const where = neighbours(devices[4], devices)
  assert.equal(where.nearest.name, "g5450")
  assert.ok(where.nearest.km < 10)
  assert.equal(where.farthest.place, "Ikeja")
  assert.equal(siteLabel(devices[1]), "Ebute Jetty Ikorodu")
  assert.deepEqual(neighbours(devices[5], devices), { nearest: null, farthest: null })
  assert.equal(siteLabel(devices[4]), "Collins Owhondah Dr, Port Harcourt")
  assert.equal(siteLabel(devices[5]), null)
  assert.equal(kmLabel(450.28), "450 km")
  assert.equal(kmLabel(5.84), "5.8 km")
  const noPoint = placed("lost", site("Market roof", "Lagos", null, null))
  assert.equal(siteLabel(noPoint), "Market roof, Lagos")
  assert.deepEqual(siteClusters([...devices, noPoint]).map((c) => c.deviceIds.length), [3, 2])
  assert.deepEqual(neighbours(noPoint, devices), { nearest: null, farthest: null })
  assert.equal(neighbours(devices[4], [...devices, noPoint]).farthest.place, "Ikeja")
  const unnamed = siteClusters([placed("x", site("Plot 4", null, 0, 0)), placed("y", site("Plot 5", null, 0, 0.01))])
  assert.equal(unnamed[0].label, "Plot 4")
})

test("next steps read as instructions", () => {
  const cause = (key, count) => ({ key, title: "t", count, devices: [{ device_name: "airqo_g5454" }] })
  assert.equal(nextStepTitle(cause("not_following_peers", 5), true), "Confirm the devices were side by side")
  assert.equal(nextStepTitle(cause("too_little_data", 2), false), "Restore power and network on 2 devices")
  assert.equal(nextStepTitle(cause("sensors_disagree", 1), false), "Check airqo_g5454's PM sensors")
  assert.equal(nextStepTitle(cause("far_from_reference", 3), false), "Recalibrate 3 devices against the reference")
})

test("values near a limit keep the decimals that show they miss it", () => {
  assert.equal(beside(30.0455, 30), "30.05")
  assert.equal(beside(74.98, 75), "74.98")
  assert.equal(beside(66.05, 75), "66")
  assert.equal(beside(75, 75), "75")
  const device = placed("a", null, [{ code: "completeness", status: "fail" }], { completeness: { pct: 74.98 } })
  assert.equal(checkCell(CHECKS[0], device, TARGETS).text, "74.98%")
})

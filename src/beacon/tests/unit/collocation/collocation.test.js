import test from "node:test"
import assert from "node:assert/strict"
import "../test-env.mjs"

import { beaconConfig } from "@/beacon.config"
import { getDeviceNavSections } from "@/components/dashboard/nav-config"
import {
  applicableChecks,
  deviceDayRows,
  distanceLabel,
  fmt,
  isStale,
  matrixColor,
  pct,
  reasonTitle,
  reasonsByGroup,
  seriesToRows,
  seriesToScatter,
  sessionPeriod,
  sessionWhy,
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

// ── Navigation ───────────────────────────────────────────────────────────────

test("members see collocation; only managers can open the new-session page", () => {
  const member = accessFor("riverside_city", { permissions: ["DATA_VIEW"] })
  assert.equal(member.canAccessCollocations, true)
  assert.equal(member.canManageCollocations, false)
  assert.equal(isRouteAccessible(ROUTES.COLLOCATIONS, member), true)
  assert.equal(isRouteAccessible("/dashboard/collocations/col-1", member), true)
  assert.equal(isRouteAccessible(ROUTES.COLLOCATIONS_NEW, member), false)
  const manager = accessFor("riverside_city", { permissions: ["DEVICE_MAINTAIN"] })
  assert.equal(isRouteAccessible(ROUTES.COLLOCATIONS_NEW, manager), true)
  const labels = getDeviceNavSections(manager).flatMap((s) => s.items.map((i) => i.label))
  assert.ok(labels.includes("Collocation"))
  // In the system organisation it follows the fleet tools: maintainers only.
  assert.equal(accessFor(system).canAccessCollocations, false)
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

test("mock: members read, can't write, and never see another client's private monitor", async () => {
  const list = await call("GET", "sessions", member)
  assert.equal(list.status, 200)
  assert.equal((await call("POST", "sessions", member, { name: "x", device_ids: [] })).status, 403)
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
})

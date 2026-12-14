import test from "node:test"
import assert from "node:assert/strict"
import "../test-env.mjs"

import { handleMockRequest } from "@/lib/mock"
import { COHORTS, DEVICES, GRIDS, SITES } from "@/lib/mock/fleet"
import { DEMO_GROUPS, DEMO_USER } from "@/lib/mock/identity"

// The mock backend has to answer every request the pages make, with the fields they read.
// It's the contract a real backend has to meet, so a page that starts calling something new
// should add it here.

const call = async (api, path, query = {}, method = "GET", body = null) => {
  const response = await handleMockRequest(api, method, path, new URLSearchParams(query), body)
  return { status: response.status, body: await response.json() }
}

const device = DEVICES.find((d) => d.network === "acme" && d.status === "deployed")
const partner = DEMO_GROUPS[1].grp_title
const day = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

const BEACON_READS = [
  ["collocation/sessions", { group: partner }, "sessions"],
  ["collocation/sessions/col-1", { group: partner }, "session"],
  ["collocation/sessions/col-1/series", { group: partner, averaging: "24h" }, "series"],
  ["collocation/sessions/col-1/diagnosis", { group: partner }, "devices"],
  ["collocation/sessions/col-1/report", { group: partner }, "report"],
  ["collocation/sessions/candidates", { group: partner }, "devices"],
  ["collocation/reference-monitors", { group: partner }, "monitors"],
  ["collocation/targets/defaults", { group: partner }, "targets"],
  ["devices/synced", { limit: "25", includeDiagnostics: "true" }, "devices"],
  ["devices/synced", { includePerformance: "true", limit: "5" }, "devices"],
  [`devices/${device._id}`, {}, "data"],
  ["devices", {}, "devices"],
  ["devices/performance", { device_name: device.name }, "data"],
  [`devices/${device.name}/metadata/lowcost`, { limit: "5" }, "beacon_data"],
  [`devices/${device.name}/configdata/lowcost`, {}, "beacon_data"],
  ["data-sync/raw", { channel_id: String(device.device_number), limit: "10" }, "data"],
  ["cohorts", { limit: "100" }, "cohorts"],
  ["cohorts/synced", { includePerformance: "true", includeSeries: "false", includeDevices: "false", includeDiagnostics: "true" }, "cohorts"],
  [`cohorts/synced/${COHORTS[1]._id}`, { includePerformance: "true" }, "cohort"],
  ["sites/summary", {}, "summary"],
  ["sites", { includePerformance: "true", includeSeries: "false", limit: "10" }, "sites"],
  [`sites/${SITES[0]._id}`, { includeDiagnostics: "true" }, "site"],
  ["grids/synced", { limit: "20" }, "grids"],
  ["maintenance/map-view/synced", { days: "14" }, "data"],
  ["maintenance/map-view/sites/synced", { days: "14" }, "data"],
  ["networks", { include_counts: "true" }, "networks"],
  ["networks/profiles", {}, "profiles"],
  ["diagnostics/profiles", { limit: "500" }, null],
  ["diagnostics/templates", {}, null],
  ["status-code-sets", { limit: "500" }, null],
  [`diagnostics/devices/${device._id}/daily`, { limit: "14" }, null],
  [`diagnostics/devices/${device._id}/issues`, { days: "13" }, null],
  ["diagnostics/fleet/daily-summary", { top_n: "10" }, null],
  ["diagnostics/fleet/issues", { diagnosis_date: day, limit: "1000" }, null],
  ["users/me", {}, "email"],
  ["firmware", {}, null],
]

for (const [path, query, key] of BEACON_READS) {
  test(`Beacon API: GET ${path}`, async () => {
    const { status, body } = await call("beacon", `api/v1/${path}`, query)
    assert.equal(status, 200, JSON.stringify(body).slice(0, 200))
    if (key) assert.ok(body[key] !== undefined, `missing "${key}"`)
  })
}

const PLATFORM_READS = [
  [`users/${DEMO_USER._id}`, {}, "users"],
  ["users/theme", {}, "data"],
  ["users/groups/discover", {}, "groups"],
  [`users/${DEMO_USER._id}/cohorts`, {}, "cohorts"],
  ["devices/my-devices", { cohort_ids: "c00000010000000000000099" }, "devices"],
  ["devices/network-status", { limit: "200" }, "alerts"],
  ["devices/network-status/statistics", {}, "statistics"],
  ["devices/network-status/trends/hourly", {}, "trends"],
  ["devices/network-status/uptime-summary", { days: "14" }, "summary"],
  ["devices/network-status/recent", { hours: "48" }, "alerts"],
  ["devices/network-status/breakdown", {}, "data"],
  ["devices/network-status/breakdown/cohorts", {}, "data"],
  ["devices/summary/count", { network: "acme" }, "data"],
  ["devices/summary", { status: "deployed", isOnline: "false", rawOnlineStatus: "false" }, "devices"],
]

for (const [path, query, key] of PLATFORM_READS) {
  test(`platform API: GET ${path}`, async () => {
    const { status, body } = await call("platform", `api/v2/${path}`, query)
    assert.equal(status, 200, JSON.stringify(body).slice(0, 200))
    assert.ok(body[key] !== undefined, `missing "${key}"`)
  })
}

test("the demo user belongs to the system group and two organisations", async () => {
  const { body } = await call("platform", `api/v2/users/${DEMO_USER._id}`)
  assert.equal(body.users[0].groups.length, 3)
})

test("an organisation only sees its own devices", async () => {
  const all = await call("beacon", "api/v1/devices/synced", { limit: "100" })
  const own = await call("beacon", "api/v1/devices/synced", { limit: "100", group: partner })
  assert.equal(all.body.meta.totalDevices, DEVICES.length)
  assert.ok(own.body.meta.totalDevices < DEVICES.length)
  assert.ok(own.body.devices.every((d) => d.groups.includes(partner)))
})

test("the same request returns the same fleet", async () => {
  const first = await call("beacon", "api/v1/devices/synced", { limit: "5" })
  const second = await call("beacon", "api/v1/devices/synced", { limit: "5" })
  assert.deepEqual(first.body.devices.map((d) => d._id), second.body.devices.map((d) => d._id))
})

test("the Update dialog sets and clears a device's target firmware, and only that", async () => {
  const path = `api/v1/devices/${device._id}/firmware`
  try {
    const set = await call("beacon", path, {}, "PATCH", { target_firmware: "v2.5.0-beta" })
    assert.equal(set.status, 200)
    assert.equal(set.body.data.target_firmware, "v2.5.0-beta")
    const read = await call("beacon", `api/v1/devices/${device._id}`)
    assert.equal(read.body.data.beacon_data.target_firmware, "v2.5.0-beta")

    const unknown = await call("beacon", path, {}, "PATCH", { target_firmware: "v9.9.9" })
    assert.equal(unknown.status, 400)
    // Network comes from the platform on every sync, so it isn't editable here
    const network = await call("beacon", path, {}, "PATCH", { target_firmware: "v2.4.0", network_id: "other" })
    assert.equal(network.status, 422)

    const cleared = await call("beacon", path, {}, "PATCH", { target_firmware: null })
    assert.equal(cleared.status, 200)
    assert.equal(cleared.body.data.target_firmware, null)
  } finally {
    device.targetFirmware = null
  }
})

test("a firmware's devices page lists who runs it and who waits for it, and changes them in bulk", async () => {
  const onV240 = DEVICES.filter((d) => d.firmware === "v2.4.0")
  const [a, b] = onV240
  try {
    const before = await call("beacon", "api/v1/firmware/fw-240/devices")
    assert.equal(before.status, 200)
    assert.equal(before.body.firmware.firmware_version, "v2.4.0")
    assert.equal(before.body.meta.counts.installed, onV240.length)
    assert.equal(before.body.meta.counts.pending, 0)

    // a and b move to the beta: they still run v2.4.0, now marked as moving
    const bulk = await call("beacon", "api/v1/devices/firmware", {}, "PATCH", {
      device_ids: [a._id, b._id],
      target_firmware: "v2.5.0-beta",
    })
    assert.equal(bulk.status, 200)
    assert.equal(bulk.body.updated, 2)
    const moving = await call("beacon", "api/v1/firmware/fw-240/devices", { search: a.name })
    assert.equal(moving.body.devices[0].firmware_state, "moving")
    const beta = await call("beacon", "api/v1/firmware/fw-250b/devices", { state: "pending" })
    assert.deepEqual(new Set(beta.body.devices.map((d) => d.device_id)), new Set([a._id, b._id]))
    assert.equal(beta.body.meta.counts.pending, 2)

    // All or nothing: an unknown device or version changes no one
    const missing = await call("beacon", "api/v1/devices/firmware", {}, "PATCH", { device_ids: [a._id, "ghost"], target_firmware: null })
    assert.equal(missing.status, 404)
    assert.deepEqual(missing.body.detail.not_found, ["ghost"])
    const unknown = await call("beacon", "api/v1/devices/firmware", {}, "PATCH", { device_ids: [a._id], target_firmware: "v9" })
    assert.equal(unknown.status, 400)
    assert.equal(a.targetFirmware, "v2.5.0-beta")

    // A partner organisation can't touch devices outside it
    const outsider = DEVICES.find((d) => !d.groups.includes(partner))
    const refused = await call("beacon", "api/v1/devices/firmware", { group: partner }, "PATCH", {
      device_ids: [outsider._id],
      target_firmware: null,
    })
    assert.equal(refused.status, 422)
    assert.deepEqual(refused.body.detail.not_in_organisation, [outsider._id])

    const cancelled = await call("beacon", "api/v1/devices/firmware", {}, "PATCH", { device_ids: [a._id, b._id], target_firmware: null })
    assert.equal(cancelled.status, 200)
    assert.equal(b.targetFirmware, null)
    assert.equal((await call("beacon", "api/v1/firmware/nope/devices")).status, 404)
  } finally {
    for (const d of DEVICES) d.targetFirmware = null
  }
})

test("searching a firmware's devices narrows the counts too, and matches site names", async () => {
  const atSite = DEVICES.find((d) => d.firmware === "v2.4.0" && d.site)
  const needle = atSite.site.name.toLowerCase()
  const matches = (d) =>
    [d.name, d._id, d.site?.name, d.site?._id, d.category, d.status].some((v) => v?.toLowerCase().includes(needle))
  const related = DEVICES.filter((d) => matches(d) && (d.firmware === "v2.4.0" || d.targetFirmware === "v2.4.0"))

  const found = await call("beacon", "api/v1/firmware/fw-240/devices", { search: atSite.site.name })
  assert.equal(found.status, 200)
  assert.ok(found.body.devices.some((d) => d.device_id === atSite._id))
  assert.equal(found.body.meta.counts.all, related.length)
  assert.ok(found.body.meta.counts.all < DEVICES.filter((d) => d.firmware === "v2.4.0").length, "the counts follow the search")

  const none = await call("beacon", "api/v1/firmware/fw-240/devices", { search: "nothing-like-this" })
  assert.deepEqual(none.body.meta.counts, { all: 0, installed: 0, pending: 0 })
})

test("devices that neither run nor wait for a firmware can be picked and given it", async () => {
  const notOnBeta = DEVICES.filter((d) => d.firmware !== "v2.5.0-beta")
  try {
    const available = await call("beacon", "api/v1/firmware/fw-250b/devices", { state: "available", limit: 500 })
    assert.equal(available.status, 200)
    assert.equal(available.body.meta.total, notOnBeta.length)
    assert.ok(available.body.devices.every((d) => d.firmware_state === "other"))

    const [a, b] = available.body.devices
    const added = await call("beacon", "api/v1/devices/firmware", {}, "PATCH", {
      device_ids: [a.device_id, b.device_id],
      target_firmware: "v2.5.0-beta",
    })
    assert.equal(added.status, 200)
    const after = await call("beacon", "api/v1/firmware/fw-250b/devices", { state: "available", limit: 500 })
    assert.equal(after.body.meta.total, notOnBeta.length - 2)
    assert.equal(after.body.meta.counts.pending, 2)
    assert.ok(!after.body.devices.some((d) => d.device_id === a.device_id))

    // The device list's manufacturer filter narrows both lists and the counts
    const terraOnBeta = DEVICES.filter((d) => d.network === "terra" && d.firmware !== "v2.5.0-beta")
    const terra = await call("beacon", "api/v1/firmware/fw-250b/devices", { state: "available", network: "Terra", limit: 500 })
    assert.equal(terra.body.meta.total, terraOnBeta.filter((d) => d.targetFirmware !== "v2.5.0-beta").length)
    assert.ok(terra.body.devices.every((d) => d.network_id === "terra"))
    const acmeOnV240 = await call("beacon", "api/v1/firmware/fw-240/devices", { network: "acme,nimbus" })
    assert.equal(
      acmeOnV240.body.meta.counts.installed,
      DEVICES.filter((d) => ["acme", "nimbus"].includes(d.network) && d.firmware === "v2.4.0").length
    )

    // The map's grid and cohort filters work the same way
    const grid = GRIDS.find((g) => DEVICES.some((d) => d.firmware === "v2.4.0" && d.site?.grids.some((sg) => sg._id === g._id)))
    const inGrid = DEVICES.filter((d) => d.firmware === "v2.4.0" && d.site?.grids.some((sg) => sg._id === grid._id))
    const byGrid = await call("beacon", "api/v1/firmware/fw-240/devices", { grid_id: grid.grid_id, state: "installed", limit: 500 })
    assert.deepEqual(new Set(byGrid.body.devices.map((d) => d.device_id)), new Set(inGrid.map((d) => d._id)))
    const cohort = COHORTS.find((c) => c.deviceIds.length > 0)
    const byCohort = await call("beacon", "api/v1/firmware/fw-240/devices", { cohort_id: cohort._id, limit: 500 })
    assert.ok(byCohort.body.devices.every((d) => cohort.deviceIds.includes(d.device_id)))
    assert.ok(byCohort.body.meta.counts.all <= cohort.deviceIds.length)
    assert.equal((await call("beacon", "api/v1/firmware/fw-240/devices", { cohort_id: "nope" })).body.meta.total, 0)

    // A partner organisation only sees its own devices to pick from
    const partnerView = await call("beacon", "api/v1/firmware/fw-250b/devices", { state: "available", group: partner, limit: 500 })
    assert.ok(partnerView.body.meta.total < after.body.meta.total)
  } finally {
    for (const d of DEVICES) d.targetFirmware = null
  }
})

test("a request with no handler fails loudly, naming the endpoint", async () => {
  const { status, body } = await call("beacon", "api/v1/no/such/thing")
  assert.equal(status, 501)
  assert.match(body.message, /GET \/no\/such\/thing/)
})

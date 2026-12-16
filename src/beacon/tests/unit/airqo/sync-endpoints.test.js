import test from "node:test"
import assert from "node:assert/strict"
import "../test-env.mjs"

// AirQo's gateway only routes /api/v1/beacon to beacon-api. Any other path reaches Beacon's own
// web server and returns a 404. The services read the host once, so set it before importing them.
Object.assign(globalThis.location, {
  hostname: "beacon.airqo.net",
  href: "https://beacon.airqo.net/",
  protocol: "https:",
  origin: "https://beacon.airqo.net",
})

const { default: authService } = await import("@/services/api-service")
const deviceApi = await import("@/services/device-api.service")

test("on a deployment, every sync goes through the gateway's beacon path", async () => {
  authService.getToken = () => "JWT test-token"
  const calls = []
  globalThis.fetch = async (input, init = {}) => {
    calls.push({ path: new URL(input).pathname, method: init.method, token: init.headers?.Authorization })
    return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } })
  }

  await deviceApi.syncDevices()
  await deviceApi.syncDevicePerformance()
  await deviceApi.syncCohorts()
  await deviceApi.syncThingSpeak(14)
  await deviceApi.syncSites()
  await deviceApi.syncGrids()
  await deviceApi.syncGroups()

  assert.deepEqual(
    calls.map((call) => call.path),
    [
      "/api/v1/beacon/devices/sync",
      "/api/v1/beacon/maintenance/sync-performance",
      "/api/v1/beacon/cohorts/sync",
      "/api/v1/beacon/data-sync/sync-thingspeak",
      "/api/v1/beacon/sites/sync",
      "/api/v1/beacon/grids/sync",
      "/api/v1/beacon/groups/sync",
    ]
  )
  assert.ok(calls.every((call) => call.method === "POST" && call.token === "JWT test-token"))
})

// Staging and PR previews get the same PostHog key as production, so the client stays off on their
// hosts. Own file, so PostHog hasn't loaded in this process.
import test from "node:test"
import assert from "node:assert/strict"
import "../test-env.mjs"
import posthog from "posthog-js"

process.env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test"
Object.assign(window.location, { pathname: "/dashboard/home", search: "", hash: "" })
window.requestIdleCallback = (callback) => setTimeout(callback, 0)

const { identifyUser, isAnalyticsEnabled, isTestServerHost, trackEvent, trackPageview } = await import(
  "@/lib/analytics"
)

test("staging and PR preview hosts are test servers", () => {
  assert.equal(isTestServerHost("staging-beacon.example.org"), true)
  assert.equal(isTestServerHost("beacon-stage.example.org"), true)
  assert.equal(isTestServerHost("feat-x-beacon-preview-abc123-ew.a.run.app"), true)
  assert.equal(isTestServerHost("beacon.example.org"), false)
  assert.equal(isTestServerHost("localhost"), false)
  assert.equal(isTestServerHost(""), false)
})

for (const hostname of ["staging-beacon.example.org", "feat-x-beacon-preview-abc123-ew.a.run.app"]) {
  test(`nothing is loaded or sent on ${hostname}, even with the key set`, async () => {
    window.location.hostname = hostname
    assert.equal(isAnalyticsEnabled(), false)

    trackPageview("/dashboard/home")
    trackEvent("device_viewed")
    identifyUser({ id: "user-1", role: "admin" })
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.equal(posthog.initCalls, 0)
    assert.deepEqual(posthog.captured, [])
    assert.deepEqual(posthog.identified, [])
  })
}

test("a production host still sends", () => {
  window.location.hostname = "beacon.example.org"
  assert.equal(isAnalyticsEnabled(), true)
})

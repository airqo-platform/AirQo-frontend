import test from "node:test"
import assert from "node:assert/strict"
import "../test-env.mjs"

import {
  checkTypeCounts,
  devicesByImpact,
  filterDevices,
  groupFleetIssues,
  issueAgeBuckets,
  issueAction,
  issueImpact,
  longestStreak,
  matchingIssues,
  scoresFromWorstDevices,
  shiftDiagnosisDate,
  silentDeviceIds,
  sortDevices,
  subsystemLabel,
  subsystemNoun,
  summariseDevices,
} from "@/lib/fleet-health"

let seq = 0
const issue = (overrides) => ({
  issue_code: `CODE_${++seq}`,
  check_type: "DATA_GAPS",
  component_name: "communication",
  title: "Data gaps",
  subsystem: "connectivity",
  severity: "LOW",
  description: null,
  is_new: false,
  streak_days: 2,
  streak_start_date: "2026-10-28",
  device_id: "d1",
  device_name: "airqo_d1",
  diagnosis_date: "2026-10-29",
  ...overrides,
})

const ISSUES = [
  issue({ device_id: "d1", device_name: "airqo_d1", subsystem: "battery", component_name: "device_battery", check_type: "LOW_CHARGE_OUTAGE", title: "Outages after low battery voltage", severity: "CRITICAL", streak_days: 4 }),
  issue({ device_id: "d1", device_name: "airqo_d1", subsystem: "battery", component_name: "device_battery", check_type: "METRIC_RATE_EXCEEDED", title: "Battery discharging fast", severity: "HIGH", is_new: true, streak_days: 1 }),
  issue({ device_id: "d2", device_name: "airqo_d2", subsystem: "battery", component_name: "device_battery", check_type: "LOW_CHARGE_OUTAGE", title: "Outages after low battery voltage", severity: "HIGH", streak_days: 3 }),
  issue({ device_id: "d3", device_name: "airqo_d3", subsystem: "sensor", check_type: "METRIC_STUCK", title: "Sensor 1 PM2.5 stuck", severity: "HIGH" }),
  issue({ device_id: "d3", device_name: "airqo_d3", subsystem: "sensor", check_type: "METRIC_STUCK", title: "Sensor 1 PM10 stuck", severity: "HIGH" }),
  issue({ device_id: "d4", device_name: "airqo_d4", subsystem: "sensor", check_type: "SENSOR_DISAGREEMENT", title: "Sensors disagree", severity: "MEDIUM", is_new: true, streak_days: 1 }),
  issue({ device_id: "d1", device_name: "airqo_d1" }),
  issue({ device_id: "d5", device_name: "airqo_d5", severity: "MEDIUM", streak_days: 8 }),
  issue({ device_id: "d6", device_name: "airqo_d6", severity: "CRITICAL", check_type: "METRIC_MISSING", title: "No timestamp readings" }),
]

test("subsystemLabel names known subsystems and tidies the rest", () => {
  assert.equal(subsystemLabel("battery"), "Battery")
  assert.equal(subsystemLabel("Sensor"), "Sensors")
  assert.equal(subsystemLabel("gps_module"), "Gps module")
  assert.equal(subsystemLabel(""), "Other")
  assert.equal(subsystemLabel(null), "Other")
})

test("subsystemNoun reads as the word before 'issues'", () => {
  assert.equal(subsystemNoun("sensor"), "sensor")
  assert.equal(subsystemNoun("GPS_Module"), "gps module")
  assert.equal(subsystemNoun(""), "other")
})

test("groupFleetIssues counts issues, devices, new devices and types per subsystem", () => {
  const groups = groupFleetIssues(ISSUES)
  const battery = groups.find((g) => g.subsystem === "battery")

  assert.equal(battery.issueCount, 3)
  assert.equal(battery.deviceCount, 2)
  assert.equal(battery.newDeviceCount, 1)
  assert.deepEqual(battery.severityCounts, { CRITICAL: 1, HIGH: 2, MEDIUM: 0, LOW: 0 })
  // No `action` on these issues (older API versions): the next steps come from the same wording as the API
  const outageStep =
    "Clean the solar panel and make sure nothing shades it, then check the charger, so the battery lasts the night."
  assert.deepEqual(battery.types, [
    { title: "Outages after low battery voltage", deviceCount: 2, newDeviceCount: 0, action: outageStep },
    {
      title: "Battery discharging fast",
      deviceCount: 1,
      newDeviceCount: 1,
      action: "Test the battery's capacity and plan a replacement if it drains faster than a healthy pack.",
    },
  ])
  assert.equal(battery.action, outageStep)
  assert.deepEqual(battery.impacts, ["gaps"])
})

test("groupFleetIssues carries each finding type's next step and the group's most common one", () => {
  const groups = groupFleetIssues([
    issue({ device_id: "a", subsystem: "battery", title: "Low charge", action: "Check the charging." }),
    issue({ device_id: "b", subsystem: "battery", title: "Low charge", action: "Check the charging." }),
    issue({ device_id: "c", subsystem: "battery", title: "Fast discharge", action: "Test the battery." }),
    // Older API versions send no action: it is worked out from the check and part
    issue({ device_id: "d", subsystem: "battery", title: "Stuck voltage", check_type: "METRIC_STUCK" }),
  ])
  const [battery] = groups
  assert.deepEqual(
    battery.types.map((t) => [t.title, t.action]),
    [
      ["Low charge", "Check the charging."],
      ["Fast discharge", "Test the battery."],
      ["Stuck voltage", "Restart the device; if the reading stays flat, check the battery's connection."],
    ]
  )
  assert.equal(battery.action, "Check the charging.")
  // A stuck battery reading is neither about accuracy nor gaps
  assert.deepEqual(battery.impacts, ["gaps", "other"])
})

test("issueImpact uses the API's impact and otherwise the same rule as the API", () => {
  assert.equal(issueImpact({ check_type: "METRIC_BELOW_MIN", subsystem: "battery", impact: "other" }), "other")
  assert.equal(issueImpact({ check_type: "SENSOR_DISAGREEMENT", subsystem: "sensor" }), "accuracy")
  assert.equal(issueImpact({ check_type: "METRIC_STUCK", subsystem: "Sensor" }), "accuracy")
  assert.equal(issueImpact({ check_type: "METRIC_MISSING", subsystem: "sensor" }), "gaps")
  assert.equal(issueImpact({ check_type: "LOW_CHARGE_OUTAGE", subsystem: "battery" }), "gaps")
  assert.equal(issueImpact({ check_type: "DATA_GAPS", subsystem: "connectivity" }), "gaps")
  assert.equal(issueImpact({ check_type: "DEGRADING_TREND", subsystem: "battery" }), "gaps")
  assert.equal(issueImpact({ check_type: "METRIC_STUCK", subsystem: "battery" }), "other")
  assert.equal(issueImpact({ check_type: "SENSOR_ERROR_MARGIN", subsystem: "probe" }), "accuracy")
  assert.equal(issueImpact({ check_type: "METRIC_ABOVE_MAX", subsystem: "cooling" }), "other")
})

test("issueAction uses the API's action and otherwise the same wording as the API", () => {
  assert.equal(issueAction({ check_type: "METRIC_BELOW_MIN", subsystem: "battery", action: "From the API." }), "From the API.")
  assert.match(issueAction({ check_type: "metric_below_min", subsystem: " Battery " }), /^Check the charging/)
  assert.match(issueAction({ check_type: "METRIC_BELOW_MIN", subsystem: "connectivity" }), /antenna/)
  assert.match(issueAction({ check_type: "METRIC_STUCK", subsystem: "cooling_unit" }), /the cooling unit's connection/)
  assert.equal(
    issueAction({ check_type: "DEGRADING_TREND", subsystem: "sensor" }),
    "Getting worse over the last few days: plan a check of the sensor on the next visit."
  )
  assert.equal(
    issueAction({ check_type: "SOMETHING_NEW", subsystem: "unknown", component_name: "gps_module" }),
    "Look at the gps module on the next visit and compare with the device's recent days."
  )
})

test("devicesByImpact counts each device once per impact", () => {
  // d1: battery and connectivity gaps; d3, d4: sensor accuracy; d6: METRIC_MISSING on connectivity
  assert.deepEqual(devicesByImpact(ISSUES), { accuracy: 2, gaps: 4, other: 0 })
})

test("groupFleetIssues puts the groups with most critical and high issues first", () => {
  // battery: 1 critical + 2 high = 3; sensor: 2 high = 2; connectivity: 1 critical = 1
  assert.deepEqual(groupFleetIssues(ISSUES).map((g) => g.subsystem), ["battery", "sensor", "connectivity"])
})

test("groupFleetIssues breaks urgency ties on critical issues, then devices", () => {
  const groups = groupFleetIssues([
    issue({ device_id: "a", subsystem: "x", severity: "HIGH" }),
    issue({ device_id: "b", subsystem: "y", severity: "CRITICAL" }),
    issue({ device_id: "c", subsystem: "z", severity: "HIGH" }),
    issue({ device_id: "d", subsystem: "z", severity: "LOW" }),
  ])
  assert.deepEqual(groups.map((g) => g.subsystem), ["y", "z", "x"])
})

test("devices with a known health score are visited first, lowest score first", () => {
  const worst = [
    { device_id: "d2", overall_health_score: 22.4, top_cause_code: "COMPONENT_FAULT:device_battery" },
    { device_id: "d1", overall_health_score: 31.5, top_cause_code: "COMPONENT_FAULT:communication" },
  ]
  const groups = groupFleetIssues(ISSUES, worst)
  const battery = groups.find((g) => g.subsystem === "battery")
  assert.deepEqual(battery.devices.map((d) => d.deviceId), ["d2", "d1"])
})

test("a device that sent nothing is still visited first but marked as silent", () => {
  const worst = [
    { device_id: "d6", overall_health_score: 0, lifecycle_state: "NO_DATA", top_cause_code: null },
    { device_id: "d2", overall_health_score: 22.4, lifecycle_state: "LIKELY_FAILURE", top_cause_code: null },
  ]
  assert.equal(summariseDevices(ISSUES, scoresFromWorstDevices(worst))[0].deviceId, "d6")
  assert.deepEqual([...silentDeviceIds(worst)], ["d6"])
})

test("a lowest-scoring device's likely cause counts for the group holding that component", () => {
  const worst = [
    { device_id: "d2", overall_health_score: 22.4, top_cause_code: "COMPONENT_FAULT:device_battery" },
    // d1 has battery issues too, but its likely cause is its communication data gaps
    { device_id: "d1", overall_health_score: 31.5, top_cause_code: "COMPONENT_FAULT:communication" },
    { device_id: "d3", overall_health_score: 40, top_cause_code: null },
  ]
  const count = (subsystem) => groupFleetIssues(ISSUES, worst).find((g) => g.subsystem === subsystem).likelyCauseDeviceCount
  assert.equal(count("battery"), 1)
  assert.equal(count("connectivity"), 1)
  assert.equal(count("sensor"), 0)
})

test("summariseDevices orders each device's issues by severity and finds its longest streak", () => {
  const [d1] = summariseDevices(ISSUES.filter((i) => i.device_id === "d1"))
  assert.equal(d1.worstSeverity, "CRITICAL")
  assert.deepEqual(d1.issues.map((i) => i.severity), ["CRITICAL", "HIGH", "LOW"])
  assert.equal(d1.hasNewIssue, true)
  assert.equal(d1.longestStreakDays, 4)
  assert.equal(d1.healthScore, null)
})

test("sortDevices supports every order", () => {
  const devices = summariseDevices(ISSUES)
  assert.equal(sortDevices(devices, "severity")[0].deviceId, "d1") // critical with 3 issues beats d6's single critical
  assert.equal(sortDevices(devices, "streak")[0].deviceId, "d5")
  assert.equal(sortDevices(devices, "issues")[0].deviceId, "d1")
})

test("filterDevices needs one issue matching all issue filters, and matches text across fields", () => {
  const devices = summariseDevices(ISSUES)
  const ids = (list) => list.map((d) => d.deviceId).sort()

  assert.deepEqual(ids(filterDevices(devices, { checkType: "LOW_CHARGE_OUTAGE" })), ["d1", "d2"])
  assert.deepEqual(ids(filterDevices(devices, { newOnly: true })), ["d1", "d4"])
  // d1's new issue is HIGH, not CRITICAL: no single issue matches both
  assert.deepEqual(ids(filterDevices(devices, { newOnly: true, severity: "CRITICAL" })), [])
  assert.deepEqual(ids(filterDevices(devices, { query: "PM10" })), ["d3"])
  assert.deepEqual(ids(filterDevices(devices, { query: "AIRQO_D5" })), ["d5"])
  assert.equal(filterDevices(devices, {}).length, devices.length)
})

test("checkTypeCounts counts each device once per check", () => {
  const devices = summariseDevices(ISSUES.filter((i) => i.subsystem === "sensor"))
  assert.deepEqual(checkTypeCounts(devices), [
    { checkType: "METRIC_STUCK", deviceCount: 1 },
    { checkType: "SENSOR_DISAGREEMENT", deviceCount: 1 },
  ])
})

test("issueAgeBuckets sorts issues by how many days in a row they were found", () => {
  assert.deepEqual(
    issueAgeBuckets(ISSUES).map((b) => [b.label, b.count]),
    [
      ["Found today", 2],
      ["2–3 days", 5],
      ["4–6 days", 1],
      ["A week or more", 1],
    ]
  )
  // A new issue counts as new whatever its streak says
  assert.equal(issueAgeBuckets([{ is_new: true, streak_days: 5 }])[0].count, 1)
})

test("shiftDiagnosisDate moves across month and year ends in UTC", () => {
  assert.equal(shiftDiagnosisDate("2026-10-29", -1), "2026-10-28")
  assert.equal(shiftDiagnosisDate("2026-11-01", -1), "2026-10-31")
  assert.equal(shiftDiagnosisDate("2026-12-31", 1), "2027-01-01")
})

test("matchingIssues keeps only the issues that match every filter", () => {
  const [d1] = summariseDevices(ISSUES.filter((i) => i.device_id === "d1"))
  assert.deepEqual(matchingIssues(d1, { newOnly: true }).map((i) => i.title), ["Battery discharging fast"])
  assert.deepEqual(matchingIssues(d1, { query: "outages" }).map((i) => i.severity), ["CRITICAL"])
  // A query matching the device itself keeps all of its issues
  assert.equal(matchingIssues(d1, { query: "airqo_d1" }).length, 3)
  // Text and attributes must hold on the same issue: the CRITICAL issue is not the data gap
  assert.deepEqual(matchingIssues(d1, { query: "data gaps", severity: "CRITICAL" }), [])
})

test("longestStreak finds the longest run and when it began", () => {
  assert.deepEqual(
    longestStreak([
      { streak_days: 2, streak_start_date: "2026-10-28" },
      { streak_days: 4, streak_start_date: "2026-10-26" },
    ]),
    { days: 4, since: "2026-10-26" }
  )
  assert.deepEqual(longestStreak([]), { days: 0, since: null })
})

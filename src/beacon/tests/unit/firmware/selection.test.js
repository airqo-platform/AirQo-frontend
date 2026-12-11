import test from "node:test"
import assert from "node:assert/strict"
import "../test-env.mjs"

import { refreshSelection } from "@/lib/selection"

const idOf = (d) => d.device_id

test("selected devices take the copy a refreshed page shows", () => {
  const picked = { device_id: "a", target_firmware: null }
  const elsewhere = { device_id: "b", target_firmware: null }
  const selected = new Map([["a", picked], ["b", elsewhere]])
  // another admin gave "a" a target since it was picked
  const refreshed = { device_id: "a", target_firmware: "v2" }
  const next = refreshSelection(selected, [refreshed, { device_id: "c", target_firmware: null }], idOf)
  assert.notEqual(next, selected)
  assert.equal(next.get("a"), refreshed)
  assert.equal(next.get("b"), elsewhere, "selections on other pages are kept")
  assert.equal(next.has("c"), false, "rows that were not selected stay unselected")
  assert.equal(selected.get("a"), picked, "the old map is not changed")
})

test("the same map comes back when nothing changed", () => {
  const row = { device_id: "a" }
  const selected = new Map([["a", row]])
  assert.equal(refreshSelection(selected, [row], idOf), selected)
  assert.equal(refreshSelection(selected, [], idOf), selected)
  assert.equal(refreshSelection(selected, [{ device_id: "z" }], idOf), selected)
})

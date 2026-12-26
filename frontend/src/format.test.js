import test from "node:test"
import assert from "node:assert/strict"
import { localTime, overdue, safeLink, stages } from "./format.js"

test("the task editor preserves a local time to the minute", () => {
  const timestamp = "2030-02-19T15:45:00.000Z"
  assert.equal(new Date(localTime(timestamp)).toISOString(), timestamp)
  assert.equal(localTime(null), "")
})

test("only unfinished work can be overdue", () => {
  const deadline = "2000-06-01T01:30:00Z"
  assert.equal(overdue({ deadline, status: "completed" }), false)
  assert.equal(overdue({ deadline, status: "review" }), true)
  assert.equal(overdue({ deadline, status: "inprogress" }), true)
})

test("review is separate from completion", () => {
  assert.deepEqual(Object.keys(stages), ["pending", "inprogress", "review", "completed"])
})

test("meeting links must use HTTP or HTTPS", () => {
  assert.ok(safeLink("https://example.org/meet"))
  assert.equal(safeLink("file:///notes"), false)
  assert.equal(safeLink(null), false)
})

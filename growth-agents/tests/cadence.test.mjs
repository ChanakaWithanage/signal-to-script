import assert from "node:assert/strict";
import test from "node:test";
import { isReviewDay } from "../src/cadence.js";

test("review runs every third UTC day through month and year boundaries", () => {
  for (const [date, expected] of [
    ["2026-11-28", false],
    ["2026-12-01", true],
    ["2026-12-03", false],
    ["2026-12-04", true],
    ["2026-12-31", true],
    ["2027-01-01", false],
    ["2027-01-03", true]
  ]) {
    assert.equal(isReviewDay(Date.parse(date + "T08:00:00Z")), expected, date);
  }
});

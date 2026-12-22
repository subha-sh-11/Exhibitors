import assert from "node:assert/strict";
import { test } from "node:test";
import { REGIONS, regionsIn, stateOf, STATES } from "./regions.ts";

test("every region is in one state", () => {
  assert.deepEqual(regionsIn("Telangana"), ["Telangana"]);
  assert.deepEqual(regionsIn("Andhra Pradesh"), ["Andhra Pradesh", "Kurnool", "Eluru"]);
  assert.equal(STATES.flatMap(regionsIn).length, REGIONS.length);
  assert.equal(stateOf("Kurnool"), "Andhra Pradesh");
});

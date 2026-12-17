import assert from "node:assert/strict";
import test from "node:test";
import { officeEmail } from "./sign-in.ts";

test("a username and its full email are the same person", () => {
  assert.equal(officeEmail(" Manager "), "manager@svf.in");
  assert.equal(officeEmail("manager@svf.in"), "manager@svf.in");
  assert.equal(officeEmail("Asha@Example.com"), "asha@example.com");
  assert.equal(officeEmail("  "), "");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { ABILITIES, abilityOf, can, officeRole, ROLES } from "./roles.ts";

test("each role has only its own rights", () => {
  const rights = (r) => ["run", "money", "team"].filter((x) => can(r, x));
  assert.deepEqual(Object.fromEntries(Object.keys(ROLES).map((r) => [r, rights(r)])), {
    admin: ["run", "money", "team"],
    manager: ["run"],
    accountant: ["money"],
    viewer: [],
    rep: [],
  });
});

test("an unknown or missing role can only look", () => {
  for (const v of [null, undefined, "", "user", "Admin", "rep"]) assert.equal(officeRole(v), "viewer");
});

test("every ability on the Team page belongs to someone", () => {
  for (const a of ABILITIES) assert.ok(Object.keys(ROLES).some((r) => abilityOf(r, a.right)), a.what);
});

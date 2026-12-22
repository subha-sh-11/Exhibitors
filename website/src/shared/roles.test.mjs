import assert from "node:assert/strict";
import { test } from "node:test";
import { ABILITIES, ROLES } from "./roles.ts";

test("there are two roles, and the admin can do everything a manager can", () => {
  assert.deepEqual(Object.keys(ROLES), ["admin", "manager"]);
  for (const a of ABILITIES) assert.ok(a.who.includes("admin"), a.what);
  assert.deepEqual(
    ABILITIES.filter((a) => a.who.includes("manager")).map((a) => a.what),
    ["Sign in to the phone app", "Enter shows for their own theatres", "Keep the cash book of their own theatres", "Keep the canteen book of their own theatres"]
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import { filledPct, filledText } from "./seats.ts";

test("seats filled is tickets sold against the seats, and unknown without seats", () => {
  assert.equal(filledPct({ seats: 603, seated: 201 }), 33.3);
  assert.equal(filledPct({ seats: 603, seated: 0 }), 0);
  assert.equal(filledPct({ seats: 0, seated: 0 }), null);
  assert.equal(filledText({ seats: 0, seated: 0 }), "—");
  // More tickets than seats is shown as it is, so the mistake is seen.
  assert.equal(filledText({ seats: 70, seated: 140 }), "200%");
});

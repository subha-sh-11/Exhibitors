import assert from "node:assert/strict";
import test from "node:test";
import { cashOf, readMoneyOut } from "./cash.ts";
import { readOnline } from "./lines.ts";

test("what's left is the opening cash and what came in as cash, less what went out", () => {
  assert.deepEqual(cashOf(1000, 5000.5, 2000, 1500), { opening: 1000, collected: 5000.5, online: 2000, cashIn: 3000.5, moneyOut: 1500, closing: 2500.5 });
  assert.equal(cashOf(0, 100, 0, 400).closing, -300);
});

test("money out needs an amount and what it was for", () => {
  assert.deepEqual(readMoneyOut({ amount: "1500", kind: "wages", note: "  Two   cleaners " }), { ok: true, value: { amount: 1500, kind: "wages", note: "Two cleaners" } });
  for (const amount of ["", 0, -5, 12.5, "abc", 1e9]) assert.equal(readMoneyOut({ amount, kind: "wages" }).ok, false, String(amount));
  assert.match(readMoneyOut({ amount: 100, kind: "bribe" }).error, /what the money was for/);
  assert.match(readMoneyOut({ amount: 100, kind: "other", note: " " }).error, /Write a note/);
});

test("no more can be paid online than the show collected", () => {
  assert.deepEqual(readOnline("900", 1000), { ok: true, value: 900 });
  assert.deepEqual(readOnline("", 0), { ok: true, value: 0 });
  assert.match(readOnline(1001, 1000).error, /more than the show collected/);
});

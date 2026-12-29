import assert from "node:assert/strict";
import test from "node:test";
import { cashOf, readMoneyOut } from "./cash.ts";
import { NO_ONLINE, readOnline, ratesFor, readParking, readParkingRates, USUAL_PARKING } from "./lines.ts";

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
  const none = { online: 0, onlineBy: NO_ONLINE };
  const by = { edc: "300", viben: 200, zomato: "", other: 400 };
  assert.deepEqual(readOnline({ onlineBy: by }, none, 900), { ok: true, value: { online: 900, onlineBy: { edc: 300, viben: 200, zomato: 0, other: 400 } } });
  assert.match(readOnline({ onlineBy: by }, none, 899).error, /more than the show collected/);
  assert.match(readOnline({ onlineBy: { viben: -5 } }, none, 900).error, /Viben must be/);
});

test("an older phone app's total counts as other, and doesn't lose a split already saved", () => {
  const kept = { online: 500, onlineBy: { edc: 300, viben: 0, zomato: 200, other: 0 } };
  assert.deepEqual(readOnline({ online: 500 }, kept, 1000).value, kept);
  assert.deepEqual(readOnline({}, kept, 1000).value, kept);
  assert.deepEqual(readOnline({ online: 700 }, kept, 1000).value, { online: 700, onlineBy: { ...NO_ONLINE, other: 700 } });
  assert.deepEqual(readOnline({}, kept, 400).value, { online: 400, onlineBy: { ...NO_ONLINE, other: 400 } });
});

test("parking is how many of each vehicle at the theatre's rates, as on the parking sheet's 5 November", () => {
  assert.equal(readParking({ vehicles: { car: "4", auto: 3, bike: 118, cycle: "" } }, USUAL_PARKING).value.parking, 2570);
  // An older show's one total stays when no vehicles are counted, and the website sends the lines back.
  assert.deepEqual(readParking({ vehicles: {}, parking: 3820 }, USUAL_PARKING).value, { parking: 3820, vehicles: [] });
  assert.equal(readParking({ vehicles: [{ key: "bike", rate: 999, qty: 5 }], parking: 1 }, USUAL_PARKING).value.parking, 100);
  assert.match(readParking({ vehicles: { car: 1.5 } }, USUAL_PARKING).error, /Cars parked/);
  assert.equal(ratesFor({ ...USUAL_PARKING, bike: 25 }, [{ key: "bike", rate: 20, qty: 5 }]).bike, 20);
  assert.equal(readParkingRates({ car: "40", auto: 30, bike: 20 }).value.cycle, 0);
  assert.match(readParkingRates({ car: -1 }).error, /cars/);
});

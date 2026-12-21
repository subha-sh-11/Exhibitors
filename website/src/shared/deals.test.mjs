import assert from "node:assert/strict";
import test from "node:test";
import { round2 } from "./money.ts";
import { termsText, weekOf, workOut } from "./deals.ts";

const terms = (t) => ({ kind: "share", weekShares: [], guarantee: 0, rent: 0, rentPer: "week", fixed: 0, gstRate: 0, ...t });
const day = (date, gross, gst = 0) => ({ date, gross, gst, nett: gross - gst });
const TODAY = "2026-12-31";
const hires = (w) => w.lines.map((l) => l.hire);

test("weeks run from the booking's first day", () => {
  assert.equal(weekOf("2026-12-04", "2026-12-04"), 1);
  assert.equal(weekOf("2026-12-04", "2026-12-10"), 1);
  assert.equal(weekOf("2026-12-04", "2026-12-11"), 2);
  assert.equal(weekOf("2026-02-27", "2026-03-06"), 2);
});

test("a sliding share is taken on nett, and the last week's share carries on", () => {
  const w = workOut(
    terms({ weekShares: [52.5, 42.5, 40], gstRate: 18 }),
    "2026-12-01",
    [day("2026-12-01", 118000, 18000), day("2026-12-08", 100000), day("2026-12-15", 100000), day("2026-12-29", 100000)],
    TODAY
  );
  assert.deepEqual(hires(w), [52500, 42500, 40000, 40000]);
  assert.equal(w.nett, 400000);
  assert.equal(w.hire, 175000);
  assert.equal(w.gst, 31500);
  assert.equal(w.total, 206500);
});

test("a guarantee is owed first, and only the share above it is added", () => {
  const w = workOut(
    terms({ weekShares: [50], guarantee: 70000 }),
    "2026-12-01",
    [day("2026-12-01", 100000), day("2026-12-08", 100000), day("2026-12-15", 100000)],
    TODAY
  );
  assert.deepEqual(hires(w), [70000, 0, 30000, 50000]);
  assert.equal(w.hire, 150000);
});

test("a guarantee isn't owed before the run starts", () => {
  assert.equal(workOut(terms({ weekShares: [50], guarantee: 70000 }), "2027-01-05", [], TODAY).hire, 0);
});

test("theatre rent is kept for the days played, and the hire can go below zero", () => {
  const rent = terms({ kind: "rent", rent: 70000 });
  assert.equal(workOut(rent, "2026-12-01", [day("2026-12-01", 50000), day("2026-12-02", 30000)], TODAY).hire, 60000);
  assert.equal(workOut(rent, "2026-12-01", [day("2026-12-01", 4000)], TODAY).hire, -6000);
  assert.equal(workOut({ ...rent, rent: 14000, rentPer: "day" }, "2026-12-01", [day("2026-12-01", 50000)], TODAY).hire, 36000);
});

test("a fixed hire doesn't move with the collection", () => {
  assert.deepEqual(hires(workOut(terms({ kind: "fixed", fixed: 25000 }), "2026-12-01", [day("2026-12-01", 900000)], TODAY)), [25000, 0]);
});

test("money rounds to the paisa, the same way below zero", () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(-1.005), -1.01);
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.ok(Object.is(round2(-0.001), 0));
});

test("terms read as they'd be written", () => {
  assert.equal(termsText(terms({ weekShares: [52.5, 42.5], guarantee: 100000 })), "52.5% – 42.5% of nett, minimum guarantee ₹1,00,000");
  assert.equal(termsText(terms({ kind: "rent", rent: 603000 })), "Theatre rent ₹6,03,000 a week");
});

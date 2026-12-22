import assert from "node:assert/strict";
import test from "node:test";
import { readQty, stockOf, walk } from "./canteen.ts";

test("what should be left is the opening and what was bought, less what was sold and wasted", () => {
  assert.deepEqual(stockOf(10, 50, 40, 2, null), { opening: 10, bought: 50, sold: 40, wasted: 2, expected: 18, counted: null, closing: 18, difference: 0 });
  assert.equal(stockOf(1.5, 2.25, 0.5, 0, null).expected, 3.25);
});

test("a count that isn't what should be left becomes the closing, and the difference shows", () => {
  const s = stockOf(10, 50, 40, 2, 15);
  assert.equal(s.closing, 15);
  assert.equal(s.difference, -3);
});

test("each day opens with the closing before it, unless an opening was typed", () => {
  const day = (date, itemId, more) => ({ date, itemId, opening: null, bought: 0, sold: 0, wasted: 0, counted: null, ...more });
  const { days, closing } = walk([
    day("2026-12-03", "tea", { sold: 5 }),
    day("2026-12-01", "tea", { bought: 100, sold: 30 }),
    day("2026-12-02", "tea", { sold: 20, counted: 48 }),
    day("2026-12-02", "chips", { opening: 12, sold: 2 }),
  ]);
  assert.deepEqual(days.map((d) => [d.date, d.itemId, d.opening, d.closing]), [
    ["2026-12-01", "tea", 0, 70],
    ["2026-12-02", "tea", 70, 48],
    ["2026-12-02", "chips", 12, 10],
    ["2026-12-03", "tea", 48, 43],
  ]);
  assert.equal(days[1].difference, -2);
  assert.deepEqual([...closing], [["tea", 43], ["chips", 10]]);
});

test("a number of an item is whole, or has two decimals at most", () => {
  assert.deepEqual(readQty("12", "Sold"), { ok: true, value: 12 });
  assert.deepEqual(readQty(" 2.5 ", "Sold"), { ok: true, value: 2.5 });
  assert.deepEqual(readQty("", "Sold"), { ok: true, value: null });
  for (const v of ["-1", "1.234", "abc", 2e6, -3, 0.001]) assert.equal(readQty(v, "Sold").ok, false, String(v));
});

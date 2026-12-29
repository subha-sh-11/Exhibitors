import assert from "node:assert/strict";
import test from "node:test";
import { gridOf } from "./canteen-grid.ts";
import { perHead, readQty, stockOf, usedBy, walk } from "./canteen.ts";

const went = (more) => ({ opening: 0, bought: 0, sold: 0, used: 0, wasted: 0, counted: null, fresh: false, ...more });

test("what should be left is the opening and what came in, less what was sold and wasted", () => {
  const s = stockOf(went({ opening: 10, bought: 50, sold: 40, wasted: 2 }));
  assert.deepEqual([s.expected, s.closing, s.difference], [18, 18, 0]);
  assert.equal(stockOf(went({ opening: 1.5, bought: 2.25, sold: 0.5 })).expected, 3.25);
});

test("a count that isn't what should be left becomes the closing, and the difference shows", () => {
  const s = stockOf(went({ opening: 10, bought: 50, sold: 40, wasted: 2, counted: 15 }));
  assert.equal(s.closing, 15);
  assert.equal(s.difference, -3);
});

test("fresh food that isn't sold is dumped, and nothing is left for tomorrow", () => {
  const s = stockOf(went({ bought: 50, sold: 37, fresh: true }));
  assert.deepEqual([s.wasted, s.closing, s.difference], [13, 0, 0]);
});

test("raw material goes down by what was made from it, as in the Natraj sheet on 5 November", () => {
  const used = usedBy([
    { madeFrom: "maize", makes: 8.5, sold: 66 },
    { madeFrom: "maize", makes: 11, sold: 111 },
    { madeFrom: "coke", makes: 256, sold: 215 },
    { madeFrom: null, makes: 0, sold: 292 },
  ]);
  assert.equal(stockOf(went({ opening: 513.6876, used: used.get("maize") })).closing, 495.832);
  assert.equal(stockOf(went({ opening: 3.0352, used: used.get("coke") })).closing, 2.1954);
  assert.equal(used.size, 2);
});

test("each day opens with the closing before it, unless an opening was typed", () => {
  const day = (date, itemId, more) => ({ date, itemId, ...went({ opening: null, ...more }) });
  const { days, closing } = walk([
    day("2026-12-03", "tea", { sold: 5 }),
    day("2026-12-01", "tea", { bought: 100, sold: 30 }),
    day("2026-12-02", "tea", { sold: 20, counted: 48 }),
    day("2026-12-02", "chips", { opening: 12, sold: 2 }),
    // A puff bought on a day nobody saved is still there the next day, and dumped then.
    day("2026-12-01", "puff", { bought: 10 }),
    day("2026-12-02", "puff", { bought: 20, sold: 25, fresh: true }),
  ]);
  const of = (id) => days.filter((d) => d.itemId === id).map((d) => [d.date.slice(-2), d.opening, d.closing]);
  assert.deepEqual(of("tea"), [["01", 0, 70], ["02", 70, 48], ["03", 48, 43]]);
  assert.deepEqual(of("chips"), [["02", 12, 10]]);
  assert.deepEqual(of("puff"), [["01", 0, 10], ["02", 10, 0]]);
  assert.equal(days.find((d) => d.itemId === "puff" && d.fresh).wasted, 5);
  assert.deepEqual([...closing].sort(), [["chips", 10], ["puff", 0], ["tea", 43]]);
});

test("each person's spend is the sales over the tickets sold", () => {
  assert.equal(perHead(59020, 1742), 33.88);
  assert.equal(perHead(500, 0), null);
});

test("the sheet has every day between, and stock carries over a day with nothing on it", () => {
  const items = [{ itemId: "tea", name: "Tea", unit: "cups", price: 10, kind: "stock", opening: 50 }];
  const day = (date, closing, sales) => ({ date, itemId: "tea", opening: 0, bought: 0, sold: 0, wasted: 0, closing, difference: 0, sales });
  const rows = gridOf(items, [day("2026-12-03", 30, 100), day("2026-12-01", 40, 100)], { "2026-12-03": 20 });
  assert.deepEqual(rows.map((r) => [r.date, r.closing.get("tea"), r.sales, r.audience]), [["2026-12-01", 40, 100, 0], ["2026-12-02", 40, 0, 0], ["2026-12-03", 30, 100, 20]]);
  assert.deepEqual(gridOf(items, [], {}), []);
});

test("a number of an item is whole, or has two decimals at most", () => {
  assert.deepEqual(readQty("12", "Sold"), { ok: true, value: 12 });
  assert.deepEqual(readQty(" 2.5 ", "Sold"), { ok: true, value: 2.5 });
  assert.deepEqual(readQty("", "Sold"), { ok: true, value: null });
  for (const v of ["-1", "1.234", "abc", 2e6, -3, 0.001]) assert.equal(readQty(v, "Sold").ok, false, String(v));
});

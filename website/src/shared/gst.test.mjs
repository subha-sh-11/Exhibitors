import assert from "node:assert/strict";
import test from "node:test";
import { gstIn, ticketGstRate, ticketTax } from "./gst.ts";

const lines = (prices, first = 1) => prices.map((price, i) => ({ item: `C${i}`, price, qty: i ? 1 : first }));

test("a ticket is 5% up to ₹105 with its GST, 18% above, and always 18% for 3D", () => {
  assert.deepEqual([50, 100, 105, 105.01, 118, 150].map((p) => ticketGstRate(p)), [5, 5, 5, 18, 18, 18]);
  assert.deepEqual([50, 105, 150].map((p) => ticketGstRate(p, true)), [18, 18, 18]);
});

test("canteen carries 5% and parking 18%, inside the amount collected", () => {
  assert.equal(gstIn(1050, 5), 50);
  assert.equal(gstIn(1180, 18), 180);
});

test("a show comes to what the office's own sheet makes it", () => {
  // The worked row of the sheet: 2 tickets at ₹20 and one at every other rate, with ₹5 maintenance.
  const t = ticketTax(
    [...lines([20, 30, 31, 32, 33, 50, 75, 76, 77, 78, 100, 105], 2), ...lines([110, 125, 126, 1267, 128, 129, 131, 132, 130, 150, 177, 250, 277])],
    false,
    5
  );
  assert.deepEqual(t, {
    five: { sold: 13, gross: 727, mc: 65, gst: 31.52, basic: 630.48 },
    eighteen: { sold: 13, gross: 3132, mc: 65, gst: 467.85, basic: 2599.15 },
    mcGst: 19.83,
    mcBasic: 110.17,
    gross: 3859,
    gst: 519.2,
    nett: 3229.63,
  });
});

test("with no maintenance charge, the nett is the gross less GST", () => {
  const t = ticketTax(lines([105, 118]), false, 0);
  assert.deepEqual([t.gst, t.nett, t.mcBasic], [23, 200, 0]);
});

test("a free ticket has no maintenance charge", () => {
  assert.equal(ticketTax(lines([0]), false, 5).nett, 0);
});

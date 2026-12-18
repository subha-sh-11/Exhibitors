import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_LIST, showTotals, startingLines, ticketGstRate, ticketsGst } from "./lines.ts";

test("a ticket is 5% up to ₹100 before GST, which is ₹105 with it, and 18% above", () => {
  assert.deepEqual([50, 100, 105, 105.01, 118, 150].map(ticketGstRate), [5, 5, 5, 18, 18, 18]);
  assert.equal(ticketsGst([{ item: "First class", price: 105, qty: 100 }]), 500);
  assert.equal(ticketsGst([{ item: "Balcony", price: 118, qty: 100 }]), 1800);
  // Each class is taxed at its own price.
  assert.equal(ticketsGst([{ item: "A", price: 105, qty: 1 }, { item: "B", price: 118, qty: 1 }]), 23);
});

test("a show collects its tickets, canteen, parking and other income", () => {
  const t = showTotals({
    tickets: [{ item: "Balcony", price: 118, qty: 10 }],
    canteen: [{ item: "Popcorn", price: 50, qty: 4 }],
    parking: [{ type: "Two-wheeler", rate: 20, vehicles: 3, slots: 100 }],
    other: [{ item: "3D glasses", price: 30, qty: 1 }],
  });
  assert.deepEqual(t, { ticketTotal: 1180, ticketGst: 180, canteenTotal: 200, parkingTotal: 60, otherTotal: 30, income: 1470 });
});

test("a new show lists the theatre's seat classes at the movie's price, with nothing sold", () => {
  const none = { tickets: {}, canteen: {}, parking: {}, other: {} };
  const lines = startingLines({
    theatre: { ...EMPTY_LIST, tickets: [{ item: "Balcony", price: 100 }, { item: "First class", price: 80 }] },
    theatreSavedAt: 1,
    movieHere: EMPTY_LIST,
    movieEverywhere: { ...EMPTY_LIST, tickets: [{ item: "Balcony", price: 150 }] },
    chargedForMovie: none,
    chargedAtTheatre: none,
  });
  assert.deepEqual(lines.tickets, [{ item: "Balcony", price: 150, qty: null }, { item: "First class", price: 80, qty: null }]);
});

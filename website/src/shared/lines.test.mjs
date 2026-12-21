import assert from "node:assert/strict";
import test from "node:test";
import { readAmount, readPriceList, readTickets, showTotals, startingTickets } from "./lines.ts";

test("a show collects its tickets and one amount each for canteen, parking and other income", () => {
  assert.deepEqual(showTotals({ tickets: [{ item: "Balcony", price: 118, qty: 10 }], canteen: 200, parking: 60, other: 30, is3d: false, mc: 0 }), {
    ticketTotal: 1180,
    ticketGst: 180,
    ticketNett: 1000,
    canteenTotal: 200,
    parkingTotal: 60,
    otherTotal: 30,
    income: 1470,
  });
});

test("canteen, parking and other income are whole numbers, and empty is 0", () => {
  for (const [sent, value] of [["", 0], [null, 0], [undefined, 0], [0, 0], ["12500", 12500], [900, 900]]) {
    assert.deepEqual(readAmount(sent, "Canteen"), { ok: true, value });
  }
  for (const sent of [12.5, "12.5", -1, "abc", [5], {}, 1e9]) assert.equal(readAmount(sent, "Canteen").ok, false, JSON.stringify(sent));
});

const PRICES = [{ item: "Balcony", price: 150 }, { item: "First class", price: null }];

test("a phone sends only the number sold: the price is always the admin's", () => {
  assert.deepEqual(readTickets([{ item: "balcony", price: 1, qty: 10 }], PRICES), { ok: true, value: [{ item: "Balcony", price: 150, qty: 10 }] });
  assert.match(readTickets([{ item: "First class", price: 80, qty: 4 }], PRICES).error, /no ticket price yet/);
  assert.match(readTickets([{ item: "Box", price: 80, qty: 4 }], PRICES).error, /isn't a seat class/);
  assert.match(readTickets([{ item: "Balcony", qty: 1.5 }], PRICES).error, /whole number/);
  assert.match(readTickets([{ item: "Balcony", qty: 1 }, { item: "BALCONY", qty: 2 }], PRICES).error, /listed twice/);
});

test("the admin can change a price on a show", () => {
  assert.deepEqual(readTickets([{ item: "Balcony", price: 120, qty: 10 }]), { ok: true, value: [{ item: "Balcony", price: 120, qty: 10 }] });
  assert.match(readTickets([{ item: "Balcony", price: null, qty: 10 }]).error, /Enter the price/);
});

test("a price list keeps ticket prices only", () => {
  const list = readPriceList({ tickets: [{ item: " Balcony ", price: "150" }, { item: "", price: "" }], canteen: [{ item: "Popcorn", price: 80 }] });
  assert.deepEqual(list, { ok: true, value: { tickets: [{ item: "Balcony", price: 150 }] } });
});

test("a new show starts at the movie's price here, else its price everywhere, else the theatre's", () => {
  const list = (prices) => ({ tickets: Object.entries(prices).map(([item, price]) => ({ item, price })) });
  const start = startingTickets({
    theatre: list({ Balcony: 100, "First class": 80, Box: 60 }),
    movieEverywhere: list({ Balcony: 150, "First class": 90 }),
    movieHere: list({ balcony: 170, "First class": null }),
  });
  assert.deepEqual(start, [
    { item: "Balcony", price: 170, qty: null },
    { item: "First class", price: 90, qty: null },
    { item: "Box", price: 60, qty: null },
  ]);
});

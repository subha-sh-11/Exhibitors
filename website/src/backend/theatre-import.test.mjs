import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import { readCentresList } from "./theatre-import.ts";

// A made-up centres list in the same layout as the real one: a multiplex list, then a single-screen list.
const HEAD = ["S.NO", "CENTRE", "THEATRE NAME", "", "RATE", "AUD", "RATE", "AUD", "RATE", "AUD", "H.F.A", "H.F.C"];
const LIST = [
  ["MULTIPLEXES"],
  HEAD,
  [1, "TOWNPET", "STAR CINEMAS SC - 1", "4K", 300, 50, 200, 150, "", "", 200, 45000],
  ["", "", "SCREEN - 2", "2K", 200, 120, "", "", "", "", 120, 24000],
  ["", "", "MORNING SHOWS", "", 100, 120, "", "", "", "", "", ""],
  [2, "HILLSIDE", "GALAXY MINI", "2K", 250, 90, "", "", "", "", 90, 22500],
  ["", "DIST : RIVERDALE DISTRICT", "", "", "", "", "", "", "", "", "", ""],
  [3, "RIVERTOWN", "PLAZA", "2K", 180, 100, 120, 80, "", "", 180, 27600],
  [4, "RIVERTOWN", "NOVA", "2K", 150, 100, "", "", "", "", 100, 15000],
  [],
  ["SINGLE SCREENS"],
  HEAD,
  [1, "TOWNPET", "RAJ TALKIES", "QUBE", 150, 200, 100, 300, 60, 100, 600, 66000],
  [2, "HILLSIDE", "GALAXY MINI", "2K", 250, 90, "", "", "", "", 90, 22500],
  ["", "DIST : RIVERDALE DISTRCT", "", "", "", "", "", "", "", "", "", ""],
  [3, "LAKEVIEW", "SAGAR", "UFO", 120, 400, "", "", "", "", 400, 48000],
];

function book(...sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(wb, { type: "array", bookType: "xlsx" });
}
const read = (opts) => readCentresList(book(["Old film", [HEAD, [1, "X", "OLD ONE", "", 10, 10]]], ["New film", LIST]), opts);
const named = (file, name) => file.theatres.find((t) => t.name === name);

test("reads the newest sheet, unless one is named", () => {
  assert.equal(read().sheet, "New film");
  assert.equal(read({ sheet: "Old film" }).theatres[0].name, "OLD ONE");
  assert.throws(() => read({ sheet: "Nope" }), /no sheet called Nope/);
});

test("a theatre's extra screens are the rows under it, and a show's price isn't a screen", () => {
  const star = named(read({ firstDistrict: "Metro" }), "STAR CINEMAS");
  assert.equal(star.type, "multiplex");
  assert.deepEqual(
    star.screens.map((s) => [s.name, s.seats]),
    [["Screen 1", 200], ["Screen 2", 120]]
  );
  assert.deepEqual(star.screens[0].classes, [
    { name: "Recliner", rate: 300, seats: 50 },
    { name: "Classic", rate: 200, seats: 150 },
  ]);
  assert.match(star.warnings.join(" "), /MORNING SHOWS/);
  assert.equal(star.district, "Metro");
});

test("districts come from DIST rows, and one spelt two ways takes the commoner spelling", () => {
  const file = read({ firstDistrict: "Metro" });
  assert.equal(named(file, "PLAZA").district, "Riverdale District");
  assert.equal(named(file, "SAGAR").district, "Riverdale District");
  assert.equal(named(file, "RAJ TALKIES").district, "Metro");
});

test("the multiplex list's theatres are multiplexes, even with one screen, and classes take its names", () => {
  const file = read();
  const plaza = named(file, "PLAZA");
  assert.equal(plaza.type, "multiplex");
  assert.equal(plaza.screens.length, 1);
  assert.deepEqual(plaza.prices.map((p) => p.name), ["Recliner", "Classic"]);
  assert.equal(named(file, "RAJ TALKIES").type, "single");
  assert.deepEqual(named(file, "RAJ TALKIES").prices, [
    { name: "Balcony", rate: 150 },
    { name: "First class", rate: 100 },
    { name: "Second class", rate: 60 },
  ]);
  assert.deepEqual(named(file, "SAGAR").prices, [{ name: "Balcony", rate: 120 }]);
});

test("a theatre in both lists is kept once", () => {
  const file = read();
  assert.equal(file.theatres.filter((t) => t.name === "GALAXY MINI").length, 1);
  assert.equal(file.duplicates.length, 1);
  assert.match(file.duplicates[0], /^GALAXY MINI, HILLSIDE/);
  assert.equal(file.theatres.length, 6);
});

test("a file without the list's columns is refused", () => {
  assert.throws(() => readCentresList(book(["Sheet1", [["Name", "Phone"], ["A", "1"]]])), /No sheet has the centres list's columns/);
});

test("a multiplex with more rates gets Premium, Economy and Budget", () => {
  const rows = [HEAD, [1, "TOWNPET", "MEGA", "4K", 500, 40, 400, 60, 300, 80, 180, 0], ["", "", "SCREEN - 2", "", 200, 50, 100, 50, "", "", 100, 0]];
  const mega = readCentresList(book(["One list", rows])).theatres[0];
  assert.equal(mega.type, "multiplex");
  assert.deepEqual(mega.prices.map((p) => p.name), ["Recliner", "Premium", "Classic", "Economy", "Budget"]);
});

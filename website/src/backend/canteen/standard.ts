import type { Kind, Unit } from "@/shared/canteen";

// The canteen list most theatres sell from, taken from "CANTEEN-Sheet NATRAJ - Nov-26.xlsx". A theatre can be
// given it in one go, and then changes its own names, prices and recipes. Prices are the ones the sheet's sales
// total uses, which for some items isn't the price in its heading. from is the raw material, and makes how many
// one of it makes: a kg of maize makes 8.5 big popcorns.

type Standard = { name: string; kind: Kind; unit: Unit; price: number; from?: string; makes?: number };

const COKE = "Coke box (BIB)";
const MAIZE = "Popcorn maize";
const CORN = "Sweet corn (raw)";
const FRIES = "French fries (raw)";
const POWDER = "Coffee and tea powder";

export const STANDARD_ITEMS: Standard[] = [
  // Never sold in the sheet's month and given no price there.
  { name: "Popcorn 38 g", kind: "stock", unit: "pcs", price: 0, from: MAIZE, makes: 25 },
  { name: "Coke 350 ml", kind: "stock", unit: "cups", price: 40, from: COKE, makes: 329 },
  { name: "Water bottle ₹30", kind: "stock", unit: "bottles", price: 30 },
  { name: "Water bottle ₹20", kind: "stock", unit: "bottles", price: 20 },
  { name: "Coke 450 ml", kind: "stock", unit: "cups", price: 70, from: COKE, makes: 256 },
  { name: "Popcorn 90 g", kind: "stock", unit: "pcs", price: 110, from: MAIZE, makes: 8.5 },
  { name: "Popcorn 60 g", kind: "stock", unit: "pcs", price: 80, from: MAIZE, makes: 11 },
  { name: "Popcorn 45 g", kind: "stock", unit: "pcs", price: 60, from: MAIZE, makes: 17 },
  { name: "Sweet corn", kind: "stock", unit: "cups", price: 40, from: CORN, makes: 9 },
  { name: "French fries", kind: "stock", unit: "pcs", price: 70, from: FRIES, makes: 8 },
  { name: "Cool drink 300 ml", kind: "stock", unit: "bottles", price: 30 },
  { name: "Fryums", kind: "stock", unit: "packets", price: 30 },
  { name: "Chips", kind: "stock", unit: "packets", price: 30 },
  { name: "Coffee and tea", kind: "stock", unit: "cups", price: 30, from: POWDER, makes: 60 },
  { name: "Egg puff", kind: "fresh", unit: "pcs", price: 40 },
  { name: "Veg puff", kind: "fresh", unit: "pcs", price: 30 },
  { name: "Samosa", kind: "fresh", unit: "pcs", price: 10 },
  { name: COKE, kind: "raw", unit: "boxes", price: 0 },
  { name: MAIZE, kind: "raw", unit: "kg", price: 0 },
  { name: CORN, kind: "raw", unit: "kg", price: 0 },
  { name: FRIES, kind: "raw", unit: "kg", price: 0 },
  { name: POWDER, kind: "raw", unit: "kg", price: 0 },
];

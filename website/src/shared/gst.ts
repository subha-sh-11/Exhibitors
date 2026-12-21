// GST on what a show collects. Every amount here includes its GST. Half of any GST is SGST and half CGST.
//
// Pure rules shared by the server and the pages. No server-only imports.

import { round2 } from "./money.ts";
import type { TicketLine } from "./lines.ts";

/** Canteen sales: 2.5% SGST and 2.5% CGST. */
export const CANTEEN_GST = 5;
/** Parking: 9% SGST and 9% CGST. */
export const PARKING_GST = 18;
/** The GST on the maintenance charge, whatever the ticket's own rate. */
export const MC_GST = 18;
/** The maintenance charge in each ticket's price, in rupees, unless the theatre has its own. */
export const USUAL_MC = 5;

/**
 * GST on a ticket, in percent: 5 up to ₹100 before GST, which is ₹105 with it, and 18 above. Every
 * ticket to a 3D show is 18.
 */
export const ticketGstRate = (price: number, is3d = false): 5 | 18 => (price <= 105 && !is3d ? 5 : 18);

/** The GST inside an amount that includes it. */
export const gstIn = (amount: number, rate: number) => round2((amount * rate) / (100 + rate));

export type RateTax = {
  sold: number;
  gross: number;
  /** The maintenance charge in the gross. */
  mc: number;
  /** GST in the gross once the maintenance charge is out. */
  gst: number;
  /** Before GST, without the maintenance charge. */
  basic: number;
};
export type TicketTax = {
  five: RateTax;
  eighteen: RateTax;
  mcGst: number;
  mcBasic: number;
  gross: number;
  /** All the GST: both rates' and the maintenance charge's. */
  gst: number;
  /** What the theatre and the distributor share: before GST, without the maintenance charge. */
  nett: number;
};

/** A show's tickets worked out the way the daily report lays them out. mc is the maintenance charge per ticket. */
export function ticketTax(lines: TicketLine[], is3d: boolean, mc: number): TicketTax {
  const at = (rate: 5 | 18): RateTax => {
    let [sold, gross, charge] = [0, 0, 0];
    for (const l of lines) {
      const [price, qty] = [Number(l.price) || 0, Number(l.qty) || 0];
      if (ticketGstRate(price, is3d) !== rate) continue;
      sold += qty;
      gross += round2(price * qty);
      charge += Math.min(mc, price) * qty;
    }
    [gross, charge] = [round2(gross), round2(charge)];
    const gst = gstIn(gross - charge, rate);
    return { sold, gross, mc: charge, gst, basic: round2(gross - charge - gst) };
  };
  const [five, eighteen] = [at(5), at(18)];
  const charge = round2(five.mc + eighteen.mc);
  const mcGst = gstIn(charge, MC_GST);
  return {
    five,
    eighteen,
    mcGst,
    mcBasic: round2(charge - mcGst),
    gross: round2(five.gross + eighteen.gross),
    gst: round2(five.gst + eighteen.gst + mcGst),
    nett: round2(five.basic + eighteen.basic),
  };
}

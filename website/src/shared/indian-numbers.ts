// Excel number formats with Indian commas: 1,23,45,678.00 rather than 12,345,678.00.
// Excel has no setting for this, so the format switches at a lakh and at a crore. It can only switch
// twice, so below a lakh, where both ways read the same, it's the usual format.

/** Rupees and paise: 1,23,45,678.00. */
export const INDIAN_MONEY = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;#,##0.00';
/** A whole number: 1,23,456. */
export const INDIAN_COUNT = '[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;#,##0';
/** For a day's figures, which stay under a crore: 0 shows as -, as in the office's own sheet. */
export const INDIAN_MONEY_DASH = '[>=100000]##\\,##\\,##0.00;[=0]"-";#,##0.00';

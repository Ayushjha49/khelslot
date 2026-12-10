// Money travels and is stored as integer paisa (Rs. 1500 = 150000). Rupees exist only in the UI.

const rupeeFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** 150000 → "Rs. 1,500" */
export function formatRupees(paisa: number): string {
  return `Rs. ${rupeeFormatter.format(paisa / 100)}`;
}

/** What the owner typed (rupees) → paisa. Rounded, so 1200.005 can't sneak a fraction through. */
export function rupeesToPaisa(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paisaToRupees(paisa: number): number {
  return paisa / 100;
}

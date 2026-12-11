// Money travels and is stored as integer paisa (Rs. 1500 = 150000). Rupees exist only in text
// people read (emails here, the UI in the frontend's own copy of this helper).

const rupeeFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** 150000 → "Rs. 1,500" */
export function formatRupees(paisa: number): string {
  return `Rs. ${rupeeFormatter.format(paisa / 100)}`;
}

/** One bar, already formatted by the caller: the chart only draws, it never formats data itself. */
export type BarChartRow = {
  label: string; // x-axis tick ("Dec 11", "6 PM")
  value: number; // bar height
  tooltipTitle: string;
  tooltipValue: string;
};

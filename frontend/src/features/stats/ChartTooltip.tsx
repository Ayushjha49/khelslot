import type { TooltipContentProps } from 'recharts';

import type { BarChartRow } from './bar-chart-row';

type ChartTooltipProps = Pick<TooltipContentProps<number, string>, 'active' | 'payload'>;

/** The hover card on a bar: styled with our tokens instead of Recharts' default box. */
export function ChartTooltip({ active, payload }: ChartTooltipProps) {
  // Recharts hands back the hovered data row on payload[0].payload, typed loosely by the library.
  const row = payload?.[0]?.payload as BarChartRow | undefined;
  if (!active || !row) return null;
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-xl shadow-shadow/10">
      <p className="font-semibold text-ink">{row.tooltipTitle}</p>
      <p className="text-muted">{row.tooltipValue}</p>
    </div>
  );
}

import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Card } from '../../components/Card';
import { useTheme } from '../../hooks/useTheme';
import { readThemeColor } from '../../lib/theme-color';
import type { BarChartRow } from './bar-chart-row';
import { ChartTooltip } from './ChartTooltip';

type BarChartCardProps = {
  title: string;
  description: string;
  rows: BarChartRow[];
  formatValueAxis: (value: number) => string;
  /** The same numbers as a table, for screen readers and anyone who prefers to read them. */
  table: ReactNode;
};

/**
 * A single-series bar chart in a card. One series, so no legend; the title says what it is.
 * Bars are accent-ink (olive): the lime accent is only 1.3:1 on white, too faint for a mark.
 */
export function BarChartCard({
  title,
  description,
  rows,
  formatValueAxis,
  table,
}: BarChartCardProps) {
  // Subscribing re-renders the chart when the theme changes, so it reads the new colours.
  useTheme();
  const barColor = readThemeColor('accent-ink');
  const gridColor = readThemeColor('border');
  const axisColor = readThemeColor('muted');

  return (
    <Card className="space-y-3 p-5">
      <div>
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        <p className="text-sm text-muted">{description}</p>
      </div>
      {/* The SVG is decorative for screen readers: the table below carries the same numbers. */}
      <div className="h-60" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={gridColor} />
            <XAxis
              dataKey="label"
              tick={{ fill: axisColor, fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              minTickGap={12}
            />
            <YAxis
              tickFormatter={formatValueAxis}
              tick={{ fill: axisColor, fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              width={56}
            />
            <Tooltip
              cursor={{ fill: gridColor, opacity: 0.5 }}
              content={({ active, payload }) => <ChartTooltip active={active} payload={payload} />}
            />
            <Bar dataKey="value" fill={barColor} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-accent-ink">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">{table}</div>
      </details>
    </Card>
  );
}

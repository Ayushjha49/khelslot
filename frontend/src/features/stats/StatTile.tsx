import { Card } from '../../components/Card';

type StatTileProps = { label: string; value: string; detail?: string };

/** One headline number: a label, the number, and a quiet line of context. */
export function StatTile({ label, value, detail }: StatTileProps) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold text-ink">{value}</p>
      {detail && <p className="mt-0.5 text-xs text-muted">{detail}</p>}
    </Card>
  );
}

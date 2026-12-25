import { Card } from "@core/ui/card";

/** One total on a horse's or rider's page: what it is, the number, and a short note. */
export function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card className="grid content-start gap-1.5">
      <p className="text-[14.5px] font-semibold text-muted">{label}</p>
      <p className="text-[26px] font-bold leading-none tracking-[-0.02em] num">{value}</p>
      {note && <p className="text-[14px] text-muted">{note}</p>}
    </Card>
  );
}

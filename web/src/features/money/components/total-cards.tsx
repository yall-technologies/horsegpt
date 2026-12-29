import { Card } from "@core/ui/card";
import { dollars } from "../domain/dollars";

export function TotalCards({ moneyIn, moneyOut }: { moneyIn: number; moneyOut: number }) {
  const rows = [["Money in", moneyIn, "total-in"], ["Money out", moneyOut, "total-out"], ["What is left", moneyIn - moneyOut, "total-left"]] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {rows.map(([label, cents, id]) => <Card key={id}><p className="text-muted">{label}</p><p className="num text-[28px] font-semibold" data-testid={id}>{dollars(cents)}</p></Card>)}
    </div>
  );
}

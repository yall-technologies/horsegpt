import { Card } from "@core/ui/card";
import { dollars } from "../domain/dollars";

export function WorthTotals({ own, owe, difference }: { own: number; owe: number; difference: number }) {
  const rows = [["You own", own, "worth-own"], ["You owe", owe, "worth-owe"], ["Difference", difference, "worth-difference"]] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {rows.map(([label, cents, id]) => <Card key={id}><p className="text-muted">{label}</p><p className="num text-[28px] font-semibold" data-testid={id}>{dollars(cents)}</p></Card>)}
    </div>
  );
}

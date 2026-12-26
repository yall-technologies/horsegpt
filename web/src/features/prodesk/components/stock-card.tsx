import type { Choice } from "@core/desk/choices";
import { Fold } from "@core/desk/bits";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { onHand, stockMarks } from "../domain/stock";
import type { Stock } from "../domain/types";
import { MoveForm } from "./move-form";
import { StockForm } from "./stock-form";

type Props = { item: Stock; page: string; horses: Choice[]; today: string; soon: number; drugLog: boolean };

export const StockCard = ({ item: s, page, horses, today, soon, drugLog }: Props) => (
  <Card className="grid gap-3">
    <h2 className="text-[19px] long-text">{s.name}{s.lot ? `, lot ${s.lot}` : ""}</h2>
    <p><strong>{onHand(s)}</strong> on hand</p>
    <div className="flex flex-wrap gap-2">{stockMarks(s, today, soon).map((m) => <Badge key={m.words} tone={m.tone}>{m.words}</Badge>)}</div>
    <div className="flex flex-wrap gap-2">
      <ButtonLink size="sm" href={`/pro/stock/${s.id}?page=${page}`} icon="clock">See the log</ButtonLink>
      {s.label_text && <ButtonLink size="sm" href={`/print/pro/label/${s.id}`} icon="doc">Print the label</ButtonLink>}
    </div>
    <Fold title={`Count ${s.name} in or out`}><MoveForm item={s} horses={horses} /></Fold>
    <Fold title={`Change ${s.name}`}><StockForm page={page} item={s} drugLog={drugLog} /></Fold>
  </Card>
);

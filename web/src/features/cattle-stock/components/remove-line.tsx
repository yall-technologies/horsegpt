// The trash button on one line of a record.
import { removeLineAction } from "../actions/remove-line";
import { StockForm } from "./stock-form";

export function RemoveLine({ row, table, label }: { row: string; table: "use" | "health" | "care" | "weight" | "breeding" | "sale"; label: string }) {
  return <StockForm action={removeLineAction} hidden={{ row, table }} inline size="icon" variant="ghost" icon="trash" className="justify-end" submit={<span className="sr-only">{label}</span>} />;
}

import { NumberRow } from "@core/desk/bits";
import { moneyText } from "../domain/money";
import type { Board } from "../domain/types";

export const DayNumbers = ({ board: b, page }: { board: Board; page: string }) => (
  <NumberRow items={[
    { label: "Stops this day", value: b.stops }, { label: "Stops done", value: b.done },
    { label: "Horses", value: b.horses, href: `/pro/horses?page=${page}` }, { label: "Due soon", value: b.due, href: `/pro/horses?page=${page}&show=due` },
    { label: "Visits not finished", value: b.drafts }, { label: "Not paid", value: moneyText(b.unpaid_cents) },
    { label: "Papers running out", value: b.papers_ending, href: `/pro/papers?page=${page}` },
  ]} />
);

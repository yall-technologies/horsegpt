import { Badge } from "@core/ui/badge";
import type { BoardLine } from "../domain/live-board";
import { averageOf, cashLines, cashWords, projectedPay, topMoney, type PayDivision } from "../domain/rounds";
import { NUM } from "../config/limits";
import { Block, Line } from "./frame";
import { usd } from "./format";

// W36 (R22): for each class, the average across go-rounds, the projected pay table (labelled projected) and the
// time needed to cash in each division; then top money at the event. Each part has its own Admin switch.
const CENTS = 100;
type Show = { pay: boolean; timeNeeded: boolean; topRows: number };

export function RoundsPanel({ lines, divisions, show }: { lines: BoardLine[]; divisions: PayDivision[]; show: Show }) {
  const classes = [...new Map(lines.map((l) => [l.classId, l.className ?? "Class not named"])).entries()];
  const money = topMoney(lines, show.topRows);
  return (
    <>
      {classes.map(([id, name]) => {
        const own = lines.filter((l) => l.classId === id);
        const avg = new Set(own.map((l) => l.goRound)).size > 1 ? averageOf(own) : [];
        const divs = divisions.filter((d) => d.class_id === id);
        const cash = show.timeNeeded ? cashLines(own, divs) : [];
        const pays = show.pay ? divs.map((d) => ({ d, pay: projectedPay(d) })).filter((x) => x.pay) : [];
        if (!avg.length && !cash.length && !pays.length) return null;
        return (
          <Block key={id} title={`${name}: average and pay`}>
            {avg.length ? (
              <ol className="divide-y divide-line" aria-label="Average">{avg.map((a) => (
                <Line key={`${a.rider}|${a.horse}`}><span className="w-12 font-semibold num">{a.place}</span>
                  <span className="flex-1">{a.rider}{a.horse ? <span className="text-muted"> on {a.horse}</span> : null}</span>
                  <span className="num">{a.total.toFixed(NUM.timeDecimals)} s on {a.gos}</span></Line>
              ))}</ol>
            ) : null}
            {cash.map((c) => <p key={c.division}>{cashWords(c, NUM.timeDecimals)}</p>)}
            {pays.map(({ d, pay }) => (
              <div key={d.division} className="grid gap-1">
                <p className="font-semibold">{d.division} pay <Badge tone="warn">Projected until official</Badge></p>
                <p className="num text-[14.5px]">{pay!.map((c, i) => `${i + 1}: ${usd(c / CENTS)}`).join(" · ")}</p>
              </div>
            ))}
          </Block>
        );
      })}
      {money.length ? (
        <Block title="Top money here" n={money.length}>
          <ol className="divide-y divide-line">{money.map((m) => <Line key={m.rider}><span className="flex-1">{m.rider}</span><span className="num">{usd(m.cents / CENTS)}</span></Line>)}</ol>
        </Block>
      ) : null}
    </>
  );
}

import Link from "next/link";
import { answerSameHorse } from "@/lib/data/same-horse-actions";
import { entityHref } from "@/lib/entity-core";
import { otherLine, type SameHorseAsk } from "@/lib/same-horse-core";
import { Button, Card } from "@core/ui";

/** One question for a rider: their horse, and another page with the same barn name. */
export function SameHorseCard({ ask }: { ask: SameHorseAsk }) {
  return (
    <Card className="grid gap-3">
      <div className="grid min-w-0 gap-0.5">
        <p className="font-semibold leading-snug long-text">
          Is <Link href={entityHref("horse", ask.other)}>{ask.name}, ridden by {ask.other_riders ?? "someone else"}</Link>, the same horse as your <Link href={entityHref("horse", ask.mine)}>{ask.name}</Link>?
        </p>
        <p className="text-[14.5px] text-muted tabular-nums long-text">{otherLine(ask)}</p>
      </div>
      <form action={answerSameHorse} className="grid gap-2 sm:grid-cols-2">
        <input type="hidden" name="mine" value={ask.mine} />
        <input type="hidden" name="other" value={ask.other} />
        <Button type="submit" name="answer" value="different" className="whitespace-normal!">No, different horse</Button>
        <Button type="submit" name="answer" value="same" variant="primary" className="whitespace-normal!">Yes, same horse</Button>
      </form>
      <p className="text-[14px] text-muted">The two pages join once the other rider or HorseGPT staff agree. Not sure? Leave it.</p>
    </Card>
  );
}

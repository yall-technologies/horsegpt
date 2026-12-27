import "server-only";
import { shortDate } from "@/lib/care-dates";
import { ActionForm } from "@/components/community/action-form";
import { dollars, facts } from "@core/forms/show";
import { Badge } from "@core/ui";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { dropRepeat } from "../actions/drop-repeat";
import { sendRepeat } from "../actions/send-repeat";
import { everyWords } from "../config/limits";
import { repeatPrices } from "../data/mine";
import { wordsFor } from "../data/call";
import { lineWords } from "../domain/lines";
import type { Repeat } from "../domain/types";
import { CARD } from "./counter-frame";
import { RepeatForm, type RepeatChoices } from "./repeat-form";

/** The orders a member sends again and again, with today's price on the button. */
export async function RepeatsPart({ rows, c, today }: { rows: Repeat[]; c: RepeatChoices; today: string }) {
  const prices = await repeatPrices(rows);
  return (
    <>
      {!rows.length && <p className="text-muted">None yet. Save one and send it with a tap.</p>}
      <ul aria-label="Repeat orders" className="grid gap-3">
        {rows.map((x) => {
          const price = prices.get(x.id), area = c.areas.find((z) => z.id === x.zone_id);
          return (
            <li key={`${x.id}-${x.next_on}`} className={CARD}>
              <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 basis-40 text-[17px] long-text">{x.name}</h3>{x.paused ? <Badge tone="warn">On hold</Badge> : x.next_on <= today && <Badge tone="teal">Due</Badge>}</div>
              <p className="long-text">{lineWords(x.lines, c.sizes)}</p>
              <p className="text-[15px] text-muted">{facts(everyWords(x.every_days), `next ${shortDate(x.next_on, today)}`, area ? `delivered: ${area.name}` : "you pick it up", x.on_account && "on your house account", x.auto && x.max_cents !== null && `sends itself up to ${dollars(x.max_cents)}`)}</p>
              {x.problem && <p className="font-semibold long-text"><span>It wasn&apos;t sent:</span> {wordsFor(x.problem) ?? "Something went wrong. Look it over and send it by hand."}</p>}
              {price?.cents != null ? <ActionForm action={sendRepeat} submit={`Send it now, ${dollars(price.cents)}`} hidden={{ repeat: x.id, seen: String(price.cents) }} /> : <p role="alert" className="font-semibold">{price?.problem ?? "The price couldn't be worked out. Try again."}</p>}
              <MoreBox title="Change it"><RepeatForm c={c} x={x} /></MoreBox>
              <SureForm action={dropRepeat} hidden={{ repeat: x.id }} label="Remove" sure="Tap again to remove" />
            </li>
          );
        })}
      </ul>
      <MoreBox key={rows.length} title="Add a repeat order"><RepeatForm c={c} /></MoreBox>
    </>
  );
}

import { shortDate } from "@/lib/care-dates";
import { ActionForm } from "@/components/community/action-form";
import { dollars, facts } from "@core/forms/show";
import { Badge } from "@core/ui";
import { MoreBox } from "@core/ui/more-box";
import { stepSpecial } from "../actions/step-special";
import { PAST_SHOWN, SPECIAL_WORDS } from "../config/limits";
import type { Special } from "../domain/types";
import { CARD } from "./counter-frame";
import { CallOff, PickedUp, SpecialForm } from "./special-forms";

type Props = { shop: string; rows: Special[]; accounts: { id: string; name: string }[]; today: string };
const open = (x: Special) => x.status === "ordered" || x.status === "arrived";

function One({ x, shop, accounts, today }: { x: Special } & Omit<Props, "rows">) {
  const total = x.price_cents * x.qty, late = x.status === "ordered" && x.due_on !== null && x.due_on < today;
  return (
    <li className={CARD}>
      <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 basis-40 text-[17px] long-text">{x.qty > 1 && `${x.qty} × `}{x.what}</h3><Badge tone={x.status === "arrived" ? "ok" : "neutral"}>{SPECIAL_WORDS[x.status]}</Badge>{late && <Badge tone="warn">Late</Badge>}</div>
      <p className="long-text"><span>For</span> <span className="font-semibold">{x.buyer}</span>{x.phone && ` · ${x.phone}`}</p>
      <p className="text-[15px] text-muted long-text">{facts(`${dollars(total)} before tax`, x.deposit_cents > 0 && `${dollars(x.deposit_cents)} deposit ${x.deposit_back ? "given back" : "paid"}`, x.vendor && `from ${x.vendor}`, x.due_on && open(x) && `due ${shortDate(x.due_on, today)}`)}</p>
      {x.note && <p className="whitespace-pre-line text-[15px] long-text">{x.note}</p>}
      {open(x) && (
        <>
          <ActionForm key={x.status} action={stepSpecial} variant={x.status === "ordered" ? "primary" : "secondary"} submit={x.status === "ordered" ? "It's here" : "It isn't here yet"} hidden={{ special: x.id, to: x.status === "ordered" ? "arrived" : "ordered" }} />
          <MoreBox title="They picked it up"><PickedUp special={x.id} charge={accounts.some((a) => a.id === x.account_id)} left={dollars(total - x.deposit_cents)} /></MoreBox>
          <MoreBox title="Change it"><SpecialForm shop={shop} x={x} accounts={accounts} /></MoreBox>
          <MoreBox title="Call it off"><CallOff special={x.id} deposit={x.deposit_cents > 0 ? dollars(x.deposit_cents) : null} /></MoreBox>
        </>
      )}
    </li>
  );
}
/** Things ordered in for one buyer. What came in is on top. */
export function SpecialsPart({ rows, ...rest }: Props) {
  const now = rows.filter(open).sort((a, b) => a.status.localeCompare(b.status) || (a.due_on ?? "9").localeCompare(b.due_on ?? "9")), past = rows.filter((x) => !open(x)).slice(0, PAST_SHOWN);
  return (
    <>
      <MoreBox key={rows.length} title="Add a special order"><SpecialForm shop={rest.shop} accounts={rest.accounts} /></MoreBox>
      {now.length ? <ul aria-label="Special orders" className="grid gap-3">{now.map((x) => <One key={x.id} x={x} {...rest} />)}</ul> : <p className="text-muted">Nothing on order for anyone.</p>}
      {past.length > 0 && <MoreBox title="Picked up and called off"><ul className="grid gap-3">{past.map((x) => <One key={x.id} x={x} {...rest} />)}</ul></MoreBox>}
    </>
  );
}

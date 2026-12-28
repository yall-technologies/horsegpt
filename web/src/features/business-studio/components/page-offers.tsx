import { DeskForm } from "@core/desk/desk-form";
import { longDate } from "@/lib/care-dates";
import { takeOffer } from "../actions/take-offer";
import { liveOffers, type LiveOffer } from "../data/offers";
import { studioSwitches } from "../data/switches";
import { offerValue } from "../domain/offer";

const Pass = ({ o }: { o: LiveOffer }) => o.my_used
  ? <p className="text-muted">You used this one.</p>
  : <p>Show this when you pay: <strong className="num text-[22px] tracking-[0.15em]">{o.my_pass}</strong></p>;

/** Offers running on a page today. Shows nothing at all when there are none. */
export async function PageOffers({ page, mine }: { page: string; mine: boolean }) {
  if (!(await studioSwitches()).offers) return null;
  const { rows } = await liveOffers(page);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="offers" className="grid gap-3">
      <h2 id="offers">Offers</h2>
      <ul className="grid gap-3">
        {rows.map((o) => (
          <li key={o.id} className="grid gap-2 rounded-[16px] border-[1.5px] border-gold-line bg-gold-soft p-4">
            <p className="text-[20px] font-bold long-text">{offerValue(o)}: {o.title}</p>
            {o.details && <p className="whitespace-pre-wrap long-text">{o.details}</p>}
            <p className="text-[14.5px]">{[o.ends_on && `Until ${longDate(o.ends_on)}`, o.left_over !== null && `${o.left_over} left`, o.followers_only && "For followers"].filter(Boolean).join(". ")}</p>
            {o.my_pass && !(o.my_used && o.can_save && !mine) && <Pass o={o} />}
            {o.can_save && !mine && <DeskForm action={takeOffer} submit={o.my_used ? "Save it again" : "Save this offer"} small hidden={{ offer: o.id }} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

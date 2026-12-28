import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";
import { youngRiderLinks } from "../../data/live-link";

/** For a linked parent: the live location links their young riders have on. Nothing on means nothing here. */
export async function YoungRiderLinks({ time }: { time: (iso: string) => string }) {
  const links = await youngRiderLinks();
  if (links.failed) return <ErrorState title="Your young riders' live links didn't load." body="Reload the page to try again." />;
  if (!links.rows.length) return null;
  return (
    <section aria-labelledby="young-h" className="grid gap-3">
      <h2 id="young-h">Live links your young riders have on</h2>
      <ul className="grid gap-2">
        {links.rows.map((k) => (
          <li key={k.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-3">
            <p className="font-semibold">{k.rider_name}</p>
            <p className="text-[15px] text-muted">On since {time(k.started_at)}. It ends by {time(k.expires_at)}.</p>
            <p><Link href={`/live/${k.token}`}>See where they are</Link></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

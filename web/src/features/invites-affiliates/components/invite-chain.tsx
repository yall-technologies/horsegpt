import Link from "next/link";
import { Icon } from "@/components/ui";
import type { ChainLink } from "../domain/types";

/** "How you got here": who invited you, and who invited them, up to the top. */
export function InviteChain({ chain, failed, isAdmin }: { chain: ChainLink[]; failed: boolean; isAdmin: boolean }) {
  return (
    <section aria-labelledby="chain" className="grid gap-3">
      <h2 id="chain">How you got here</h2>
      {failed ? <p role="alert" className="error-box">This didn&rsquo;t load. Reload the page to try again.</p> : chain.length === 0 ? (
        <p className="text-muted">You joined from a setup invite{isAdmin ? " as an admin" : ""}.</p>
      ) : (
        <ol className="grid gap-0 border-l-[3px] border-line pl-4">
          {chain.map((l) => (
            <li key={l.user_id} className="flex min-h-12 items-center gap-2">
              <Icon name="user" size={18} className="text-muted" />
              {l.handle ? <Link href={`/members/${l.handle}`} className="font-semibold">{l.display_name}</Link> : <span className="font-semibold">{l.display_name}</span>}
              <span className="text-[14.5px] text-muted">{l.depth === 1 ? "invited you" : `${l.depth} steps up`}</span>
            </li>
          ))}
          <li className="flex min-h-12 items-center gap-2 font-semibold"><Icon name="check" size={18} className="text-teal" />You</li>
        </ol>
      )}
    </section>
  );
}

import Link from "next/link";
import { Icon } from "@core/ui";
import type { CreatorBits } from "./creator-data";
import { OneTap } from "./creator-forms";

// Under a post: the paid partnership label, Marketplace links, hype and gift (W40). No money amounts shown.
export function CreatorBar({ postId, bits }: { postId: string; bits: CreatorBits }) {
  const any = bits.sponsor_name || bits.links.length || bits.hype_on || bits.hypes > 0 || bits.gifts_open || bits.fans_only;
  if (!any) return null;
  return (
    <div className="grid gap-2">
      {bits.fans_only && <p className="text-[14px] font-semibold text-muted">Fan Club only</p>}
      {bits.sponsor_name && <p className="text-[14.5px]">Paid partnership with <strong>{bits.sponsor_name}</strong></p>}
      {bits.links.length > 0 && (
        <ul aria-label="Marketplace links" className="flex flex-wrap gap-2">
          {bits.links.map((l) => <li key={l.ref}><Link href={`/market/${encodeURIComponent(l.ref)}`} className="inline-flex min-h-12 items-center gap-1.5 font-semibold"><Icon name="link" size={18} />{l.label}</Link></li>)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {bits.hype_on && !bits.i_hyped && <OneTap what="hype" hidden={{ post: postId }} label={bits.hypes > 0 ? `Hype · ${bits.hypes}` : "Hype"} />}
        {bits.i_hyped && <p className="text-[14.5px] font-semibold">You hyped this{bits.hypes > 1 ? ` · ${bits.hypes}` : ""}</p>}
        {!bits.hype_on && !bits.i_hyped && bits.hypes > 0 && <p className="text-[14.5px] text-muted">{bits.hypes} hypes</p>}
        {bits.gifts_open && <Link href={`/gift/${postId}`} className="inline-flex min-h-12 items-center gap-1.5 px-2 font-semibold"><Icon name="heart" size={18} />Send a gift</Link>}
      </div>
    </div>
  );
}

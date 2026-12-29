import Link from "next/link";
import { ShareOut } from "@/components/social/share-out";
import { CopyButton } from "@core/ui/copy-button";
import { BizForm, Fold, TextField } from "@features/directory-services";
import { Badge, ButtonLink } from "@core/ui";
import { saveAddress } from "../actions/save-address";
import { homeOfMine, SHARE_NOTE, seenText, shareOf, shortStart, sortText, type MyPage } from "../domain/pages";
import { ShareCode } from "./share-code";

const SHORTEST = 3, LONGEST = 60;
/** One page I run: who sees it, its address, and every way to hand it to somebody. */
export function MyPageCard({ p }: { p: MyPage }) {
  const path = shareOf(p);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={homeOfMine(p)} className="text-[18px] font-semibold long-text">{p.name}</Link>
        <Badge>{sortText(p.sort_of)}</Badge><Badge tone={p.seen_by === "owner" ? "warn" : "teal"}>{seenText(p.seen_by)}</Badge>
      </div>
      {p.place && <p className="text-[15px] text-muted long-text">{p.place}</p>}
      <p className="break-all text-[15.5px]"><span className="text-muted">Address </span><strong>{path}</strong></p>
      <div className="flex flex-wrap items-start gap-2">
        <CopyButton path={path} label="Copy link" /><ShareOut path={path} what={p.name} note={SHARE_NOTE} />
        {p.kind === "page" && p.slug && <ButtonLink href={`/profiles/${p.slug}/edit`} size="sm">Change page</ButtonLink>}
      </div>
      {!p.fixed && (
        <Fold title={p.address ? "Change the short address" : "Pick a short address"}>
          <BizForm action={saveAddress} submit="Save address" hidden={{ kind: p.kind, id: p.id }} variant="secondary">
            <TextField label={`Address after ${shortStart(p)}`} aria-label={`Address after ${shortStart(p)} for ${p.name}`} name="address" required minLength={SHORTEST} maxLength={LONGEST} defaultValue={p.address ?? ""} placeholder={p.kind === "horse" ? "your-horse-name" : "your-farm-name"} autoCapitalize="none" />
          </BizForm>
          <p className="text-[15px] text-muted">Letters, numbers and dashes. Links and codes with the old address keep working.</p>
          {p.old.length > 0 && <p className="text-[15px] text-muted long-text">Also opens this page: {p.old.map((o) => shortStart(p) + o).join(", ")}</p>}
        </Fold>
      )}
      <Fold title="Code to scan"><ShareCode path={path} name={p.name} file={`${p.address ?? p.slug ?? "horse"}-code`} /></Fold>
    </li>
  );
}

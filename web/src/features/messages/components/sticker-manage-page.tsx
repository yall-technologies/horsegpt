import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { Photo } from "@core/ui/photo";
import { stickerPacks } from "../services/sticker-packs";
import { amAdmin } from "../services/am-admin";
import { stickerAdminAction } from "../actions/sticker-admin-action";
import { StickerUpload } from "./sticker-upload";

export const stickersMetadata: Metadata = { title: "Stickers" };

// /messages/stickers: the sticker packs members can send. Admins add packs and stickers, turn packs on or off and
// remove stickers (each change logged); everyone else sees the packs that are on.
export async function StickerManagePage() {
  const [packs, admin] = await Promise.all([stickerPacks(), amAdmin()]);
  const tool = (name: string, id: string) => <><input type="hidden" name="tool" value={name} /><input type="hidden" name="id" value={id} /></>;
  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>
      <h1 className="text-[24px]">Stickers</h1>
      {admin && (
        <form action={stickerAdminAction} className="flex flex-wrap items-end gap-2 rounded-[16px] border border-line bg-card p-4">
          <input type="hidden" name="tool" value="pack" />
          <label className="grid flex-1 gap-1 font-semibold">New pack
            <input name="name" required maxLength={60} className="input min-h-12 font-normal" placeholder="Barn life" />
          </label>
          <button type="submit" className="btn btn-primary min-h-12">Add pack</button>
        </form>
      )}
      {packs.length === 0 && <EmptyState icon="image" title="No sticker packs yet" body={admin ? "Add a pack, then add pictures to it." : "Stickers show here once an admin adds them."} />}
      {packs.map((p) => (
        <section key={p.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4" aria-label={p.name}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px]">{p.name}{!p.active && <span className="ml-2 text-[14px] text-muted">(off)</span>}</h2>
            {admin && (
              <form action={stickerAdminAction}>{tool("pack", p.id)}<input type="hidden" name="active" value={p.active ? "0" : "1"} />
                <button type="submit" className="btn btn-secondary min-h-11">{p.active ? "Turn off" : "Turn on"}</button>
              </form>
            )}
          </div>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {p.items.map((s) => (
              <li key={s.id} className="grid justify-items-center gap-1 text-center text-[13px]">
                {s.url && <Photo src={s.url} alt={s.label} className="h-16 w-16 object-contain" />}
                <span>{s.label}</span>
                {admin && <form action={stickerAdminAction}>{tool("remove", s.id)}<button type="submit" className="btn btn-ghost min-h-11 text-[13px]">Remove</button></form>}
              </li>
            ))}
          </ul>
          {admin && <StickerUpload packId={p.id} />}
        </section>
      ))}
    </div>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon, buttonClass } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { LoadFailed } from "@/components/social/states";
import { everywhereAction } from "../actions/everywhere-action";
import { BYTES_PER_GB, KIND_LABEL, STORAGE_KINDS, sizeLabel } from "../domain/storage-kinds";
import { everywhereReads } from "../services/everywhere-reads";

export const storageMetadata: Metadata = { title: "Message storage" };

const PERCENT = 100;

// /messages/settings/storage (BarnLine M33): space my own uploads use, by chat and kind, beside my plan's storage.
// Clearing removes my own files for everyone in that chat; the messages stay and show "File not available".
export async function StoragePage() {
  const back = <Link href="/messages/settings" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Message settings</Link>;
  const { storage, planGb } = await everywhereReads({ storage: true });
  if (!storage || storage.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="your storage" href="/messages/settings/storage" /></div>;
  const total = storage.rows.reduce((n, r) => n + r.bytes, 0);
  const byKind = STORAGE_KINDS.map((k) => ({ k, bytes: storage.rows.filter((r) => r.kind === k).reduce((n, r) => n + r.bytes, 0) })).filter((x) => x.bytes > 0);
  const chats = [...new Map(storage.rows.map((r) => [r.thread_id, r.title])).entries()];
  const share = planGb ? Math.min(PERCENT, Math.round((total / (planGb * BYTES_PER_GB)) * PERCENT)) : null;
  const clear = (label: string, thread: string, kind: string) => (
    <form action={everywhereAction}>
      <input type="hidden" name="tool" value="clear" /><input type="hidden" name="thread" value={thread} /><input type="hidden" name="kind" value={kind} />
      <ConfirmButton label={label} confirmLabel="Yes, clear" className={buttonClass("secondary", "md", "min-h-11")} />
    </form>
  );
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">Message storage</h1>
      <p className="text-[15.5px]">Your photos, videos, voice messages and files in chats use <span className="num font-semibold">{sizeLabel(total)}</span>
        {planGb ? <> of your plan&rsquo;s <span className="num">{planGb}</span> GB.</> : "."}</p>
      {share !== null && <div role="meter" aria-label="Plan storage used" aria-valuemin={0} aria-valuemax={PERCENT} aria-valuenow={share} className="h-3 overflow-hidden rounded-full bg-soft"><div className="h-full bg-teal" style={{ width: `${share}%` }} /></div>}
      <p className="text-[14.5px] text-muted">Clearing removes your own uploads for everyone in that chat. The messages stay.</p>
      {storage.rows.length === 0 ? <EmptyState icon="photo" title="Nothing stored yet" body="Photos and files you send in chats show here." /> : (
        <>
          <section className="grid gap-2" aria-label="By kind">
            <h2 className="text-[18px]">By kind</h2>
            <ul className="grid gap-2">{byKind.map((x) => (
              <li key={x.k} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-2">
                <span className="min-w-0 flex-1 font-semibold">{KIND_LABEL[x.k]} · <span className="num">{sizeLabel(x.bytes)}</span></span>
                {clear(`Clear all ${KIND_LABEL[x.k].toLowerCase()}`, "", x.k)}
              </li>
            ))}</ul>
          </section>
          <section className="grid gap-2" aria-label="By chat">
            <h2 className="text-[18px]">By chat</h2>
            <ul className="grid gap-2">{chats.map(([id, title]) => (
              <li key={id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                <Link href={`/messages/${id}`} className="font-semibold">{title ?? "Chat"}</Link>
                <ul className="flex flex-wrap gap-2">{storage.rows.filter((r) => r.thread_id === id).map((r) => (
                  <li key={r.kind} className="flex items-center gap-2 text-[14.5px]">{KIND_LABEL[r.kind]} <span className="num">{sizeLabel(r.bytes)}</span>{clear("Clear", id, r.kind)}</li>
                ))}</ul>
              </li>
            ))}</ul>
          </section>
        </>
      )}
    </div>
  );
}

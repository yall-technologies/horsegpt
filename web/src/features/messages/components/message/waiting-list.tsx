"use client";
import { Button, Icon } from "@core/ui";
import { ICON } from "../../config/ui";
import type { Waiting } from "../../domain/outbox";
import { waiting } from "../../hooks/waiting-store";

const inShort = (w: Waiting) => w.body || w.extra.card?.title || (w.extra.attachments?.[0]?.kind === "voice" ? "Voice message" : "Photo or file");

/** What was written here and hasn't gone out yet. */
export function WaitingList({ list }: { list: Waiting[] }) {
  return list.map((w) => (
    <div key={w.extra.client} className="grid justify-items-end gap-1">
      <p className="max-w-[88%] whitespace-pre-wrap rounded-[18px] rounded-br-[6px] border border-dashed border-line bg-side px-4 py-2.5 text-[16.5px] long-text md:max-w-[75%]">{inShort(w)}</p>
      {w.error ? (
        <div role="alert" className="flex max-w-[88%] flex-wrap items-center justify-end gap-2 text-[14.5px] text-error">
          <span>{w.error}</span>
          <Button size="sm" onClick={() => waiting.fail(w.extra.client)}>Try again</Button>
          <Button size="sm" variant="ghost" onClick={() => waiting.drop(w.extra.client)}>Remove</Button>
        </div>
      ) : <p className="flex items-center gap-1 px-1 text-[13px] text-muted"><Icon name="clock" size={ICON.small} />Sending. It goes out by itself when there&rsquo;s a signal.</p>}
    </div>
  ));
}

import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { catchUpState } from "../services/catch-up-state";
import { sendLimits } from "../services/send-limits";
import { StickerMaker } from "./sticker-maker";

export const stickerMakeMetadata: Metadata = { title: "Make a sticker" };

// /messages/[id]/sticker (BarnLine B-054): make a round sticker with a caption from my photo and send it here.
export async function StickerMakePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>;
  const st = isUuid(id) ? await catchUpState(id) : null;
  if (!st?.stickers) return <div className="mx-auto grid max-w-[560px] gap-3">{back}<EmptyState icon="image" title="Stickers aren't on here" body="This chat may be marked No AI, or stickers are off." /></div>;
  const limits = await sendLimits();
  return (
    <div className="mx-auto grid max-w-[560px] gap-4">
      <div>{back}</div>
      <h1 className="text-[24px]">Make a sticker</h1>
      <StickerMaker threadId={id} fileMb={limits.fileMb} />
    </div>
  );
}

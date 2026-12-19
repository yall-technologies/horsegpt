import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Icon } from "@core/ui";
import { Photo } from "@core/ui/photo";
import { isUuid } from "../domain/is-uuid";
import { messagePieces } from "../services/message-pieces";
import { pieceLinks } from "../services/piece-links";
import { DescribeForm } from "./describe-form";

export const describeMetadata: Metadata = { title: "Describe photo" };

// /messages/m/[id]/describe: the sender writes what each photo or video in their message shows.
export async function DescribePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = isUuid(id) ? await messagePieces(id) : null;
  if (!m || !m.mine) notFound();
  const pieces = m.pieces.filter((p) => p.kind === "photo" || p.kind === "video");
  const links = await pieceLinks(pieces);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <Link href={`/messages/${m.threadId}#m-${id}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>
      <h1 className="text-[24px]">Describe photo</h1>
      <p className="text-muted">Your words are read aloud to people who use a screen reader, and help everyone find the photo later.</p>
      {pieces.map((p) => {
        const url = links.get(p.preview ?? p.path) ?? links.get(p.path);
        return (
          <section key={p.path} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            {url && (p.kind === "photo"
              ? <Photo src={url} alt={p.alt || "Photo"} className="h-auto w-[240px] max-w-full rounded-[12px]" />
              : <video src={url} controls preload="metadata" className="w-[240px] max-w-full rounded-[12px]" aria-label={p.alt || "Video"} />)}
            <DescribeForm threadId={m.threadId} messageId={id} path={p.path} current={p.alt ?? ""} />
          </section>
        );
      })}
    </div>
  );
}

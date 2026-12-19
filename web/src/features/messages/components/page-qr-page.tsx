import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { QrCode } from "@/components/events/qr";
import { EmptyState, Icon, buttonClass } from "@core/ui";
import { pagePlusAction } from "../actions/page-plus-action";
import { isUuid } from "../domain/is-uuid";
import { pageName } from "../services/page-name";
import { pagePlusTool } from "../services/page-plus-tool";

export const pageQrMetadata: Metadata = { title: "Follow QR code" };

// BL-35: a QR code to print at the arena or the barn. Scanning opens the page so people can follow and read updates.
// New code turns the old one off.
export async function PageQrPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const back = <Link href={`/messages/p/${page}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Page messages</Link>;
  const [p, token] = isUuid(page) ? await Promise.all([pageName(page), pagePlusTool("qr", { page })]) : [null, null];
  if (!p || !token?.ok) return <div className="mx-auto max-w-[760px]">{back}<EmptyState icon="qr" title="Only the page team can make a follow code" body={token && !token.ok ? token.error : "Ask the page owner to add you to the team."} /></div>;
  const h = await headers();
  const url = `https://${h.get("host") ?? ""}/messages/q/${token.data}`;
  return (
    <div className="mx-auto grid max-w-[560px] justify-items-center gap-3 text-center">
      <div className="justify-self-start">{back}</div>
      <h1 className="text-[24px]">Follow {p.name}</h1>
      <p className="text-[15px] text-muted">Print this or show it on your phone. Scanning opens the page so people can follow and get updates.</p>
      <QrCode text={url} label={`QR code to follow ${p.name}`} size={280} />
      <p className="break-all text-[14px] text-muted">{url}</p>
      <form action={pagePlusAction}>
        <input type="hidden" name="page" value={page} /><input type="hidden" name="tool" value="qr" />
        <button type="submit" className={buttonClass("secondary", "md", "min-h-12")}>New code (old one stops working)</button>
      </form>
    </div>
  );
}

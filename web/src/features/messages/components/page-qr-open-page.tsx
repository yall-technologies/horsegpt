import type { Metadata } from "next";
import { ButtonLink, EmptyState } from "@core/ui";
import { pagePlusReads } from "../services/page-plus-reads";

export const pageQrOpenMetadata: Metadata = { title: "Follow a page" };

// /messages/q/[token]: where a scanned follow code lands. Follow on the page itself; once following, open its updates.
export async function PageQrOpenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { qr } = /^[0-9a-f]{32}$/.test(token) ? await pagePlusReads({ qr: token }) : { qr: null };
  if (!qr) return <div className="mx-auto max-w-[560px]"><EmptyState icon="qr" title="This code doesn't work anymore" body="Ask the page for its new code." action={{ label: "Back to messages", href: "/messages" }} /></div>;
  return (
    <div className="mx-auto grid max-w-[560px] gap-3">
      <h1 className="text-[24px]">{qr.name}</h1>
      <p className="text-[15.5px]">{qr.following ? `You follow ${qr.name}. Its updates are in your messages.` : `Follow ${qr.name} to get its updates in your messages.`}</p>
      <div className="flex flex-wrap gap-2">
        {qr.following ? <ButtonLink href={`/messages/p/${qr.page_id}`} variant="primary" icon="envelope">Open updates</ButtonLink>
          : qr.slug && <ButtonLink href={`/profiles/${qr.slug}`} variant="primary" icon="plus">Go to page to follow</ButtonLink>}
      </div>
    </div>
  );
}

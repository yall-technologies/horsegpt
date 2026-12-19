import Link from "next/link";
import type { Metadata } from "next";
import { ButtonLink, EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { textList } from "../services/text-list";
import { smsHref } from "../domain/sms-href";

export const pageTextMetadata: Metadata = { title: "Text from my phone" };

// The page owner texts the followers who asked for texts, from their own phone's texting app. Opening this page is
// logged (it shows phone numbers). Followers who tapped Stop texts or asked not to be contacted are never listed.
export async function PageTextPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const list = isUuid(page) ? await textList(page) : null;
  const back = <Link href={`/messages/p/${page}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Page messages</Link>;
  if (!list || list.state !== "ok") return <div className="mx-auto max-w-[760px]">{back}<EmptyState icon="chat" title="Only the page owner can text followers" body="The list of phone numbers is kept for the page owner." /></div>;
  if (list.rows.length === 0) return <div className="mx-auto max-w-[760px]">{back}<EmptyState icon="chat" title="No one to text yet" body="Followers who tap Text me updates on your page show here." /></div>;
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">Text from my phone</h1>
      <p className="text-[15px] text-muted"><span className="num">{list.rows.length}</span> followers asked for texts. Your texting app opens with them filled in.</p>
      <ButtonLink href={smsHref(list.rows.map((r) => r.phone))} variant="primary" icon="chat">Open my texting app</ButtonLink>
      <ul className="grid divide-y divide-line rounded-[16px] border border-line bg-card" aria-label="Followers who get texts">
        {list.rows.map((r) => <li key={r.phone} className="flex min-h-12 items-center justify-between gap-3 px-4"><span>{r.name ?? "Member"}</span><span className="num text-muted">{r.phone}</span></li>)}
      </ul>
    </div>
  );
}

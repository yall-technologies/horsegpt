import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { SERVICE_LABEL } from "@/components/directory/kinds";
import { LoadFailed } from "@/components/social/states";
import { myBusinesses } from "../data/pages";
import { ACCEPTING } from "../domain/words";
import { BizFrame, Quiet, Row } from "./frame";

export async function MyBusinessesPage() {
  const list = await myBusinesses();
  return (
    <BizFrame title="My businesses" sub="Your page, requests, jobs and clients in one place." back={{ href: "/directory", label: "Find a pro" }} action={<ButtonLink href="/directory/list" icon="plus">List a business</ButtonLink>}>
      {list.state === "error" ? <LoadFailed what="your businesses" href="/directory/pro" /> : list.rows.length === 0
        ? <Quiet>You don&rsquo;t run a business page yet. <Link href="/directory/list">List your business</Link>, or <Link href="/businesses">find it in the public directory</Link> and claim it.</Quiet>
        : (
          <ul className="grid gap-2" aria-label="My businesses">
            {list.rows.map((b) => <Row key={b.id}><div className="flex flex-wrap items-center gap-2"><Link href={`/directory/pro/${b.id}`} className="min-w-0 flex-1 text-[18px] font-semibold long-text">{b.name}</Link>{b.accepting && <Badge tone={ACCEPTING[b.accepting].tone}>{ACCEPTING[b.accepting].label}</Badge>}</div><p className="text-[15px] text-muted">{b.service_kind ? SERVICE_LABEL[b.service_kind] ?? b.service_kind : <>Not in Find a pro yet. <Link href="/directory/list">Pick what it does</Link></>}</p></Row>)}
          </ul>
        )}
    </BizFrame>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import { myListablePages } from "@/lib/data/directory";
import { Badge, Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { ListingForm } from "@/components/directory/listing-form";
import { SERVICE_LABEL } from "@/components/directory/kinds";

export const metadata: Metadata = { title: "List my business" };

export default async function DirectoryListPage() {
  const pages = await myListablePages();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <div>
        <Link href="/directory" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Find a pro</Link>
        <PageHeader title="List my business" sub="Put your business, training or boarding page in the directory so horse people nearby can find and message you." />
      </div>
      {pages.state === "error" ? (
        <LoadFailed what="your pages" href="/directory/list" />
      ) : pages.state === "missing" || pages.rows.length === 0 ? (
        <EmptyState icon="farm" title="Make a page first"
          body="The directory lists business, trainer, farm and organization pages. Make one for your business, then come back here."
          action={{ label: "Make a page", href: "/profiles/new" }} />
      ) : (
        <ul className="grid gap-4">
          {pages.rows.map((p) => (
            <li key={p.id}>
              <Card className="grid gap-3">
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={`/profiles/${p.slug}`} className="text-[18px] font-semibold">{p.name}</Link>
                  {p.service_kind ? <Badge tone="ok">Listed as {SERVICE_LABEL[p.service_kind]?.toLowerCase()}</Badge> : <Badge>Not listed</Badge>}
                </p>
                <ListingForm page={p} />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[14px] text-muted">Your page shows members the phone, email and address you add to it. You choose what to keep off on your business page.</p>
      <Link href="/pages" className="inline-flex min-h-12 items-center gap-1 font-semibold">Links and codes for all my pages<Icon name="chevronRight" size={18} /></Link>
    </div>
  );
}

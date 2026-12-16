import type { Metadata } from "next";
import Link from "next/link";
import { listUploads } from "@/lib/data/uploads";
import { linksFor } from "@/lib/data/links";
import { LinkEditor } from "@/components/links/link-picker";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Uploads" };

const STATUS = {
  reading: { label: "Reading", tone: "neutral" }, needs_review: { label: "Needs your review", tone: "warn" },
  saved: { label: "Saved", tone: "ok" }, failed: { label: "Couldn't read", tone: "danger" }, cancelled: { label: "Nothing saved", tone: "neutral" },
} as const;

export default async function UploadsPage() {
  const r = await listUploads();
  const header = <PageHeader title="Uploads" sub="Papers, reports, photos and videos you added, and what each one made." action={<ButtonLink href="/chat?attach=1" variant="primary" icon="plus" size="sm">Add files</ButtonLink>} />;
  if (!r.ok) return <>{header}<ErrorState title={r.missing ? "Uploads aren't switched on yet" : "Uploads can't be read right now"} body={r.error} /></>;
  if (!r.data.length) return <>{header}<EmptyState icon="doc" title="Nothing added yet" body="Add papers, photos or videos and I'll file them." action={{ label: "Add files in chat", href: "/chat?attach=1" }} /></>;
  const links = await linksFor("upload", r.data.map((u) => u.id));
  return (
    <>
      {header}
      <p className="mb-3 text-muted">Under each file you can see which horse, farm, business or animal it belongs to, and change it.</p>
      <ul className="grid grid-cols-1 gap-2">
        {r.data.map((u) => {
          const s = STATUS[u.status] ?? STATUS.reading;
          const href = u.status === "saved" && u.record_id ? `/horses/a-${u.record_id}` : `/uploads/${u.id}`;
          return (
            <li key={u.id} className="grid gap-1">
              <Link href={href} className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
                <Icon name="doc" className="text-teal-dark" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{u.files.map((f) => f.name).join(", ")}</span>
                  <span className="block text-[14.5px] text-muted">{new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                </span>
                <Badge tone={s.tone}>{s.label}</Badge>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
              <div className="px-2 pb-2">
                {u.status === "saved" && u.record_id && <p className="text-[14.5px] text-muted">Filed to a horse record.</p>}
                <LinkEditor source="upload" sourceId={u.id} initial={links.get(u.id) ?? []} path="/uploads" />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

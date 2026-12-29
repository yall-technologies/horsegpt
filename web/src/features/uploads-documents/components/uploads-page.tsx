import type { Metadata } from "next";
import Link from "next/link";
import { listUploads } from "../services/list-uploads";
import { linksFor } from "../services/links-for";
import { readQueueLater } from "../services/read-queue-later";
import { db } from "@core/data/db";
import type { LinkRef } from "../domain/links";
import { LinkEditor } from "./links/link-picker";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";

export const uploadsMetadata: Metadata = { title: "Uploads" };

const STATUS = {
  reading: { label: "Reading", tone: "neutral" }, waiting: { label: "Waiting to be read", tone: "neutral" }, needs_review: { label: "Needs your review", tone: "warn" },
  saved: { label: "Saved", tone: "ok" }, lines: { label: "Lines to check", tone: "warn" }, failed: { label: "Couldn't read", tone: "danger" }, cancelled: { label: "Nothing saved", tone: "neutral" },
} as const;

export async function UploadsPage() {
  const r = await listUploads();
  const header = <PageHeader title="Uploads" sub="Papers, reports, photos and videos you added, and what each one made." action={<ButtonLink href="/chat?attach=1" variant="primary" icon="plus" size="sm">Add files</ButtonLink>} />;
  if (!r.ok) return <>{header}<ErrorState title={r.missing ? "Uploads aren't switched on yet" : "Uploads can't be read right now"} body={r.error} /></>;
  if (!r.data.length) return <>{header}<EmptyState icon="doc" title="Nothing added yet" body="Add papers, photos or videos and I'll file them." action={{ label: "Add files in chat", href: "/chat?attach=1" }} /></>;
  if (r.data.some((u) => u.status === "reading" || u.status === "waiting" || u.status === "failed")) await readQueueLater();
  const links = await linksFor("upload", r.data.map((u) => u.id));
  // The horse a saved upload was filed to (uploads.animal_id), by name, so each file says where it went.
  const horseIds = [...new Set(r.data.map((u) => u.record_id).filter((x): x is string => Boolean(x)))];
  const horses = new Map<string, string>();
  if (horseIds.length) {
    const { sb } = await db();
    const { data } = await sb.from("animals").select("id,name,barn_name").in("id", horseIds.slice(0, 200));
    for (const h of (data ?? []) as { id: string; name: string; barn_name: string | null }[]) horses.set(h.id, h.barn_name?.trim() || h.name);
  }
  // One list of what each file is tied to: the horse it was filed to first, then any links the member added.
  const tiedTo = (u: { id: string; record_id: string | null }): LinkRef[] => {
    const own = links.get(u.id) ?? [];
    if (!u.record_id || own.some((l) => l.kind === "horse" && l.id === u.record_id)) return own;
    return [{ kind: "horse", id: u.record_id, label: horses.get(u.record_id) ?? "Horse record" }, ...own];
  };
  return (
    <>
      {header}
      <p className="mb-3 text-muted">Under each file you can see which horse, farm, business or animal it belongs to, and change it.</p>
      <ul className="grid grid-cols-1 gap-2">
        {r.data.map((u) => {
          const lines = u.status === "saved" && u.lines_waiting;
          const s = STATUS[lines ? "lines" : u.status] ?? STATUS.reading;
          const href = u.status === "saved" && u.record_id && !lines ? `/horses/a-${u.record_id}` : `/uploads/${u.id}`;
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
                {u.record_id && (
                  <p className="text-[14.5px] text-muted">Filed to <Link href={`/horses/a-${u.record_id}?tab=files`} className="font-semibold text-teal underline">{horses.get(u.record_id) ?? "a horse record"}</Link>.</p>
                )}
                <LinkEditor source="upload" sourceId={u.id} initial={tiedTo(u)} path="/uploads" />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

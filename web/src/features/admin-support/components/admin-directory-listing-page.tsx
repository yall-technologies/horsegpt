import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "../server/admin";
import { AdminKeyMissing, adminGet, type AdminListing } from "@/lib/directory-admin";
import { PRECISION_TEXT, type GeoPrecision } from "@/lib/directory-core";
import { AdminActionForm, ReasonField } from "./directory-forms";
import { hideListing } from "../services/hide-listing-action";
import { mergeListing } from "../services/merge-listing-action";
import { saveListing } from "../services/save-listing-action";
import { splitListing } from "../services/split-listing-action";
import { Badge, Card } from "@core/ui";
import { ErrorState } from "@core/ui/error-state";

const BARE_8 = 8;
const BARE_1000 = 1000;
const BARE_2000 = 2000;
export const metadata: Metadata = { title: "Edit listing (admin)" };

const FIELDS: [keyof AdminListing, string, "text" | "area" | "list"][] = [
  ["name", "Name", "text"], ["type_label", "Type (shown under the name)", "text"], ["page_kind", "Kind: farm, business, trainer, organization or event", "text"],
  ["city", "Town", "text"], ["state", "State (2 letters)", "text"], ["address", "Address", "text"], ["website", "Website", "text"],
  ["phones", "Phones (one per line, up to 5)", "list"], ["emails", "Emails (one per line, up to 5)", "list"], ["hours", "Hours", "area"],
  ["services", "Services (one per line)", "list"], ["disciplines", "Disciplines (one per line)", "list"], ["listing_group", "Group: equine or non_equine", "text"],
  ["description", "Description", "area"],
];

export async function AdminListingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id: raw } = await params;
  const id = decodeURIComponent(raw).slice(0, 100);
  let b: AdminListing | null = null;
  let problem: "key" | "error" | null = null;
  try { b = await adminGet(id); } catch (e) { problem = e instanceof AdminKeyMissing ? "key" : "error"; }
  if (problem) return <ErrorState title={problem === "key" ? "Admin tools aren't switched on yet." : "The directory didn't answer."} body={problem === "key" ? "Add DIRECTORY_ADMIN_KEY in Vercel, then redeploy." : "Reload the page to try again."} />;
  if (!b) notFound();
  const before = Object.fromEntries(FIELDS.map(([k]) => [k, b![k]]).concat([["closed", b.closed], ["lat", b.lat], ["lng", b.lng]]));
  const val = (k: keyof AdminListing) => { const v = b![k]; return Array.isArray(v) ? (v as string[]).join("\n") : v == null ? "" : String(v); };

  return (
    <div className="grid max-w-[820px] gap-5">
      <Link href="/admin/directory" className="font-semibold">← All listings</Link>
      <div>
        <h1 className="long-text">{b.name}</h1>
        <p className="text-[15px] text-muted">{b.listing_id}{!b.hidden && <> · <Link href={`/businesses/${b.slug}`} className="underline">Open public page</Link></>}</p>
        {b.merged_into ? <Badge tone="neutral">Merged into <Link href={`/admin/directory/${encodeURIComponent(b.merged_into)}`} className="underline">{b.merged_into}</Link></Badge>
          : b.hidden ? <Badge tone="warn">Hidden{b.hidden_reason ? `: ${b.hidden_reason}` : ""}</Badge> : <Badge tone="ok">Shown</Badge>}
      </div>

      <Card className="grid gap-3">
        <h2>Details</h2>
        <AdminActionForm action={saveListing} submit="Save changes">
          <input type="hidden" name="listing_id" value={b.listing_id} />
          <input type="hidden" name="before" value={JSON.stringify(before)} />
          {FIELDS.map(([k, label, kind]) => (
            <div key={k} className="field">
              <label htmlFor={`f-${k}`}>{label}</label>
              {kind === "text" ? <input id={`f-${k}`} name={k} defaultValue={val(k)} className="input" maxLength={300} />
                : <textarea id={`f-${k}`} name={k} defaultValue={val(k)} className="input min-h-24" maxLength={kind === "area" ? BARE_2000 : BARE_1000} />}
            </div>
          ))}
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="closed" value="1" defaultChecked={Boolean(b.closed)} className="h-6 w-6" />Closed for good</label>
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="mb-1 font-semibold">Map pin {b.geo_precision ? `(${PRECISION_TEXT[b.geo_precision as GeoPrecision] ?? b.geo_precision}${b.geo_source ? `, from ${b.geo_source}` : ""})` : "(none)"}</legend>
            <div className="field"><label htmlFor="f-lat">Latitude</label><input id="f-lat" name="lat" defaultValue={b.lat ?? ""} inputMode="decimal" className="input" /></div>
            <div className="field"><label htmlFor="f-lng">Longitude</label><input id="f-lng" name="lng" defaultValue={b.lng ?? ""} inputMode="decimal" className="input" /></div>
          </fieldset>
          <ReasonField id="r-save" />
        </AdminActionForm>
      </Card>

      {!b.merged_into && (
        <Card className="grid gap-3">
          <h2>{b.hidden ? "Show it again" : "Hide from the directory"}</h2>
          <AdminActionForm action={hideListing} submit={b.hidden ? "Show listing" : "Hide listing"} variant="secondary">
            <input type="hidden" name="listing_id" value={b.listing_id} />
            <input type="hidden" name="hide" value={b.hidden ? "0" : "1"} />
            <ReasonField id="r-hide" />
          </AdminActionForm>
        </Card>
      )}

      {!b.merged_into && !b.hidden && (
        <Card className="grid gap-3">
          <h2>Merge a copy into this listing</h2>
          <p className="text-[15px] text-muted">The copy gets hidden and its old page link opens this listing. Undo with Split below.</p>
          <AdminActionForm action={mergeListing} submit="Merge" variant="secondary">
            <input type="hidden" name="keep" value={b.listing_id} />
            <div className="field"><label htmlFor="m-copy">Listing id of the copy</label><input id="m-copy" name="copy" required className="input" /></div>
            <ReasonField id="r-merge" />
          </AdminActionForm>
        </Card>
      )}

      {(b.copies.length > 0 || b.merged_into) && (
        <Card className="grid gap-3">
          <h2>Merged copies</h2>
          {(b.merged_into ? [{ listing_id: b.listing_id, name: b.name, city: b.city, state: b.state, rule: "", merged_at: "" }] : b.copies).map((c) => (
            <div key={c.listing_id} className="grid gap-2 rounded-[12px] border border-line p-3">
              <p className="font-semibold long-text">{c.name} <span className="text-muted">· {[c.city, c.state].filter(Boolean).join(", ")} · {c.listing_id}</span></p>
              {c.rule && <p className="text-[14.5px] text-muted">Joined by: {c.rule}</p>}
              <AdminActionForm action={splitListing} submit="Split back out" variant="ghost">
                <input type="hidden" name="copy" value={c.listing_id} />
                <input type="hidden" name="back" value={b!.listing_id} />
                <ReasonField id={`r-split-${c.listing_id}`} />
              </AdminActionForm>
            </div>
          ))}
        </Card>
      )}

      <Card className="grid gap-2">
        <h2>Change log</h2>
        {b.log.length === 0 ? <p className="text-[15px] text-muted">No admin changes yet.</p> : (
          <ul className="grid gap-2">
            {b.log.map((l) => (
              <li key={l.id} className="rounded-[12px] border border-line p-3 text-[14.5px]">
                <p><b>{l.action}</b> · {new Date(l.at).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" })} MT · by {l.actor.slice(0, BARE_8)}{l.other_id ? ` · with ${l.other_id}` : ""}</p>
                {l.reason && <p className="text-muted">Why: {l.reason}</p>}
                <details><summary className="cursor-pointer">Before and after</summary>
                  <pre className="overflow-x-auto whitespace-pre-wrap text-[13px]">{JSON.stringify({ before: l.before, after: l.after }, null, 1)}</pre>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

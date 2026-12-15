import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, type Profile } from "@/lib/profiles";
import { EmptyState } from "@/components/states";
import { deleteAnimal, deleteProfile } from "../actions";
import { ConfirmButton } from "@/components/confirm-button";
import { ReportForm } from "@/components/report-form";
import { BlockButton } from "@/components/block-button";

export const metadata: Metadata = { title: "Page" };

type Animal = { id: string; hidden_at: string | null; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; sire: string | null; dam: string | null };

export default async function ProfileView({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("*").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  const p = data as Profile;
  const mine = me?.userId === p.owner_id;
  const hasHorses = p.kind === "farm" || p.kind === "business";
  const { data: animals } = hasHorses
    ? await sb.from("animals").select("id,hidden_at,name,barn_name,breed,sex,color,foal_year,sire,dam").eq("farm_id", p.id).order("name").limit(500)
    : { data: [] as Animal[] };

  return (
    <article className="grid gap-5 max-w-3xl">
      <header className="grid gap-2">
        <span><span className="tag">{KIND_LABEL[p.kind]}</span>{p.visibility === "private" && <span className="tag ml-2">Only you can see this</span>}{p.hidden_at && <span className="tag ml-2">Hidden by an admin</span>}</span>
        {p.hidden_at && mine && (
          <p className="notice">An admin hid this page after a report, so other members can&rsquo;t see it. Questions? Email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
        )}
        <h1 className="long-text">{p.name}</h1>
        {(p.city || p.state) && <p className="text-muted">{[p.city, p.state].filter(Boolean).join(", ")}</p>}
        {p.kind === "event" && (p.event_start || p.venue) && (
          <p className="num">{[p.event_start && p.event_end && p.event_end !== p.event_start ? `${p.event_start} to ${p.event_end}` : p.event_start, p.venue].filter(Boolean).join(" · ")}</p>
        )}
        {mine && (
          <div className="flex flex-wrap gap-2">
            <Link href={`/profiles/${p.slug}/edit`} className="btn btn-secondary">Edit page</Link>
            <form action={deleteProfile}><input type="hidden" name="slug" value={p.slug} /><ConfirmButton label="Delete page" confirmLabel="Tap again to delete this page" /></form>
          </div>
        )}
        {!mine && (
          <div className="grid gap-2 sm:grid-cols-2 items-start">
            <ReportForm kind="profile" id={p.id} what="this page" />
            <BlockButton userId={p.owner_id} back="/profiles" label="Block the member who made this page" />
          </div>
        )}
      </header>
      {p.disciplines.length > 0 && <p><span className="label">Disciplines: </span>{p.disciplines.join(", ")}</p>}
      {p.about && <p className="whitespace-pre-wrap long-text">{p.about}</p>}
      {p.website && <p><a href={p.website} rel="noopener noreferrer nofollow" target="_blank">{p.website.replace(/^https:\/\//, "")} (opens a new tab)</a></p>}

      {hasHorses && (
        <section className="grid gap-3" aria-labelledby="horses">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="horses">Horses</h2>
            {mine && <Link href={`/profiles/${p.slug}/animals/new`} className="btn btn-primary">Add horse</Link>}
          </div>
          {(animals ?? []).length === 0 ? (
            <EmptyState title="No horses listed" body={mine ? "Add the horses at this farm so members can see them." : "This page has no horses listed yet."} />
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {(animals as Animal[]).map((a) => (
                <li key={a.id} className="panel p-3 grid gap-1">
                  <span className="font-semibold long-text">{a.name}{a.barn_name ? ` ("${a.barn_name}")` : ""}{a.hidden_at && <span className="tag ml-2">Hidden by an admin</span>}</span>
                  <span className="text-sm text-muted num">{[a.breed, a.sex, a.color, a.foal_year].filter(Boolean).join(" · ") || "No details yet"}</span>
                  {(a.sire || a.dam) && <span className="text-sm long-text">By {a.sire ?? "UNKNOWN"} out of {a.dam ?? "UNKNOWN"}</span>}
                  <span className="flex flex-wrap gap-2">
                    <Link href={`/horses?q=${encodeURIComponent(a.name)}`} className="inline-flex min-h-11 items-center">Find in registry</Link>
                    {mine && (
                      <form action={deleteAnimal}>
                        <input type="hidden" name="id" value={a.id} /><input type="hidden" name="slug" value={p.slug} />
                        <ConfirmButton className="btn btn-danger text-sm" label={`Remove ${a.name}`} confirmLabel={`Tap again to remove ${a.name}`} />
                      </form>
                    )}
                  </span>
                  {!mine && <ReportForm kind="animal" id={a.id} what={a.name} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </article>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShareForm, ShareRow, type LinkPreset } from "./share-forms";
import { AccessPanel } from "./access-panel";
import { LentCardPanel } from "./lent-card-panel";
import { accessReads } from "../services/access-reads";
import { siteUrl } from "@core/email/send";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ButtonLink, Card, EmptyState, ErrorState } from "@core/ui";
import { getHorseAccess } from "@/lib/data/horses";
import { horseShares } from "@/lib/data/barn-team";
import { supabaseServer } from "@core/supabase/server";
import { REF_TEXT } from "../domain/text-limits";

export const shareHorseMetadata: Metadata = { title: "Share with your vet or farrier" };

// /horses/[id]/share: the horse owner makes a link per role (vet, farrier, trainer, family) and sees who can see the horse.
export async function ShareHorsePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; done?: string; error?: string; card?: string }> }) {
  const { id } = await params;
  const { name, done, error, card } = await searchParams;
  const ref = decodeURIComponent(id).slice(0, REF_TEXT);
  const back = `/horses/${encodeURIComponent(ref)}${name ? `?name=${encodeURIComponent(name)}` : ""}`;
  const page = `/horses/${encodeURIComponent(ref)}/share`;
  const access = await getHorseAccess(ref);
  if (!access.animalId) notFound();
  const sb = await supabaseServer();
  const me = (await sb.auth.getUser()).data.user?.id;
  const { data } = await sb.from("animals").select("id,name,barn_name,owner_id").eq("id", access.animalId).maybeSingle();
  if (!data) notFound();
  const horseName = (data.barn_name as string | null) || (data.name as string);
  if (data.owner_id !== me) {
    return (
      <EmptyState icon="lock" title="Only the owner can share this horse" body="Ask the horse's owner to send your vet or farrier a link.">
        <ButtonLink href={back} variant="secondary">Back to the horse</ButtonLink>
      </EmptyState>
    );
  }
  const [shares, ax, origin] = await Promise.all([horseShares(access.animalId), accessReads(access.animalId), siteUrl()]);
  const linkPresets: Record<string, LinkPreset> = Object.fromEntries(ax.presets.map((p) => [p.key, { health: p.health_all, hoof: p.health_areas.includes("farrier"), edit: p.level !== "view" }]));
  const newLink = done === "lent" && card && /^[0-9a-f]{36}$/.test(card) ? `${origin}/horse/card/${card}` : null;
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      {done === "stopped" && <p role="status" className="notice" data-testid="share-done">Stopped sharing. They can&rsquo;t see {horseName} any more.</p>}
      {done === "given" && <p role="status" className="notice">Access given. They see {horseName} now.</p>}
      {done === "ended" && <p role="status" className="notice">Card ended. The link doesn&rsquo;t open any more.</p>}
      {error && <p role="alert" className="error-box">{error.slice(0, 200)}</p>}
      {done === "link_off" && <p role="status" className="notice" data-testid="share-done">Link turned off. Nobody can use it now.</p>}
      <div className="grid gap-1">
        <h1 className="text-[26px] leading-tight">Share {horseName}</h1>
        <p className="text-muted">Make a link for your vet, farrier, trainer or family. Each one sees only what their role needs, and you can change it before you send it.</p>
      </div>
      <Card className="grid gap-3">
        <ShareForm animalId={access.animalId} page={page} horseName={horseName} presets={linkPresets} />
      </Card>
      <section aria-labelledby="who" className="grid gap-3">
        <h2 id="who">Who can see {horseName}</h2>
        {shares.state === "missing" ? <NotSwitchedOn what="Sharing" />
          : shares.state === "error" ? <ErrorState title="The share list didn't load." body="Reload the page to try again." />
          : shares.rows.length === 0 ? <p className="text-muted" data-testid="share-none">Nobody yet. Links you make show here until they are used.</p>
          : (
            <ul className="grid gap-3">
              {shares.rows.map((s) => (
                <ShareRow key={`${s.kind}-${s.id}`} animalId={access.animalId!} page={page}
                  s={{ kind: s.kind, id: s.id, name: s.display_name, role: s.role, health: s.can_see_health, areas: s.health_areas ?? [], edit: s.can_edit, forEmail: s.for_email, expires: s.expires_at }} />
              ))}
            </ul>
          )}
      </section>
      <AccessPanel horse={access.animalId} back={page} horseName={horseName} presets={ax.presets} rows={ax.access} />
      {ax.lentOn && <LentCardPanel horse={access.animalId} back={page} cards={ax.cards} days={ax.defaultDays} most={ax.mostDays} newLink={newLink} now={new Date()} />}
      <ButtonLink href={back} variant="secondary" className="justify-self-start">Back to the horse</ButtonLink>
    </div>
  );
}

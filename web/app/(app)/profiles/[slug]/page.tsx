import { MessagePageButton } from "@features/messages/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { KIND_LABEL, type Profile } from "@/lib/profiles";
import { US_STATES } from "@core/config/states";
import { getFollowing, getPageFollowCount } from "@/lib/data/profiles";
import { getLines, getPageState } from "@/lib/data/page-people";
import { deleteAnimal, deleteProfile } from "../actions";
import { ConfirmButton } from "@core/ui/confirm-button";
import { ReportForm } from "@features/trust-safety";
import { BlockButton } from "@features/trust-safety";
import { myMutes } from "@features/trust-safety/server";
import { MuteButton } from "@/components/social/toggle-forms";
import { FollowButton } from "@/components/profiles/follow-button";
import { BusinessParts } from "@features/directory-services/server";
import { AskBox, PageOffers } from "@features/business-studio/server";
import { FollowedPage, PagePosts } from "@features/social-feed/server";
import { HorseCard, horseLine } from "@/components/horses/horse-card";
import { PeopleLists } from "@/components/people/people-lists";
import { Badge, ButtonLink, Card, DynamicFields, EmptyState, Icon } from "@core/ui";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("name").eq("slug", slug).maybeSingle();
  return { title: (data as { name?: string } | null)?.name || "Farms, riders and businesses" };
}

type Animal = { id: string; hidden_at: string | null; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; foal_year: number | null; sire: string | null; dam: string | null; registry_ref: string | null };

const SHORT: Record<string, string> = { farm: "farm", business: "business", rider: "rider", trainer: "trainer", event: "event", producer: "producer" };
const stateName = (c: string | null) => US_STATES.find(([k]) => k === c)?.[1] ?? c;

export default async function ProfileView({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ before?: string; reviews?: string }> }) {
  const [{ slug }, asked] = await Promise.all([params, searchParams]);
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("*").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  const p = data as Profile & { services?: string[] | null };
  const mine = me?.userId === p.owner_id;
  const hasHorses = p.kind === "farm" || p.kind === "business" || p.kind === "trainer" || p.kind === "producer";
  const { data: animals, error: animalsError } = hasHorses
    ? await sb.from("animals").select("id,hidden_at,name,barn_name,breed,sex,color,foal_year,sire,dam,registry_ref").eq("farm_id", p.id).order("name").limit(500)
    : { data: [] as Animal[], error: null };
  const horses = (animals ?? []) as Animal[];
  const peoplePage = { kind: "profile" as const, ref: p.id };
  const [lines, pst, follow, followers] = await Promise.all([getLines(peoplePage), getPageState(peoplePage), getFollowing(p.id), getPageFollowCount(p.id)]);
  // Until shared ownership is switched on, the member who made the page manages it.
  const peopleState = pst.load === "missing" && mine ? { ...pst.state, my_access: "Full owner" as const } : pst.state;
  const place = [p.city, stateName(p.state)].filter(Boolean).join(", ");
  const services = Array.isArray(p.services) ? p.services : [];
  const kindWord = SHORT[p.kind] ?? "page";

  return (
    <article className="mx-auto grid max-w-[992px] gap-6">
      <header>
        <div className="relative h-[150px] rounded-[16px] bg-soft md:h-[200px]">
          <span className="absolute right-4 top-4 grid justify-items-center gap-1 text-[14px] text-muted md:right-5 md:top-5">
            <Icon name="image" size={24} />{mine ? "Add a cover photo" : "No cover photo yet"}
          </span>
          <span aria-hidden="true" className="absolute -bottom-10 left-3 grid h-[104px] w-[104px] place-items-center rounded-[16px] border-[1.5px] border-dashed border-gold-line bg-main text-center text-[13px] leading-tight text-muted md:-bottom-16 md:left-6 md:h-[120px] md:w-[120px]">
            <span className="grid justify-items-center gap-1 px-2"><Icon name="image" size={22} />{mine ? "Add a photo" : "No photo yet"}</span>
          </span>
        </div>
        <div className="mt-12 grid gap-4 md:ml-[160px] md:mt-3 md:flex md:items-end md:justify-between">
          <div className="grid min-w-0 gap-1.5">
            <p className="flex flex-wrap gap-2">
              <Badge>{KIND_LABEL[p.kind]}</Badge>
              {p.visibility === "private" && <Badge tone="warn"><Icon name="lock" size={14} />Only you can see this</Badge>}
              {p.hidden_at && <Badge tone="danger">Hidden by an admin</Badge>}
              {!pst.state.claimed && <Badge>Not claimed yet</Badge>}
              {pst.state.frozen && <Badge tone="danger">Disputed: evidence under review</Badge>}
            </p>
            <h1 className="text-[28px] leading-[1.12] md:text-[30px] long-text">{p.name}</h1>
            {followers != null && (
              <p className="flex flex-wrap items-center gap-4 text-[16px]">
                <Link href={`/profiles/${p.slug}/followers`} className="inline-flex min-h-11 items-center gap-1 underline"><strong className="num">{followers}</strong> {followers === 1 ? "follower" : "followers"}</Link>
              </p>
            )}
            {(place || hasHorses) && (
              <p className="flex flex-wrap items-center gap-1.5 text-muted">
                {place && <><Icon name="pin" size={18} /><span>{place}</span></>}
                {place && hasHorses && <span aria-hidden="true">·</span>}
                {hasHorses && <span className="tabular-nums">{horses.length} {horses.length === 1 ? "horse" : "horses"}</span>}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 md:shrink-0">
            {mine ? (
              <>
                <ButtonLink href={`/profiles/${p.slug}/edit`} variant="secondary" icon="pencil">Edit page</ButtonLink>
                {hasHorses && <ButtonLink href={`/profiles/${p.slug}/animals/new`} variant="primary" icon="plus">Add horse</ButtonLink>}
              </>
            ) : (
              <>
                {(!pst.state.claimed || pst.state.frozen) && <ButtonLink href={`/profiles/${p.slug}/claim`} variant="secondary">{pst.state.frozen ? "Upload proof" : "Is this yours? Claim it"}</ButtonLink>}
                <MessagePageButton page={p.id} />
                <FollowButton profileId={p.id} following={follow.following} label={kindWord} />
              </>
            )}
          </div>
        </div>
      </header>

      {!mine && follow.following && <FollowedPage page={p.id} name={p.name} />}

      {p.hidden_at && mine && (
        <p className="notice">An admin hid this page after a report, so other members can&rsquo;t see it. Questions? Email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
      )}

      {p.disciplines.length > 0 && (
        <ul aria-label="Disciplines" className="flex flex-wrap gap-2">
          {p.disciplines.map((d) => (
            <li key={d} className="inline-flex min-h-11 items-center rounded-full border-[1.5px] border-line bg-card px-4 text-[15.5px]">{d}</li>
          ))}
        </ul>
      )}

      {hasHorses ? <BusinessParts pageId={p.id} slug={p.slug} name={p.name} kind={(p as { service_kind?: string | null }).service_kind} state={p.state} skip={asked.reviews} /> : null}

      <div className="grid gap-6 md:grid-cols-[1fr_300px] md:items-start">
        <div className="grid min-w-0 gap-8">
          {p.kind === "event" && (p.event_start || p.venue) && (
            <p className="tabular-nums">{[p.event_start && p.event_end && p.event_end !== p.event_start ? `${p.event_start} to ${p.event_end}` : p.event_start, p.venue].filter(Boolean).join(" · ")}</p>
          )}

          {hasHorses && (
            <section aria-labelledby="horses" className="grid gap-3">
              <h2 id="horses">Horses {p.kind === "farm" ? "at this farm" : `with this ${kindWord}`}</h2>
              {animalsError ? (
                <p role="alert" className="error-box">Horses didn&rsquo;t load. Reload the page to try again.</p>
              ) : horses.length === 0 ? (
                <EmptyState icon="horse" title="No horses listed"
                  body={mine ? "Add the horses here so members can see them." : "This page has no horses listed yet."}
                  action={mine ? { label: "Add horse", href: `/profiles/${p.slug}/animals/new` } : undefined} />
              ) : (
                <ul className="grid gap-2 md:grid-cols-2">
                  {horses.map((a) => (
                    <HorseCard key={a.id} href={a.registry_ref ? `/horses/${encodeURIComponent(a.registry_ref)}?name=${encodeURIComponent(a.name)}` : `/horses/a-${a.id}`}
                      name={a.name} callName={a.barn_name} details={horseLine(a.breed, a.foal_year, [a.color, a.sex].filter(Boolean).join(" "))} />
                  ))}
                </ul>
              )}
              {mine && horses.length > 0 && (
                <details className="rounded-[14px] border border-line p-3">
                  <summary className="inline-flex min-h-12 cursor-pointer items-center px-1 font-semibold">Remove a horse from this page</summary>
                  <ul className="mt-2 grid gap-2">
                    {horses.map((a) => (
                      <li key={a.id}>
                        <form action={deleteAnimal}>
                          <input type="hidden" name="id" value={a.id} /><input type="hidden" name="slug" value={p.slug} />
                          <ConfirmButton className="btn btn-danger" label={`Remove ${a.name}`} confirmLabel={`Tap again to remove ${a.name}`} />
                        </form>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}

          {services.length > 0 && (
            <section aria-labelledby="services" className="grid gap-3">
              <h2 id="services">Services</h2>
              <ul className="flex flex-wrap gap-2">
                {services.map((s) => <li key={s} className="inline-flex min-h-11 items-center gap-2 rounded-[12px] border border-line bg-side px-4"><Icon name="check" size={18} className="text-teal" />{s}</li>)}
              </ul>
            </section>
          )}

          {p.kind !== "event" && <PageOffers page={p.id} mine={mine} />}

          <PagePosts page={p} q={asked} />

          {p.kind !== "event" && <AskBox page={p.id} name={p.name} mine={mine} />}

          <section aria-labelledby="people" className="grid gap-3">
            <h2 id="people">People</h2>
            <PeopleLists lines={lines.rows} state={peopleState} load={lines.state} what={p.name} base={`/profiles/${p.slug}/people`} q="" isHorse={false} />
            <Link href={`/profiles/${p.slug}/people`} className="inline-flex min-h-12 items-center justify-self-start">Team, horses and history</Link>
          </section>
        </div>

        <aside className="grid gap-4">
          <Card className="grid gap-2">
            <h2>About</h2>
            {p.about ? <p className="whitespace-pre-wrap long-text">{p.about}</p> : <p className="text-muted">{mine ? "Add a short note about your program, horses and services." : "Nothing here yet."}</p>}
            {p.website && <p><a href={p.website} rel="noopener noreferrer nofollow" target="_blank" className="long-text">{p.website.replace(/^https:\/\//, "")} (opens a new tab)</a></p>}
          </Card>
          <DynamicFields entityType="organization" entityUuid={p.id} />
          {mine ? (
            <form action={deleteProfile}><input type="hidden" name="slug" value={p.slug} /><ConfirmButton label="Delete page" confirmLabel="Tap again to delete this page" /></form>
          ) : (
            <div className="grid gap-2">
              <ReportForm kind="profile" id={p.id} what="this page" />
              <MuteButton kind="profile" id={p.id} muted={(await myMutes())("profile", p.id)} back={`/profiles/${p.slug}`} />
              <BlockButton userId={p.owner_id} back="/profiles" label="Block the member who made this page" />
            </div>
          )}
          <Link href="/profiles" className="inline-flex min-h-12 items-center">All farms, riders and businesses</Link>
        </aside>
      </div>
    </article>
  );
}

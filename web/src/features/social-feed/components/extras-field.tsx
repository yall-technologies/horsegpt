"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import type { ComposeChoices } from "../domain/compose";
import type { Extras } from "../domain/extras";
import { Tick } from "./tick";

type Props = { x: Extras; set: (part: Partial<Extras>) => void; choices: ComposeChoices; kind: { story: boolean; group: boolean; audience: string; editing: boolean; place: string } };
const TONES = [["", "Plain"], ["sand", "Sand"], ["teal", "Teal"], ["gold", "Gold"], ["ink", "Dark"]] as const;
const PAID_MAX = 80;
const NO_PLACE = "Your phone wouldn't say where you are. Allow location for HorseGPT in your browser, then try again.";

function Spot({ x, set, place }: Pick<Props, "x" | "set"> & { place: string }) {
  const [said, setSaid] = useState<string | null>(null);
  const find = () => navigator.geolocation.getCurrentPosition((p) => { set({ spot: { lat: p.coords.latitude, lng: p.coords.longitude } }); setSaid(null); }, () => setSaid(NO_PLACE));
  return (
    <div className="grid gap-1">
      {x.spot ? <p className="flex flex-wrap items-center gap-2"><Icon name="pin" size={18} />Checked in here{place ? ` (${place})` : ""}<Button size="sm" variant="ghost" onClick={() => set({ spot: null })}>Take it off</Button></p>
        : <Button size="sm" icon="pin" className="justify-self-start" onClick={find}>Check in where I am</Button>}
      <p className="text-[14.5px] text-muted">A check-in puts the post on the map for people who can see it, to about a mile, never the exact spot. Its name goes in the box called Where.</p>
      {said && <p role="alert" className="error-box">{said}</p>}
    </div>
  );
}

function People({ x, set, choices }: Pick<Props, "x" | "set" | "choices">) {
  const rest = choices.more.people.filter((p) => !x.people.some((q) => q.id === p.id));
  return (
    <div className="field">
      <label htmlFor="post-with">Made together with</label>
      {x.people.length > 0 && <ul className="flex flex-wrap gap-2">{x.people.map((p) => <li key={p.id}><Button size="sm" icon="close" aria-label={`Take off ${p.name}`} onClick={() => set({ people: x.people.filter((q) => q.id !== p.id) })}>{p.name}</Button></li>)}</ul>}
      <select id="post-with" value="" disabled={!rest.length} onChange={(e) => { const p = rest.find((r) => r.id === e.target.value); if (p) set({ people: [...x.people, p] }); }} className="input min-h-12">
        <option value="">{rest.length ? "Pick somebody" : "Nobody to pick yet"}</option>{rest.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <p className="hint">They&rsquo;re asked first. Once they say yes, the post shows on their page too.</p>
    </div>
  );
}

/** Everything a post can carry besides words, photos and tags. Folded away: most posts need none of it. */
export function ExtrasField({ x, set, choices, kind }: Props) {
  const { more } = choices, open = !kind.group && !kind.story;
  return (
    <>
      {more.topics.length > 0 && kind.group && (
        <div className="field"><label htmlFor="post-topic">Topic</label>
          <select id="post-topic" value={x.topic} onChange={(e) => set({ topic: e.target.value })} className="input min-h-12"><option value="">No topic</option>{more.topics.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
      )}
      {more.nameless && kind.group && <Tick on={x.nameless} onChange={(nameless) => set({ nameless })} hint="Members see A group member. The group's admins can still see it was you, and you can't comment on it.">Post without my name</Tick>}
      {more.members && !kind.group && (kind.audience === "everyone" || kind.audience === "followers") && <Tick on={x.membersOnly} onChange={(membersOnly) => set({ membersOnly })} hint="Only people who pay for your monthly membership can open it.">For my paying members only</Tick>}
      <details className="rounded-[14px] border border-line bg-card">
        <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">More for this post</summary>
        <div className="grid gap-4 px-4 pb-4">
          {!kind.story && (
            <fieldset><legend className="mb-1 font-semibold">Color behind short words</legend>
              <div className="flex flex-wrap gap-2">{TONES.map(([v, label]) => <label key={v} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-line px-4 has-[:checked]:border-ink has-[:checked]:bg-soft"><input type="radio" name="tone" checked={x.tone === v} onChange={() => set({ tone: v })} className="accent-[var(--color-teal)]" />{label}</label>)}</div>
              <p className="hint">Shows when there is no photo.</p></fieldset>
          )}
          {open && !kind.editing && <People x={x} set={set} choices={choices} />}
          {!kind.group && <Spot x={x} set={set} place={kind.place} />}
          {more.listings.length > 0 && (
            <div className="field"><label htmlFor="post-ad">Tag one of my ads</label>
              <select id="post-ad" value={x.listing} onChange={(e) => set({ listing: e.target.value })} className="input min-h-12"><option value="">No ad</option>{more.listings.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
          )}
          <div className="field"><label htmlFor="post-paid">Paid partnership with</label>
            <input id="post-paid" value={x.paidWith} maxLength={PAID_MAX} onChange={(e) => set({ paidWith: e.target.value, paidPage: "" })} placeholder="Business name" className="input min-h-12" />
            {choices.profiles.length > 0 && <select aria-label="Or pick their page" value={x.paidPage} onChange={(e) => set({ paidPage: e.target.value, paidWith: "" })} className="input min-h-12"><option value="">Or pick their page</option>{choices.profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
            <p className="hint">Say so if you were paid or given something for this post.</p></div>
          {open && <Tick on={x.recommends} onChange={(recommends) => set({ recommends })} hint="Your followers who look for recommendations find it.">I recommend what I tagged</Tick>}
          <Tick on={x.madeWithAi} onChange={(madeWithAi) => set({ madeWithAi })}>Some of it was made with AI</Tick>
          <Tick on={x.noRemix} onChange={(noRemix) => set({ noRemix })}>Don&rsquo;t let others use its sound or video in theirs</Tick>
        </div>
      </details>
    </>
  );
}

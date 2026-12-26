import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { Field, TextInput } from "@/components/care/fields";
import { callName, listHorses } from "@/lib/data/care";
import { videoSwitches } from "../data/rules";
import { CLIPS_SHOWN, listClips } from "../data/clips";
import { ClipCard } from "./clips/clip-card";
import { SwitchedOff } from "./switched-off";

export const clipsMetadata: Metadata = { title: "Event clips" };

const WORDS_MAX = 100;

// Runs cut from an event's own video by the draw order. Members search them and claim their own.
export async function ClipsPage({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string }> }) {
  if (!(await videoSwitches()).clips) return <SwitchedOff title="Event clips" what="Event clips are" />;
  const { q, tab } = await searchParams;
  const mine = tab === "mine";
  const words = String(q ?? "").trim().slice(0, WORDS_MAX);
  const [clips, horses] = await Promise.all([listClips(words || null, mine), listHorses()]);
  const names = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const all = mine ? "/video/clips?tab=mine" : "/video/clips";
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video" className="inline-flex min-h-11 items-center">Video and photo AI</Link></p>
      <PageHeader title="Event clips" sub="Runs cut from an event's own video by the draw order. Find yours and claim it." />
      <Tabs label="Event clips" current={mine ? "mine" : "all"}
        items={[{ key: "all", label: "All clips", href: "/video/clips" }, { key: "mine", label: "My claims", href: "/video/clips?tab=mine" }]} />
      <form action="/video/clips" role="search" className="mb-4 flex max-w-[640px] flex-wrap items-end gap-2">
        {mine && <input type="hidden" name="tab" value="mine" />}
        <Field label="Event, horse or rider" htmlFor="clip-words" className="min-w-0 flex-1 basis-56">
          <TextInput key={words} id="clip-words" name="q" type="search" defaultValue={words} maxLength={WORDS_MAX} />
        </Field>
        <Button type="submit" icon="search">Search</Button>
      </form>
      {clips.failed ? <ErrorState title="The clips didn't load." body="It may be a weak signal. Reload the page to try again." />
        : !clips.rows.length ? (
          words ? <EmptyState icon="search" title="No clips match that" body="Try part of the event, horse or rider name." action={{ label: "Show all", href: all }} />
            : mine ? <EmptyState icon="video" title="You haven't claimed a clip yet" body="Find your run by the event, your horse or your name." action={{ label: "Find your run", href: "/video/clips" }} />
              : <EmptyState icon="video" title="No event clips yet" body="Clips show up after an event says yes and its video is cut. You can time a run from your own video now." action={{ label: "Time a run from video", href: "/video/run-clock" }} />
        ) : (
          <>
            {clips.rows.length >= CLIPS_SHOWN && <p className="mb-3 text-[15px] text-muted">Showing the first {CLIPS_SHOWN}. Search to narrow the list.</p>}
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {clips.rows.map((c) => <ClipCard key={c.id} clip={c} horses={names} horsesFailed={horses.failed} />)}
            </ul>
          </>
        )}
    </>
  );
}

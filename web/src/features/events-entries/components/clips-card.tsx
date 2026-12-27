import { EventForm } from "@/components/events/event-form";
import { Field, Select, TextArea } from "@/components/care/fields";
import { money } from "@/lib/events-core";
import { readLiveFlag } from "@core/policy/live-flag";
import { addClipsAction } from "../actions/add-clips";
import { dropClipAction } from "../actions/drop-clip";
import { runClips, videoPartnersOn } from "../data/clips";
import { Line } from "./section";

/** Show office: paste the video links of each run, matched by back number. */
export async function ClipsCard({ eventId, classes }: { eventId: string; classes: { id: string; name: string }[] }) {
  if (!(await readLiveFlag("event_clips"))) return null;
  const [clips, partners] = await Promise.all([runClips(eventId), videoPartnersOn()]);
  return (
    <section aria-labelledby="clips-h" className="grid gap-3">
      <h2 id="clips-h">Run videos</h2>
      <EventForm action={addClipsAction} hidden={{ event: eventId }} submit="Add videos">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Who filmed them" htmlFor="clip-partner">
            <Select id="clip-partner" name="partner" defaultValue=""><option value="">Our own videos</option>{partners.rows.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          </Field>
          <Field label="Class" htmlFor="clip-class" hint="Only needed if a back number rides in more than one class. Then add one class at a time.">
            <Select id="clip-class" name="class" defaultValue=""><option value="">Any class</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
        </div>
        <Field label="Videos" htmlFor="clip-lines" hint="One run per line: back number, link. You can add a price after the link. Links start with https://">
          <TextArea id="clip-lines" name="lines" required placeholder="12, https://example.com/run-12, 25" />
        </Field>
      </EventForm>
      {clips.failed ? <Line>Videos didn&apos;t load. Refresh the page.</Line> : !clips.rows.length && <Line>No videos added yet.</Line>}
      <ul className="grid gap-2">{clips.rows.map((c) => (
        <li key={c.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-4">
          <p className="long-text font-semibold">{c.back_number ? `Back #${c.back_number} · ` : ""}{c.horse_name} · {c.class_name}</p>
          <p className="break-all text-[15px] text-muted">{c.url}</p>
          <p className="text-[15px] text-muted">{c.partner ?? "Our own videos"}{c.price_cents == null ? "" : ` · ${money(c.price_cents)}`} · Opened: {c.opened}</p>
          <EventForm action={dropClipAction} hidden={{ id: c.id }} inline size="sm" variant="ghost" submit={<>Remove<span className="sr-only"> video for {c.horse_name} in {c.class_name}</span></>} />
        </li>))}</ul>
    </section>
  );
}

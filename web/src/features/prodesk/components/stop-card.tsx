import { Badge } from "@core/ui/badge";
import { Button, ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { mapHref, telHref } from "../domain/day";
import { STOP_WORDS } from "../domain/stops";
import type { StopStatus, StopView } from "../domain/types";

type Props = { stop: StopView; page: string; day: string; mark: (s: StopView, to: StopStatus | "gone", verb: string) => void; up?: () => void; down?: () => void };

export function StopCard({ stop: s, page, day, mark, up, down }: Props) {
  const open = s.status === "planned" || s.status === "started";
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-[19px] long-text">{s.time ? `${s.time} ` : ""}{s.names}</h3>
        <Badge tone={s.status === "done" ? "ok" : s.status === "skipped" ? "warn" : "neutral"}>{STOP_WORDS[s.status]}</Badge>
      </div>
      {(s.person || s.place || s.note) && <p className="long-text">{[s.person, s.place, s.note].filter(Boolean).join(". ")}</p>}
      <div className="flex flex-wrap gap-2">
        {s.phone && <a href={telHref(s.phone)} className="inline-flex min-h-12 items-center gap-2 font-semibold">Call {s.phone}</a>}
        {s.place && <a href={mapHref(s.place)} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center font-semibold">Open in maps</a>}
      </div>
      <div className="flex flex-wrap gap-2">
        {open ? <><Button variant="primary" icon="check" onClick={() => mark(s, "done", "Done")}>Done</Button>{s.status === "planned" && <Button onClick={() => mark(s, "started", "I'm here")}>I&rsquo;m here</Button>}<Button onClick={() => mark(s, "skipped", "Not there")}>Not there</Button></>
          : <Button onClick={() => mark(s, "planned", "Back to do")}>Put back to do</Button>}
        <ButtonLink href={`/pro?page=${page}&day=${day}&stop=${s.id}`} icon="pencil">Change</ButtonLink>
        {up && <Button size="sm" variant="ghost" onClick={up}>Move up</Button>}
        {down && <Button size="sm" variant="ghost" onClick={down}>Move down</Button>}
        <form onSubmit={(e) => { e.preventDefault(); mark(s, "gone", "Take off"); }}><ConfirmButton label="Take off" confirmLabel="Tap again to take off" className="btn btn-danger min-h-12" aria={`Take off ${s.names}`} /></form>
      </div>
      {s.horses.length > 0 && <div className="flex flex-wrap gap-2">{s.horses.map((h) => <ButtonLink key={h.id} size="sm" icon="pencil" href={`/pro/visit?page=${page}&horse=${h.id}&stop=${s.id}&day=${day}`} className="max-w-full whitespace-normal">Write the visit for {h.name}</ButtonLink>)}</div>}
    </Card>
  );
}

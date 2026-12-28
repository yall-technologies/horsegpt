import { DoorRow, Rows } from "@core/desk/bits";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { sitePath, type Site } from "../domain/site";

export function SiteCard({ site, open }: { site: Site; open: boolean }) {
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-[19px] long-text">{site.title}</h2><Badge tone={open ? "ok" : "neutral"}>{open ? "Open" : "Not open"}</Badge></div>
      <p className="text-muted long-text">Address: {sitePath(site.slug)}</p>
      {open && <ButtonLink href={sitePath(site.slug)} icon="eye" className="justify-self-start">See it</ButtonLink>}
      <Rows label={`Work on ${site.title}`}>
        <DoorRow href={`/sites/${site.slug}/edit`} icon="pencil" title="Edit" />
        <DoorRow href={`/sites/${site.slug}/messages`} icon="profiles" title="Messages" />
        <DoorRow href={`/sites/${site.slug}/news`} icon="doc" title="News" />
        <DoorRow href={`/sites/${site.slug}/numbers`} icon="gauge" title="Numbers" />
      </Rows>
    </Card>
  );
}

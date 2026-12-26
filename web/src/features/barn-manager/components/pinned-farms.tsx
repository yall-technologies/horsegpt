import Link from "next/link";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { FarmSearch } from "./farm-search";
import { Part, Row, Rows } from "./panel";
import { DropRowButton } from "./tap-button";

type Pinned = { id: string; farm_id: string; profiles: { name: string; slug: string | null } | null };

/** Ranches somebody keeps close at hand: the place they board, a client, a neighbor. Only they see the list. */
export async function PinnedFarms({ barn }: { barn: string }) {
  const { sb } = await db();
  const list = (await loadRows<Pinned>(sb.from("pinned_farms").select("id,farm_id,profiles(name,slug)").order("sort").order("at"))).rows;
  return (
    <Part title="Pinned ranches" about="Ranches you open often. Only you see this list.">
      {list.length > 0 && <Rows label="Pinned ranches">{list.map((p) => <Row key={p.id} title={p.profiles?.slug ? <Link href={`/profiles/${p.profiles.slug}`}>{p.profiles.name}</Link> : p.profiles?.name ?? "A ranch that is private now"} side={<DropRowButton kind="pinned" id={p.id} label="Unpin" variant="ghost" aria={`Unpin ${p.profiles?.name ?? "this ranch"}`} />} />)}</Rows>}
      <FarmSearch barn={barn} use="pin" hide={list.map((p) => p.farm_id)} />
    </Part>
  );
}

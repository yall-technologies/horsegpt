import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { ManagedPageOption, TaggableEntityOption } from "../components/post-as-switcher";
import { MAX_FEED_DEPTH } from "../domain/graph-feed-ranker";
import { namedThings } from "./thing-names";

const MAX_TAGGABLE_ITEMS = 12;
/** What a post can tag. Tasks, papers and payments are linked too, but they are not things to tag. */
const TAGGABLE = new Set(["animal", "organization", "place_venue", "event_show"]);

type ThingRow = {
  thing_uuid: string;
  entity_type: string;
};

type RoleRow = {
  business_id: string;
};

type TraversalRow = {
  connected_uuid: string;
  inverse_relation: string;
  hop: number;
};

function mapEntityKind(entityType: string): ManagedPageOption["kind"] {
  if (entityType === "animal") return "horse";
  if (entityType === "organization") return "business";
  if (entityType === "place_venue") return "farm";
  return "club";
}

/** "ridden_by" reads as "ridden by". */
const plainRelation = (relation: string): string => relation.replaceAll("_", " ");

export async function loadManagedPages(): Promise<{
  managedPages: ManagedPageOption[];
  connectedEntities: TaggableEntityOption[];
}> {
  const me = await getMe();
  if (!me) return { managedPages: [], connectedEntities: [] };

  const sb = await supabaseServer();
  const [{ data: ownedThings }, { data: delegatedRoles }, { data: graphRows }] = await Promise.all([
    sb
      .from("registered_things")
      .select("thing_uuid, entity_type")
      .eq("owner_user_id", me.userId)
      .in("entity_type", ["animal", "organization", "place_venue"]),
    sb
      .from("business_team_roles")
      .select("business_id")
      .eq("user_id", me.userId)
      .eq("status", "active"),
    sb.rpc("graph_traverse_bidirectional", {
      p_root_uuid: me.userId,
      p_max_depth: MAX_FEED_DEPTH,
      p_edge_types: null,
    }),
  ]);

  const roles = (delegatedRoles ?? []) as RoleRow[];
  const edges = (graphRows ?? []) as TraversalRow[];
  const owned = (ownedThings ?? []) as ThingRow[];
  const names = await namedThings([
    ...owned.map((t) => t.thing_uuid), ...roles.map((r) => r.business_id), ...edges.map((e) => e.connected_uuid),
  ]);

  const seenPages = new Set<string>();
  const managedPages: ManagedPageOption[] = [];

  for (const row of owned) {
    if (seenPages.has(row.thing_uuid)) continue;
    seenPages.add(row.thing_uuid);
    const kind = mapEntityKind(row.entity_type);
    const label = names.get(row.thing_uuid)?.name ?? `Unnamed ${kind}`;
    managedPages.push({ thingUuid: row.thing_uuid, label, kind });
  }

  for (const role of roles) {
    if (seenPages.has(role.business_id)) continue;
    seenPages.add(role.business_id);
    managedPages.push({
      thingUuid: role.business_id,
      label: names.get(role.business_id)?.name ?? "Team page",
      kind: "business",
    });
  }

  const seenConnected = new Set<string>();
  const connectedEntities: TaggableEntityOption[] = [];
  for (const edge of edges) {
    const thing = names.get(edge.connected_uuid);
    if (!thing || !TAGGABLE.has(thing.type) || seenConnected.has(edge.connected_uuid)) continue;
    seenConnected.add(edge.connected_uuid);
    connectedEntities.push({
      thingUuid: edge.connected_uuid,
      label: thing.name,
      relation: plainRelation(edge.inverse_relation),
    });
    if (connectedEntities.length >= MAX_TAGGABLE_ITEMS) break;
  }

  return { managedPages, connectedEntities };
}

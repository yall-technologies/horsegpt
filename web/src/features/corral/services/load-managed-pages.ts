import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { ManagedPageOption, TaggableEntityOption } from "../components/post-as-switcher";
import { MAX_FEED_DEPTH } from "../domain/graph-feed-ranker";

const MAX_TAGGABLE_ITEMS = 12;
const UUID_SLICE_START = 0;
const SHORT_ID_LENGTH = 8;

type ThingRow = {
  thing_uuid: string;
  entity_type: string;
  home_key: string;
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

function formatShortLabel(prefix: string, uuid: string): string {
  return `${prefix} #${uuid.slice(UUID_SLICE_START, SHORT_ID_LENGTH)}`;
}

export async function loadManagedPages(): Promise<{
  managedPages: ManagedPageOption[];
  connectedEntities: TaggableEntityOption[];
}> {
  const me = await getMe();
  if (!me) return { managedPages: [], connectedEntities: [] };

  const sb = await supabaseServer();
  const [{ data: ownedThings }, { data: delegatedRoles }, { data: graphRows }] = await Promise.all([
    sb
      .from("things")
      .select("thing_uuid, entity_type, home_key")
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

  const seenPages = new Set<string>();
  const managedPages: ManagedPageOption[] = [];

  for (const row of (ownedThings ?? []) as ThingRow[]) {
    if (seenPages.has(row.thing_uuid)) continue;
    seenPages.add(row.thing_uuid);
    const kind = mapEntityKind(row.entity_type);
    const label = row.home_key ? `${kind.toUpperCase()} ${row.home_key}` : formatShortLabel(kind, row.thing_uuid);
    managedPages.push({ thingUuid: row.thing_uuid, label, kind });
  }

  for (const role of (delegatedRoles ?? []) as RoleRow[]) {
    if (seenPages.has(role.business_id)) continue;
    seenPages.add(role.business_id);
    managedPages.push({
      thingUuid: role.business_id,
      label: formatShortLabel("Team page", role.business_id),
      kind: "business",
    });
  }

  const seenConnected = new Set<string>();
  const connectedEntities: TaggableEntityOption[] = [];
  for (const edge of (graphRows ?? []) as TraversalRow[]) {
    if (seenConnected.has(edge.connected_uuid)) continue;
    seenConnected.add(edge.connected_uuid);
    connectedEntities.push({
      thingUuid: edge.connected_uuid,
      label: formatShortLabel("Connected", edge.connected_uuid),
      relation: edge.inverse_relation,
    });
    if (connectedEntities.length >= MAX_TAGGABLE_ITEMS) break;
  }

  return { managedPages, connectedEntities };
}

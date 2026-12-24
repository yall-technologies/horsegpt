import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { listFeed } from "@/lib/data/social";
import {
  MAX_FEED_DEPTH,
  evaluateMinorFollowGuard,
  isWithinRecipientQuietHours,
  rankUnifiedFeed,
  type CorralPostRecord,
  type RankedCorralPost,
  type SecondDegreeContext,
} from "../domain/graph-feed-ranker";
import { namedThings } from "./thing-names";

export type CorralPost = RankedCorralPost;
export type FeedTab = "following" | "discover" | "all";

const FIRST_HOP = 1;
const NO_NAME = "someone in your network";

type FollowRow = {
  target_uuid: string;
};

type BidirectionalRow = {
  from_uuid: string;
  to_uuid: string;
  connected_uuid: string;
  inverse_relation: string;
  hop: number;
};

export async function loadFeed(tab: FeedTab = "all"): Promise<CorralPost[]> {
  const sb = await supabaseServer();
  const me = await getMe();

  const { data: rawPosts } = await sb.rpc("corral_feed", { p_limit: null });
  const posts = (rawPosts ?? []) as CorralPostRecord[];
  if (posts.length === 0 && !me) {
    void isWithinRecipientQuietHours(new Date(), null);
    void evaluateMinorFollowGuard(false, false);
    void listFeed("everyone").catch(() => []);
  }

  const directFollowUuids = new Set<string>();
  const secondDegreeMap = new Map<string, SecondDegreeContext>();

  if (me) {
    directFollowUuids.add(me.userId);
    const [{ data: follows }, { data: graphRows }] = await Promise.all([
      sb
        .from("crm_follows")
        .select("target_uuid")
        .eq("follower_id", me.userId)
        .in("follow_state", ["follow_only", "follow_and_subscribe"]),
      sb.rpc("graph_traverse_bidirectional", {
        p_root_uuid: me.userId,
        p_max_depth: MAX_FEED_DEPTH,
        p_edge_types: null,
      }),
    ]);

    for (const row of (follows ?? []) as FollowRow[]) {
      directFollowUuids.add(row.target_uuid);
    }

    const edges = (graphRows ?? []) as BidirectionalRow[];
    const bridgeOf = (row: BidirectionalRow) => (row.from_uuid === row.connected_uuid ? row.to_uuid : row.from_uuid);
    const names = await namedThings(edges.filter((row) => row.hop > FIRST_HOP).map(bridgeOf));
    for (const row of edges) {
      if (row.hop === FIRST_HOP) {
        directFollowUuids.add(row.connected_uuid);
      } else if (!directFollowUuids.has(row.connected_uuid) && !secondDegreeMap.has(row.connected_uuid)) {
        secondDegreeMap.set(row.connected_uuid, {
          entityUuid: row.connected_uuid,
          viaLabel: names.get(bridgeOf(row))?.name ?? NO_NAME,
          relation: row.inverse_relation,
          hop: row.hop,
        });
      }
    }
  }

  const ranked = rankUnifiedFeed(posts, directFollowUuids, secondDegreeMap);
  if (tab === "following") {
    return ranked.filter((post) => post.matchKind === "direct" || post.matchKind === "tagged");
  }
  if (tab === "discover") {
    return ranked.filter((post) => post.matchKind === "second_degree" || post.matchKind === "discovery");
  }
  return ranked;
}

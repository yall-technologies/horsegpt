import type { FeedPost } from "@/lib/social-card";

/** Others may use a post's sound or video when everybody sees it and its writer left that on. The database holds the same rule. */
export const mayReuse = (p: Pick<FeedPost, "mine" | "audience"> & { more: Pick<FeedPost["more"], "no_remix" | "members_only"> }): boolean =>
  !p.more.no_remix && (p.mine || (p.audience === "everyone" && !p.more.members_only));

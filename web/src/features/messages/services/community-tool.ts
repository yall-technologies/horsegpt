import "server-only";
import { call } from "./call";

// Start a community, or add or take out a group (horsegpt.community_create, community_group_set). Joining a group
// happens on the group's own page, by the Group's own rule.
type In = { name?: string; about?: string; page?: string | null; community?: string; group?: string; add?: boolean };

export function communityTool(tool: "create" | "group", i: In) {
  if (tool === "create") return call<string>("community_create", { p_name: i.name, p_about: i.about ?? "", p_page: i.page ?? null });
  return call<string>("community_group_set", { p_community: i.community, p_group: i.group, p_in: Boolean(i.add) });
}

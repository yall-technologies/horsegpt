// Kinds of conversation (horsegpt_lockbox.dm_threads.kind, Messages change file M3).
export type ThreadKind = "direct" | "group" | "team" | "page_channel" | "page_inbox";

export const KIND_LABEL: Record<ThreadKind, string> = {
  direct: "Message",
  group: "Group chat",
  team: "Team chat",
  page_channel: "Page updates",
  page_inbox: "Page inbox",
};

// What a member can mute: a person, a page, a group, or one private chat.
export const MUTE_KINDS = ["member", "profile", "group", "chat"] as const;
export type MuteKind = (typeof MUTE_KINDS)[number];
export const MUTE_KIND_LABEL: Record<MuteKind, string> = { member: "Member", profile: "Page", group: "Group", chat: "Private chat" };
export const isMuteKind = (v: unknown): v is MuteKind => MUTE_KINDS.some((k) => k === v);

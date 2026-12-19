// A member's alerts for one conversation: every message, only mentions of them, or none.
export type NotifyLevel = "all" | "mentions" | "none";
export const NOTIFY_LEVELS: NotifyLevel[] = ["all", "mentions", "none"];

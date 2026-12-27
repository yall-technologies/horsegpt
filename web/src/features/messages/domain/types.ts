// The shapes every Messages screen shares, on the phone and on the server.
export type ChatKind = "direct" | "page" | "group" | "barn";
export type FileKind = "photo" | "video" | "voice" | "file";
export type ChatFile = { kind: FileKind; path: string; name?: string; alt?: string; seconds?: number; url?: string | null };
export type CardKind = "animal" | "profile" | "event" | "place" | "poll" | "checklist";
export type ChatCard = {
  kind: CardKind; title: string; id?: string; link?: string; sub?: string; lat?: number; lng?: number;
  options?: string[]; many?: boolean; closed?: string;
};
export type ReactionCount = { kind: string; n: number; mine: boolean };
export type Vote = { choice: number; n: number; mine: boolean; names: string[] };
export type ReplyTo = { id: string | null; name?: string; body?: string };

export type ChatRow = {
  chat: string; kind: ChatKind; title: string; other_id: string | null; link: string | null; photo: string | null; my_page: boolean; page_name: string | null;
  preview: string | null; last_at: string | null; last_mine: boolean; last_by: string | null; seen: boolean; unread: number; pinned: boolean; muted: boolean; archived: boolean; state: string; covers: boolean;
};
export type ChatHead = {
  chat: string; kind: ChatKind; title: string; other_id: string | null; link: string | null; photo: string | null; page_id: string | null; page_name: string | null; my_page: boolean;
  can_send: string; state: string; people: number; nickname: string | null; alerts: "all" | "mentions" | "none" | "muted"; muted_until: string | null; pinned: boolean; archived: boolean;
  other_read_at: string | null; active_now: boolean; blocked: boolean; covers_contacts: boolean; can_manage: boolean; started_at: string | null; last_read_at: string | null;
};
export type ChatMessage = {
  id: string; sender: string; sender_name: string; mine: boolean; body: string | null; attachments: ChatFile[]; card: ChatCard | null; reply: ReplyTo | null;
  /** Set on the server for the reader alone: they muted the sender, or the words look like a scam (why, in plain words). */
  muted?: boolean; warn?: string[];
  reactions: ReactionCount[]; votes: Vote[] | null; edited_at: string | null; pinned: boolean; saved: boolean; automatic: boolean; hidden: boolean; for_me: boolean; created_at: string;
};
export type ChatPerson = { user_id: string; name: string; role: string; is_me: boolean; can_message: boolean; read_at: string | null; handle: string | null };
export type Pulse = { changed_at: string | null; typing: string[]; other_read_at: string | null };
export type ChatUpdate = { pulse: Pulse; messages?: ChatMessage[]; canSend?: string };
export type FoundMessage = { id: string; chat: string; kind: ChatKind; title: string; sender_name: string; mine: boolean; body: string; created_at: string; covers: boolean };
export type LaterItem = { id: string; chat: string; title: string; kind: "send" | "remind"; body: string; due_at: string; repeats: Repeats; status: string; why: string | null };
/** timed: goes out by itself. waits: goes out when someone opens Messages. off: the switch in Admin is off. */
export type LaterState = "timed" | "waits" | "off";
export type Repeats = "none" | "daily" | "weekly" | "monthly";
export type PageUpdate = { id: string; page_id: string; page_name: string; slug: string; body: string; mine: boolean; fresh: boolean; created_at: string };
export type MyPage = { id: string; name: string; slug: string; waiting: number };
export type PageReply = { id: string; label: string; body: string; words: string[] };
export type PageSetup = { name: string; slug: string; hello: string | null; away_on: boolean; away: string | null; followers: number };
export type Prefs = { receipts: boolean; presence: boolean; who: "everyone" | "people_i_know" };
export type Pick = { id: string; title: string; sub?: string };

/** What goes with the words of a message. client is made on the phone, so a message sent twice after a lost signal is still one message. */
export type SendExtra = { client: string; reply_to?: string; attachments?: ChatFile[]; card?: Partial<ChatCard>; mentions?: string[]; mentions_all?: boolean };
/** Admin's numbers and switches, read on the server and handed to the screen. */
export type ChatRules = {
  length: number; files: number; fileMb: number; voiceSeconds: number; shown: number; refreshSeconds: number; editMinutes: number; pollChoices: number; laterDays: number; careDays: number;
  voice: boolean; polls: boolean; later: boolean; mute: boolean;
};
/** What an open chat goes by: Admin's rules, and whether messages set for later go out on time. */
export type RoomRules = ChatRules & { laterState: LaterState };
export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string; code?: string };
export type SavedMessage = { id: string; chat: string; title: string; sender_name: string; mine: boolean; body: string; created_at: string; covers: boolean };
export type ChildChat = { chat: string; kind: ChatKind; title: string; last_at: string | null; messages: number; left_at: string | null };
export type ChildMessage = {
  id: string; from_teen: boolean; sender_name: string; body: string | null; attachments: ChatFile[]; card: ChatCard | null; created_at: string; removed: boolean; edited_at: string | null; earlier: string[];
};
export type ChildRules = { private_off: boolean; groups_off: boolean; set_at: string | null };
export type Box = "main" | "requests" | "archived";
export type Later = { chat: string; kind: "send" | "remind"; body: string; due: string; repeats: Repeats; message?: string };
export type ChatChoice = "pinned" | "archived" | "unread" | "muted" | "alerts" | "nickname" | "cleared";

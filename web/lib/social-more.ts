// What a post can carry beyond its words and photos, as its card shows it. A part that isn't there is left out of the row.
export type PostFileKind = "sound" | "video" | "document";
export type PostFile = { path: string; kind: PostFileKind; name: string | null; seconds: number | null; url?: string | null };
/** Changes to how a video plays. The file itself is never changed, so every one can be taken back. */
export type Clip = { start?: number; end?: number; speed?: number; muted?: boolean; chapters?: { at: number; label: string }[]; words?: { from: number; to: number; text: string }[] };
export type Sticker = { kind: "countdown" | "link" | "question"; label: string; at?: string; url?: string };
export type LiveKind = "video" | "sound" | "together";
export type LiveState = "soon" | "live" | "ended";
export type Live = {
  kind: LiveKind; state: LiveState; link?: string; questions: boolean; starts_at: string; ended_at?: string; watching: number; reminded: boolean;
  my_part?: "host" | "speaker" | "moderator"; my_said?: "asked" | "yes"; helps: boolean; talking: { name: string; watch?: string; host: boolean; me: boolean }[];
};
export type Beside = { id: string; how: "side" | "after"; author_name: string; path?: string; long: boolean; clip?: Clip; url?: string | null; sound_path?: string; sound_url?: string | null } | { gone: true };
export type Tone = "sand" | "teal" | "gold" | "ink";
export type SetKind = "series" | "podcast" | "folder";

export type PostMore = {
  members_only?: true; made_with_ai?: true; no_remix?: true; recommends?: true; has_spot?: true; asked_me?: true; i_boosted?: true; can_note?: true;
  topic?: string; tone?: Tone; captions?: string[]; sticker?: Sticker; clip?: Clip; file?: PostFile; boosts?: number;
  sound_path?: string; sound_url?: string | null; sound_of?: { id: string; author_name: string }; beside?: Beside; listing?: { id: string; title: string };
  paid_with?: string; paid_with_slug?: string; live?: Live; with?: { name: string }[]; sets?: { id: string; name: string; kind: SetKind }[]; note?: { body: string; source?: string };
};

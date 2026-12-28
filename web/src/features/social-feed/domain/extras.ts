import type { Clip, LiveKind, Sticker, Tone } from "@/lib/social-more";

type Named = { id: string; name: string };
export type LiveDraft = { kind: LiveKind; link: string; questions: boolean; startsAt: string };
/** What a post carries beyond words, photos and who sees it, while it is being written. */
export type Extras = {
  membersOnly: boolean; nameless: boolean; madeWithAi: boolean; noRemix: boolean; recommends: boolean;
  topic: string; tone: Tone | ""; listing: string; paidWith: string; paidPage: string; sticker: Sticker | null; spot: { lat: number; lng: number } | null;
  clip: Clip; soundOf: Named | null; beside: Named | null; how: "side" | "after"; people: Named[]; live: LiveDraft | null;
};
export const NO_EXTRAS: Extras = {
  membersOnly: false, nameless: false, madeWithAi: false, noRemix: false, recommends: false, topic: "", tone: "", listing: "", paidWith: "", paidPage: "", sticker: null, spot: null,
  clip: {}, soundOf: null, beside: null, how: "side", people: [], live: null,
};

export type SentFile = { path: string; kind: "sound" | "video" | "document"; name: string; seconds: number | null };
/** The database's names for the same things. Only what is set is sent. */
export type ExtrasSent = {
  members_only?: true; anonymous?: true; made_with_ai?: true; no_remix?: true; recommends?: true; topic?: string; tone?: Tone; listing?: string; paid_with?: string; paid_with_page?: string; sticker?: Sticker; lat?: number; lng?: number;
  clip?: Clip; sound_path?: string; sound_of?: string; beside?: string; beside_how?: "side" | "after"; with?: string[]; live?: { kind: LiveKind; link: string; questions: boolean; starts_at: string }; file?: SentFile; captions?: string[];
};

const yes = <K extends string>(key: K, on: boolean) => (on ? ({ [key]: true } as Record<K, true>) : {});

export function toSend(x: Extras, files: { file: SentFile | null; sound: string | null; captions: string[] }): ExtrasSent {
  const label = x.sticker?.label.trim();
  return {
    ...yes("members_only", x.membersOnly), ...yes("anonymous", x.nameless), ...yes("made_with_ai", x.madeWithAi), ...yes("no_remix", x.noRemix), ...yes("recommends", x.recommends),
    ...(x.topic && { topic: x.topic }), ...(x.tone && { tone: x.tone }), ...(x.listing && { listing: x.listing }), ...(x.paidWith.trim() && { paid_with: x.paidWith.trim() }), ...(x.paidPage && { paid_with_page: x.paidPage }),
    ...(x.sticker && label && { sticker: { ...x.sticker, label } }), ...(x.spot ?? {}), ...(Object.keys(x.clip).length > 0 && { clip: x.clip }),
    ...(files.sound && { sound_path: files.sound }), ...(!files.sound && x.soundOf && { sound_of: x.soundOf.id }), ...(x.beside && { beside: x.beside.id, beside_how: x.how }),
    ...(x.people.length > 0 && { with: x.people.map((p) => p.id) }), ...(files.file && { file: files.file }), ...(files.captions.some(Boolean) && { captions: files.captions }),
    ...(x.live && { live: { kind: x.live.kind, link: x.live.link.trim(), questions: x.live.questions, starts_at: (x.live.startsAt ? new Date(x.live.startsAt) : new Date()).toISOString() } }),
  };
}

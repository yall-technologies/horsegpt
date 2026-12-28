export type Facts = {
  season_year: number; method: string | null; bred_dates: string[]; mare: string | null; mare_registry: string | null; recipient: string | null; stallion: string | null; stallion_registry: string | null;
  fee_cents?: number | null; booking_fee_cents?: number | null; chute_fee_cents?: number | null; live_foal?: boolean; foaled_on?: string | null; foal?: string | null; foal_sex?: string | null; foal_color?: string | null;
};
export type Signature = { side: "mare" | "stallion"; typed_name: string; for_minor: boolean; signed_at: string; words_mark: string };
export type Contract = {
  id: string; terms: Facts; body: string | null; state: "sent" | "signed" | "declined" | "void"; on_paper: boolean; sent_at: string; done_at: string | null; done_note: string | null; words_hidden: boolean; signatures: Signature[];
};
export type Certificate = { id: string; facts: Facts; typed_name: string; signed_at: string };

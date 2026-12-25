// Shapes shared across the Invites and Affiliates app. Types only.

// email = who the invite is for (an email address, or an E.164 number when phone is set).
export type InviteState = { error?: string; link?: string; email?: string; phone?: boolean; id?: string; emailed?: boolean; emailFailed?: boolean };

export type InviteRow = { id: string; email: string | null; label: string | null; channel: string; created_at: string; sent_at: string | null; opened_at: string | null; used_at: string | null; status: string; replaced?: boolean };
export type InviteCounts = { made: number; sent: number; opened: number; joined: number };
export type ChainLink = { depth: number; user_id: string; display_name: string; handle?: string | null };
export type InvitePreview = { from: string | null; emailHint: string | null; phoneHint: string | null };

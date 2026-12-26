export type PasskeyStart = { challenge: string; site: string; userId: string; name: string; known: string[] };
export type NewPasskey = { challenge: string; credentialId: string; publicKey: string; algorithm: number; clientDataJSON: string; authenticatorData: string; label: string };
export type PasskeyAnswer = { challenge: string; credentialId: string; clientDataJSON: string; authenticatorData: string; signature: string };
export type PasskeyResult = { ok: true } | { ok: false; message: string };
export type LinkedDevice = { id: string; device_label: string; created_at: string; last_used_at: string | null };

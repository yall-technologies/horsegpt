// Calendar link for Google / Apple Calendar. The secret is shown once, right after it is made: only a hash is kept.
export type FeedResult = { ok: boolean; message: string; url?: string; webcal?: string };

export const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

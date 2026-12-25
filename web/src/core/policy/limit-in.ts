/** The number the database names in a limit message ("HG_INVITE_LIMIT: 25 invites a day"), so a screen says the limit Admin set. */
export const limitIn = (message: string): string | null => /HG_[A-Z_]+: (\d+) /.exec(message)?.[1] ?? null;

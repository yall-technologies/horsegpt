type Row = { key: string; enabled: boolean };

/** Is one app switched on? Only a row that says off turns it off: a missing row or a failed read never hides a member's records. */
export const appIsOn = (rows: Row[] | null, key: string) => rows?.find((r) => r.key === key)?.enabled !== false;

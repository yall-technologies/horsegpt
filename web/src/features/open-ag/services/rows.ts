// The columns each Open Ag screen reads. The database's access rules decide which rows come back.
export type Circle = { id: string; owner_user_id: string; circle_name: string; connection_code: string; status: string };
export type Shared = { id: string; owner_id: string; title: string; body: string | null; url: string | null; created_at: string };
export type Person = { user_id: string; name: string; role: string };
export type Find = { id: string; fact_key: string; source_url: string; verified: boolean };
export type KeyAsk = { id: string; owner_id: string; app_name: string; what_for: string; status: string; answer_note: string | null; key_id: string | null; created_at: string };
export type Key = { id: string; label: string; enabled: boolean };
export const COLS = {
  circle: "id,owner_user_id,circle_name,connection_code,status",
  shared: "id,owner_id,title,body,url,created_at",
  find: "id,fact_key,source_url,verified",
  ask: "id,owner_id,app_name,what_for,status,answer_note,key_id,created_at",
  key: "id,label,enabled",
} as const;

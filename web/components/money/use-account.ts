"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

// One JSON value saved on the member's account (a jsonb column of horsegpt.member_settings), so it follows them from
// phone to laptop. Same shape as useLocal: [JSON string or null, set]. A value an older version left in this browser
// (localStorage oldKey) is moved up to the account once, then removed from the browser.
// where: "loading" until the account answers, "account" when saved there, "device" only if the account can't be reached
// (no signal or not signed in): then it keeps working in this browser and says so.
export type AccountColumn = "recurring_bills" | "budgets" | "first_aid_kit";
export type Where = "loading" | "account" | "device";

export function useAccount(column: AccountColumn, oldKey: string): [string | null, (v: string) => void, Where] {
  const [value, setValue] = useState<string | null>(null);
  const [where, setWhere] = useState<Where>("loading");
  const uid = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    const local = () => { try { return localStorage.getItem(oldKey); } catch { return null; } };
    (async () => {
      const sb = supabaseBrowser();
      const { data: u } = await sb.auth.getUser();
      if (!live) return;
      if (!u.user) { setValue(local()); setWhere("device"); return; }
      uid.current = u.user.id;
      const { data, error } = await sb.from("member_settings").select(column).eq("user_id", u.user.id).maybeSingle();
      if (!live) return;
      if (error) { setValue(local()); setWhere("device"); return; }
      const saved = (data as Record<string, unknown> | null)?.[column];
      const empty = saved == null || (Array.isArray(saved) ? saved.length === 0 : typeof saved === "object" && Object.keys(saved as object).length === 0);
      const old = local();
      if (empty && old) {
        // Move what this browser had up to the account, once.
        let parsed: unknown = null;
        try { parsed = JSON.parse(old); } catch { /* bad old value: drop it */ }
        if (parsed != null) {
          const { error: e2 } = await sb.from("member_settings").upsert({ user_id: u.user.id, [column]: parsed }, { onConflict: "user_id" });
          if (!live) return;
          if (e2) { setValue(old); setWhere("device"); return; }
        }
        try { localStorage.removeItem(oldKey); } catch { /* fine */ }
        setValue(parsed == null ? null : old); setWhere("account"); return;
      }
      setValue(saved == null ? null : JSON.stringify(saved)); setWhere("account");
    })().catch(() => { if (live) { setValue(local()); setWhere("device"); } });
    return () => { live = false; };
  }, [column, oldKey]);

  const set = useCallback((next: string) => {
    setValue(next);
    if (where !== "account" || !uid.current) { try { localStorage.setItem(oldKey, next); } catch { /* private mode */ } return; }
    let parsed: unknown;
    try { parsed = JSON.parse(next); } catch { return; }
    const id = uid.current;
    void supabaseBrowser().from("member_settings").upsert({ user_id: id, [column]: parsed }, { onConflict: "user_id" })
      .then(({ error }) => { if (error) { try { localStorage.setItem(oldKey, next); } catch { /* */ } setWhere("device"); } });
  }, [column, oldKey, where]);

  return [value, set, where];
}

export const whereNote = (w: Where) =>
  w === "account" ? "Saved to your account, so it shows on your phone and computer."
    : w === "device" ? "Couldn't reach your account, so this is saved on this phone or computer for now."
    : "Loading from your account...";

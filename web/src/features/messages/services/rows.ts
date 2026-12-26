import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

export const rows = async <T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> => loadRows<T>((await supabaseServer()).rpc(fn, args));

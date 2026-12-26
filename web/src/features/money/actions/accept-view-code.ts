"use server";
import { readLiveFlag } from "@core/policy/live-flag";
import { text } from "../domain/form";
import { runSave } from "../services/run-save";

const CODE_LEN = 64;

export async function acceptViewCode(f: FormData): Promise<{ ok: boolean; message: string; shareId?: string }> {
  const code = text(f, "code", CODE_LEN);
  if (!code) return { ok: false, message: "That link has no code in it. Ask for a new one." };
  if (!(await readLiveFlag("money_viewers"))) return { ok: false, message: "Sharing the books is switched off." };
  let shareId = "";
  const r = await runSave("accept view code", async (sb) => {
    const got = await sb.rpc("money_viewer_accept", { p_code: code });
    shareId = typeof got.data === "string" ? got.data : "";
    return { error: got.error, message: "You can look at these books now." };
  });
  return r?.ok ? { ...r, shareId } : { ok: false, message: r?.message ?? "" };
}

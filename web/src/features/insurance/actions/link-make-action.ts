"use server";
import { runSave } from "@features/money/server";
import { id as idIn } from "@core/forms/read";

/** Makes a private link to a packet. The link is shown once: only a fingerprint of it is kept. */
export async function linkMakeAction(f: FormData): Promise<{ ok: boolean; message: string; path?: string }> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That claim is gone. Reload the page." };
  let code = "";
  const r = await runSave("packet link", async (sb) => {
    const { data, error } = await sb.rpc("cover_link_make", { p_claim: id });
    code = typeof data === "string" ? data : "";
    return { error, message: "Copy the link now. It isn't shown again." };
  });
  return { ok: Boolean(r?.ok), message: r?.message ?? "", path: r?.ok ? `/claim-packet/${code}` : undefined };
}

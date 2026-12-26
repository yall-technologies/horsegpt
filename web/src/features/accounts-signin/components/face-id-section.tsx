import { ErrorState } from "@core/ui";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { LinkedDevice } from "../domain/passkey-types";
import { FaceIdDevices } from "./face-id-devices";

/** Face ID for payouts, on the Settings page. */
export async function FaceIdSection() {
  const sb = await supabaseServer();
  const { rows, state } = await loadRows<LinkedDevice>(sb.from("user_passkeys").select("id, device_label, created_at, last_used_at").order("created_at"));
  return (
    <section id="face-id" aria-labelledby="h-face" className="rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 id="h-face" className="mb-4">Face ID for payouts</h2>
      {state === "ok" ? <FaceIdDevices devices={rows} /> : <ErrorState title="Your devices didn't load." body="Reload to try again." />}
    </section>
  );
}

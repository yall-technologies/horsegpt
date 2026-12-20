import { supabaseServer } from "@core/supabase/server";

/** Product admin editor for horsegpt.feature_flags so every switch has a screen. */
export async function FlagsEditor() {
  const sb = await supabaseServer();
  const { data } = await sb.from("feature_flags").select("key, enabled, description").order("key");
  const rows = (data ?? []) as { key: string; enabled: boolean; description: string }[];
  return (
    <section className="mt-8">
      <h2>Feature flags</h2>
      <ul className="mt-3 grid gap-2">
        {rows.map((r) => (
          <li key={r.key} className="rounded-[12px] border border-line p-3">
            <span className="font-semibold">{r.key}</span> · {r.enabled ? "On" : "Off"}
            <p className="text-[15px] text-muted">{r.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

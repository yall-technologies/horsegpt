import { belled } from "./keep-data";
import { KeepTap } from "./keep-forms";

// Turn on every post from someone I follow (they aren't told).
export async function BellButton({ target }: { target: string }) {
  const on = await belled(target);
  return <KeepTap what={on ? "unbell" : "bell"} hidden={{ target }} label={on ? "Bell on" : "Turn on bell"} pressed={on} />;
}

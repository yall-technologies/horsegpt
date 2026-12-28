import { teamPowers } from "@/lib/barn-team";
import { myBarns, type MyBarn } from "@/lib/data/my-barns";
import { workPick } from "@/lib/data/work-barn";
import { BarnPicker } from "./barn-picker";

/** Which barn an older barn screen is about, for people who run or work at more than one. A screen with its own rule hands in its barns. */
export async function BarnChoice({ barns, current }: { barns?: readonly MyBarn[]; current?: MyBarn | null }) {
  const list = barns ?? (await myBarns()).rows.filter((b) => teamPowers(b).team);
  const barn = current ?? (await workPick(list));
  return <BarnPicker barns={list.map((b) => ({ id: b.barn_id, name: b.name }))} current={barn?.barn_id ?? ""} />;
}

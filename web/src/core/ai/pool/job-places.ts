// Which AI a kind of job may use, and in what order. Admin picks it: one setting for each job (ai_use_*) and the switch cloud_ai.
// Pure, so it is unit tested. An unknown word allows nothing.
export type AiJob = "chat" | "search" | "papers" | "facts" | "photos" | "ads" | "embed";
export type Place = "own" | "cloud";

const ORDER: Readonly<Record<string, readonly Place[]>> = {
  off: [], own: ["own"], own_first: ["own", "cloud"], cloud_first: ["cloud", "own"], cloud: ["cloud"],
};

export function placesIn(choice: string, cloudOn: boolean): Place[] {
  return (ORDER[choice] ?? []).filter((place) => place === "own" || cloudOn);
}

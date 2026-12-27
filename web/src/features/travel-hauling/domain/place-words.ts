import { stateName } from "../../../../lib/travel/states.ts";

/** True when the place already ends its own way with this state: "Ada, OK", "Ada, Oklahoma" or "Ada, OK 74820". */
function saysState(place: string, code: string): boolean {
  const zip = "(\\s+\\d{5}(-\\d{4})?)?\\s*$";
  return new RegExp(`(^|[,\\s])${code}${zip}`).test(place) || new RegExp(`(^|,)\\s*${stateName(code)}${zip}`, "i").test(place);
}

/** A place with its states after it, each state said once. */
export function placeWords(place: string | null | undefined, states: readonly (string | null | undefined)[]): string {
  const at = place?.trim() ?? "";
  const rest = states.filter((c): c is string => Boolean(c) && !saysState(at, c ?? "")).map(stateName);
  return [at, ...rest].filter(Boolean).join(", ");
}

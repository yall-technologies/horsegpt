import "server-only";
import { REQUIRED_KEYS, keyState } from "../domain/required-keys";
import { listAsks, listRules, listSwitches } from "./read-studio";

export async function readStarterStatus() {
  const [asks, switches, rules] = await Promise.all([listAsks(), listSwitches(), listRules()]);
  const keys = REQUIRED_KEYS.map((row) => ({ ...row, state: keyState(row.name, row.runtime) }));
  return {
    asks: asks.state,
    switches: switches.state,
    rules: rules.state === "ok" && rules.rows.length === 0 ? "missing" : rules.state,
    keys,
  };
}

import "server-only";
import { switchOn } from "./switch-on";

export type ActionSwitches = { edit: boolean; reactions: boolean; pins: boolean; saved: boolean };

// Which message actions Admin Studio has on (each off hides the action; existing items stay readable).
export async function actionSwitches(): Promise<ActionSwitches> {
  const [edit, reactions, pins, saved] = await Promise.all([
    switchOn("messages_edit_on"), switchOn("messages_reactions_on"), switchOn("messages_pins_on"), switchOn("messages_saved_on"),
  ]);
  return { edit, reactions, pins, saved };
}

"use server";
import { revalidatePath } from "next/cache";
import { loadRidePrefs, saveRidePrefs } from "../data/prefs";
import { isChartPin, togglePin } from "../domain/chart-pins";
import { str } from "../data/action-shared";

const PIN_CHARS = 40;

export async function pinChartAction(f: FormData): Promise<void> {
  const pin = str(f, "pin", PIN_CHARS);
  if (!isChartPin(pin)) return;
  await saveRidePrefs({ pins: togglePin((await loadRidePrefs()).pins, pin) });
  revalidatePath("/ride/progress");
}

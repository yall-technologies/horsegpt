"use server";
import { appCall } from "../services/app-call";

export async function savePins(apps: string[]) {
  return appCall("app_pins_save", { p_apps: apps });
}

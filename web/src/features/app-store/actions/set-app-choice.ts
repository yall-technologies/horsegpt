"use server";
import { appCall } from "../services/app-call";

export async function setAppChoice(app: string, choice: { hidden?: boolean; onPage?: boolean }) {
  return appCall("app_choice_set", { p_app: app, p_hidden: choice.hidden ?? null, p_on_page: choice.onPage ?? null });
}

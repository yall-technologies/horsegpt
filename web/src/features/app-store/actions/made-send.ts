"use server";
import { appCall } from "../services/app-call";

export async function sendMadeApp(id: string, send: boolean) {
  return appCall<"in_review" | "live" | "draft">("mini_app_send", { p_app: id, p_send: send });
}

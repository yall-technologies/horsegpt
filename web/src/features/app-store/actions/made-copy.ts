"use server";
import { appCall } from "../services/app-call";

export async function copyMadeApp(id: string) {
  return appCall<string>("mini_app_copy", { p_app: id });
}

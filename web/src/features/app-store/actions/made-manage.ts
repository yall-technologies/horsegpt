"use server";
import type { ManageStep } from "../domain/made-app";
import { appCall } from "../services/app-call";

export async function manageMadeApp(id: string, step: ManageStep) {
  return appCall<string>("mini_app_manage", { p_app: id, p_do: step });
}

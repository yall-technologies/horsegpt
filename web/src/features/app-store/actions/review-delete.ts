"use server";
import { appCall } from "../services/app-call";

export async function deleteReview(app: string) {
  return appCall("app_review_delete", { p_app: app });
}

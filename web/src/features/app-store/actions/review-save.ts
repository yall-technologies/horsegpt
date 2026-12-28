"use server";
import { appCall } from "../services/app-call";

export async function saveReview(app: string, stars: number, words: string) {
  return appCall<string>("app_review_save", { p_app: app, p_stars: stars, p_words: words.trim() || null });
}

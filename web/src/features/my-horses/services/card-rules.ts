import "server-only";
import { CARD } from "../config/limits";
import { appSettings } from "./app-settings";

/** What Admin set for shared cards, page visits and followed-horse news. */
export async function cardRules() {
  const set = await appSettings();
  const daysMax = set.number("horse_card_days_max", CARD.daysMax);
  return { on: set.text("horse_cards_on", "true") === "true", daysMax, daysFirst: Math.min(daysMax, set.number("horse_card_days_first", CARD.daysFirst)),
    viewDays: set.number("horse_views_days", CARD.viewDays), newsDays: set.number("horse_news_days", CARD.newsDays) };
}

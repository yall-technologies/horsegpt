// Actions chat does not fill in: each one answers with the page where the member does it.
import { spending } from "../gates.ts";

export type PageAction = { key: string; asks: string; say: string; link: { href: string; label: string }; gate: (low: string) => boolean };

export const PAGES: PageAction[] = [
  { key: "add_training_plan", asks: "Build a training plan", say: "Build a training plan on the Plans page.", link: { href: "/ride/plans", label: "Training plans" },
    gate: (low) => /\btraining plan\b/.test(low) },
  { key: "write_horse_story", asks: "Write a horse's story", say: "Write the story on your horse's page.", link: { href: "/horses", label: "My horses" },
    gate: (low) => /\bwrite\b.*\bstory\b/.test(low) },
  { key: "enter_show", asks: "Enter a show", say: "Enter on the event's page, where you can pick the class.", link: { href: "/events", label: "Events" },
    gate: (low) => /\b(?:enter|sign (?:me )?up)\b.*\b(?:show|class|race|event|barrels|jackpot|rodeo)\b/.test(low) && !spending(low) && !/\bentry fee\b/.test(low) },
  { key: "post_listing", asks: "Post a new marketplace ad", say: "Post your ad on the new ad page, where you can add photos.", link: { href: "/market/new", label: "Post an ad" },
    gate: (low) => /\b(?:post|list|put|make|create|add)\b.*\b(?:ad|listing|for sale|for lease|marketplace)\b/.test(low) && !/\b(?:sold|pending|down|back|search|expense|remind)\b/.test(low) },
];

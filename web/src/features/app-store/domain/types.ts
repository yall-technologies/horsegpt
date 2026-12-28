import type { IconName } from "@core/ui/icons";

export type AppTone = "teal" | "gold" | "cream" | "ink";

/** One row of horsegpt.app_list(): an app and what this member did with it. */
export type AppRow = {
  app_key: string; name: string; tagline: string; description: string; category: string; icon: string; tone: AppTone;
  home_path: string; sort_order: number; in_store: boolean; pinnable: boolean; always_on: boolean; audience: "members" | "admins";
  age_rating: string; permissions: string[]; approval: string; is_on: boolean;
  pin_order: number | null; hidden: boolean; on_page: boolean; opens: number; last_opened_at: string | null;
};

/** One row of horsegpt.mini_app_list(): an app a member made. */
export type MadeAppRow = {
  id: string; app_key: string; name: string; tagline: string; category: string; icon: string; tone: AppTone; state: "private" | "live" | "paused";
  mine: boolean; maker: string | null; open_state: "draft" | "in_review" | "sent_back" | null;
  pin_order: number | null; hidden: boolean; on_page: boolean; opens: number; last_opened_at: string | null; updated_at: string;
};

/** What every list, tile and button in the app reads, whichever kind of app it is. */
export type StoreApp = {
  key: string; name: string; tagline: string; description: string; category: string; icon: IconName; tone: AppTone;
  /** The screen it opens, after any moved address. */
  href: string;
  order: number; inStore: boolean; pinnable: boolean; alwaysOn: boolean; adminOnly: boolean; isOn: boolean;
  ageRating: string; permissions: readonly string[];
  pinOrder: number | null; hidden: boolean; onPage: boolean; opens: number; lastOpenedAt: string | null;
  /** Set when another app already is this screen: it gets no second tile, and opens that one. */
  sameAs: string | null;
  made: boolean; maker: string | null;
};

export type AppPicks = { pins: readonly string[]; hidden: readonly string[]; onPage: readonly string[] };
export type StoreData = {
  apps: readonly StoreApp[]; pinsMax: number; recentMax: number; reviewsOn: boolean; makingOn: boolean;
  /** The list came from the database. False: it couldn't be read, and what shows is the built-in list. */
  listRead: boolean;
  /** This member already saved pins on their account. */
  fromAccount: boolean;
};
export type Rating = { app_key: string; stars: number; reviews: number };
export type Review = { id: string; mine: boolean; name: string | null; stars: number; words: string | null; updated_at: string; hidden: boolean };
export type PageApp = Pick<AppRow, "app_key" | "name" | "tagline" | "icon" | "tone" | "home_path">;

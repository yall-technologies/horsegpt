import { STORE } from "../../catalog.ts";
import type { AppRow, AppTone } from "./types";

const TONE_OF: Readonly<Record<string, AppTone>> = { "#0B6E66": "teal", "#F2C14E": "gold", "#F8F4EA": "cream", "#14201F": "ink" };
const ALWAYS_ON = new Set(["accounts-signin", "safety", "trust-safety", "app-shell", "app-store", "admin-studio", "admin-support"]);
const FIRST_PINS = ["chat-ai", "my-horses", "today-reminders", "events-entries", "money"];
const NOT_APPS = new Set(["core", "test-tooling"]);
const ORDER_STEP = 10;

/** The list built into the code: used only when the database list can't be read, so the menu is never empty. */
export function seedRows(): AppRow[] {
  return Object.entries(STORE).filter(([key]) => !NOT_APPS.has(key)).map(([key, s], i) => ({
    app_key: key, name: s.storeName, tagline: s.tagline, description: s.description, category: s.storeCategory, icon: "areas",
    tone: TONE_OF[s.iconBgHex] ?? "teal", home_path: s.universalPath, sort_order: (i + 1) * ORDER_STEP, in_store: !s.hiddenFromStore, pinnable: true,
    always_on: ALWAYS_ON.has(key), audience: "members", age_rating: s.ageRating, permissions: [...s.requiredPermissions], approval: s.approval, is_on: true,
    pin_order: FIRST_PINS.includes(key) ? FIRST_PINS.indexOf(key) + 1 : null, hidden: false, on_page: false, opens: 0, last_opened_at: null,
  }));
}

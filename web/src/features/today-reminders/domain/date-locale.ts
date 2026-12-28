import type { Lang } from "@core/i18n";

/** Which way dates are written for a member's language. Nothing set means the site's usual way. */
export const dateLocale = (lang: Lang) => (lang === "es" ? "es-US" : undefined);

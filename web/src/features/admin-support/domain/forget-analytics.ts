// What usage tracking leaves in a browser: PostHog's own entries (ph_...) and our two "already counted" notes.
// PostHog's separate "this person said no" note (__ph_opt_in_out_...) is not one of them: it holds no id and stays.
const LEFTOVER = /^(ph_|hg-visit-days$|hg-counted:)/;

export const isLeftover = (name: string): boolean => LEFTOVER.test(name);

/** Every address a cookie could have been set for: "www.horsegpt.com" gives itself and "horsegpt.com". */
export function cookieDomains(host: string): string[] {
  const parts = host.split(".");
  return parts.slice(0, -1).map((_, i) => parts.slice(i).join("."));
}

function clearStore(open: () => Storage) {
  try {
    const store = open();
    Object.keys(store).filter(isLeftover).forEach((k) => store.removeItem(k));
  } catch { /* storage blocked: nothing was kept there */ }
}

/** Removes what usage tracking left behind, so a no leaves nothing in the browser. */
export function forgetAnalytics(): void {
  clearStore(() => localStorage);
  clearStore(() => sessionStorage);
  try {
    const names = document.cookie.split(";").map((c) => c.replace(/=.*$/s, "").trim()).filter(isLeftover);
    for (const name of names) {
      const gone = `${name}=; path=/; max-age=0`;
      document.cookie = gone;
      for (const d of cookieDomains(location.hostname)) document.cookie = `${gone}; domain=.${d}`;
    }
  } catch { /* cookies blocked: nothing was kept there */ }
}

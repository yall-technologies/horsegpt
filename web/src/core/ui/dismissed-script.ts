// The strips a person can close, and where this browser remembers it. globals.css hides what the script lists.
export const DISMISS_KEYS = { "phone-banner": "hg-phone-banner-off", "cookie-notice": "hg-cookie-notice-ok" } as const;
export type Dismissable = keyof typeof DISMISS_KEYS;

/** Runs before the first paint, from the page head. */
export const DISMISSED_SCRIPT = `try{var k=${JSON.stringify(DISMISS_KEYS)};document.documentElement.dataset.off=Object.keys(k).filter(function(n){return localStorage.getItem(k[n])!==null}).join(" ")}catch(e){}`;

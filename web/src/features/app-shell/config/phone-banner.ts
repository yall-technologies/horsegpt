/** Set to "1" in this browser once the member taps "Not now" on the "Add your cell number" strip. */
export const PHONE_BANNER_KEY = "hg-phone-banner-off";
/** Runs before the first paint: the server can't see that tap, so this hides the strip it sent before anyone sees it. */
export const PHONE_BANNER_SCRIPT = `try{if(localStorage.getItem("${PHONE_BANNER_KEY}")==="1")document.documentElement.dataset.phoneBanner="off"}catch(e){}`;

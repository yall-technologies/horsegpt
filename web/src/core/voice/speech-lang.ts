// Listen in the language the app is shown in.
export const speechLang = () => (document.documentElement.lang === "es" ? "es-US" : navigator.language || "en-US");

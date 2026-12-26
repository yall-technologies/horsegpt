const VOICE = "en-US";

/** Speaks a line aloud, where the phone can. */
export function say(words: string) {
  try {
    const u = new SpeechSynthesisUtterance(words);
    u.lang = VOICE;
    speechSynthesis.speak(u);
  } catch { /* no voice on this phone: the words are on the screen too */ }
}

const WORDS: Readonly<Record<string, string>> = {
  camera: "Your camera, when you take a picture or a video",
  photos: "Pictures you pick",
  files: "Files you pick",
  microphone: "Your microphone, when you talk to it",
  location: "Where you are, when you say yes",
  notifications: "Sending you alerts, when you turn them on",
  contacts: "Contacts you pick to invite",
};

export const permissionWords = (names: readonly string[]): string[] => names.map((n) => WORDS[n] ?? n);

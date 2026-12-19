// Format limits that match the database's own checks (member_notes.body, contact_notes.body).
export const NOTE_MAX = 60;
export const CONTACT_NOTE_MAX = 500;

// "12-day streak" for the inbox and the chat.
export const streakLabel = (days: number) => `${days}-day streak`;

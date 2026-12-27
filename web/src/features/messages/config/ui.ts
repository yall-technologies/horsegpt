// Sizes and small waits of the Messages screens. Limits a member could notice are Admin settings, not here.
export const ICON = { small: 16, normal: 18, big: 22 } as const;
export const AVATAR = { row: 48, head: 40, small: 32 } as const;
export const PHOTO = { tray: 72, small: 320, large: 1200 } as const;
export const BADGE_MAX = 99;
export const SEARCH_WAIT_MS = 300;
export const SEARCH_MIN = 2;
export const QUERY_MAX = 80;
export const TYPING_TELL_MS = 3000;
export const NEAR_BOTTOM_PX = 160;
export const LONG_PRESS_MS = 450;
export const LINK_MINUTES = 120;
export const SECONDS_A_MINUTE = 60;
export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
export const MB = 1_048_576;
export const PEOPLE_IN_NEW_GROUP = 50;
export const NOTE_SPEEDS = [1, 2] as const;
export const MUTE_CHOICES = [
  { value: "8", label: "Mute for 8 hours" },
  { value: "168", label: "Mute for a week" },
  { value: "forever", label: "Mute until I turn it back on" },
] as const;

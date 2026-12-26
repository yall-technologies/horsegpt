// Line icons from the Quiet Barn design (24px grid, 1.8 stroke). Decorative: always pair with a text label
// or an aria-label on the button around them.
import type { SVGProps } from "react";

const DEFAULT_ICON_SIZE = 20;
const DEFAULT_STROKE_WIDTH = 1.8;

const PATHS = {
  chat: <path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4 3.5v-3.5h0.5a2 2 0 0 1-2-2z" />,
  today: <><rect x="4" y="5" width="16" height="15.5" rx="2" /><path d="M4 9.5h16M8.5 3v4M15.5 3v4" /><path d="M8.5 14.5l2.3 2.3 4.7-4.6" /></>,
  horse: <><path d="M6.5 20.5C4.6 18.6 3.5 15.6 3.5 12.5c0-5 3.8-9 8.5-9s8.5 4 8.5 9c0 3.1-1.1 6.1-3 8" /><path d="M9.5 20.5c-1.3-1.6-2-3.8-2-6.5 0-3 2-5.5 4.5-5.5s4.5 2.5 4.5 5.5c0 2.7-.7 4.9-2 6.5" /><path d="M6.5 20.5h3M14.5 20.5h3" /><circle cx="6" cy="11" r=".5" fill="currentColor" /><circle cx="18" cy="11" r=".5" fill="currentColor" /><circle cx="12" cy="5.6" r=".5" fill="currentColor" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15.5" rx="2" /><path d="M4 9.5h16M8.5 3v4M15.5 3v4M8 13h2M14 13h2M8 16.5h2M14 16.5h2" /></>,
  areas: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>,
  appsGrid: <><rect x="3.5" y="3.5" width="4.5" height="4.5" rx="1.1" /><rect x="9.75" y="3.5" width="4.5" height="4.5" rx="1.1" /><rect x="16" y="3.5" width="4.5" height="4.5" rx="1.1" /><rect x="3.5" y="9.75" width="4.5" height="4.5" rx="1.1" /><rect x="9.75" y="9.75" width="4.5" height="4.5" rx="1.1" /><rect x="16" y="9.75" width="4.5" height="4.5" rx="1.1" /><rect x="3.5" y="16" width="4.5" height="4.5" rx="1.1" /><rect x="9.75" y="16" width="4.5" height="4.5" rx="1.1" /><rect x="16" y="16" width="4.5" height="4.5" rx="1.1" /></>,
  wallet: <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="M3.5 9.5h17" /><path d="M14.5 13.5h3.5" /><circle cx="15" cy="13.5" r=".75" fill="currentColor" /></>,
  sparkles: <><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M18.5 3.5l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6z" /></>,
  star: <path d="M12 3.8l2.5 5.1 5.6.8-4.1 4 1 5.6-5-2.6-5 2.6 1-5.6-4.1-4 5.6-.8z" />,
  farm: <><path d="M3.5 10L12 4l8.5 6v10h-17z" /><path d="M9 20v-6h6v6M9 14l6 6M15 14l-6 6" /></>,
  profiles: <><circle cx="9" cy="8.5" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-6 6.5-6s5.9 2.4 6.5 6" /><path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M17.5 14.4c2.1.8 3.6 2.9 4 5.6" /></>,
  invite: <><circle cx="10" cy="8" r="3.8" /><path d="M3 20c.7-3.8 3.6-6.3 7-6.3 1.4 0 2.6.4 3.7 1" /><path d="M18 14v6M15 17h6" /></>,
  newChat: <><path d="M12 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6" /><path d="M8 9h8M8 13h4" /><path d="M18 15v6M15 18h6" /></>,
  sidebar: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.5 4.5v15" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  more: <><circle cx="5.5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18.5" cy="12" r="1.3" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2" /><circle cx="12" cy="12" r="7" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.5 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.5-3.6-8.5s1.1-5.9 3.6-8.5z" /></>,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  paperclip: <path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.4 3.4 0 0 1 4.8 4.8l-8.1 8.1a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  thumbUp: <><path d="M7.5 11v9H4.5a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z" /><path d="M7.5 11l4-7.5a2.2 2.2 0 0 1 2.2 2.6L13 9.5h5a2 2 0 0 1 2 2.4l-1.3 6.4a2.2 2.2 0 0 1-2.2 1.7h-9" /></>,
  thumbDown: <><path d="M16.5 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1z" /><path d="M16.5 13l-4 7.5a2.2 2.2 0 0 1-2.2-2.6l.7-3.4H6a2 2 0 0 1-2-2.4l1.3-6.4A2.2 2.2 0 0 1 7.5 4h9" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" /></>,
  send: <path d="M12 19V5M6 11l6-6 6 6" />,
  stop: <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  share: <><path d="M12 15V3.5M7.5 8L12 3.5 16.5 8" /><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" /></>,
  retry: <><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v5h-5" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  pencil: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  trash: <><path d="M4.5 7h15M10 11v6M14 11v6" /><path d="M6.5 7l1 12a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-12" /><path d="M9.5 7V4.5h5V7" /></>,
  signOut: <><path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" /><path d="M10 16l-4-4 4-4M6 12h10" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.2-2.4 3.7" /><circle cx="12" cy="17.2" r=".6" fill="currentColor" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  user: <><circle cx="12" cy="8.5" r="4" /><path d="M4.5 20.5c.8-4 3.8-6.5 7.5-6.5s6.7 2.5 7.5 6.5" /></>,
  shield: <path d="M12 3.5l7 3v5.5c0 4.2-3 7.6-7 8.5-4-.9-7-4.3-7-8.5V6.5z" />,
  alert: <><path d="M12 4l9 15.5H3z" /><path d="M12 10v4.5" /><circle cx="12" cy="17" r=".6" fill="currentColor" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  filter: <path d="M4 5h16l-6.2 7.6V19l-3.6-1.8v-4.6z" />,
  file: <><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></>,
  chevronLeft: <path d="M15 6l-6 6 6 6" />,
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  image: <><rect x="4" y="5" width="16" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M20 15.5l-4.5-4.5L6 19" /></>,
  pin: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M4 4l16 16" /><path d="M10.6 6.1c.5-.1.9-.1 1.4-.1 6 0 9.5 6 9.5 6a17 17 0 0 1-2.6 3.3M6.6 7.6A16 16 0 0 0 2.5 12s3.5 6 9.5 6c1.6 0 3-.4 4.3-1" /><path d="M9.9 10a3 3 0 0 0 4.1 4.1" /></>,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  ribbon: <><circle cx="12" cy="9" r="5" /><path d="M9 13.2L7.5 21l4.5-2.5 4.5 2.5-1.5-7.8" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.5 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />,
  qr: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2" /></>,
  doc: <><path d="M6.5 3.5h7l4 4v12a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" /></>,
  database: <><ellipse cx="12" cy="6" rx="7" ry="2.5" /><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" /></>,
  photo: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8.5 8" /></>,
  camera: <><path d="M4 8.5a1.5 1.5 0 0 1 1.5-1.5h2.2L9.2 5h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" /><circle cx="12" cy="12.8" r="3.3" /></>,
  video: <><rect x="3.5" y="6" width="12" height="12" rx="2" /><path d="M15.5 10.5l5-3v9l-5-3" /></>,
  trophy: <><path d="M8 4.5h8v5a4 4 0 0 1-8 0z" /><path d="M8 6.5H5a2.5 2.5 0 0 0 3 3.5M16 6.5h3a2.5 2.5 0 0 1-3 3.5M12 13.5v3.5M8.5 20.5h7M9.5 17h5v3.5h-5z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" /></>,
  ruler: <><rect x="3" y="7.5" width="18" height="9" rx="1.5" /><path d="M7 7.5v3M11 7.5v4.5M15 7.5v3M19 7.5v4.5" /></>,
  dna: <><path d="M7 3.5c0 5.5 10 5.5 10 8.5s-10 3-10 8.5M17 3.5c0 5.5-10 5.5-10 8.5s10 3 10 8.5" /><path d="M8.5 6.5h7M8.5 17.5h7" /></>,
  gauge: <><path d="M4 17a8 8 0 1 1 16 0" /><path d="M12 17l4-5.5" /><circle cx="12" cy="17" r="1.2" fill="currentColor" /></>,
  flag: <><path d="M5.5 21V4" /><path d="M5.5 4.5h11l-2 4 2 4h-11" /></>,
  envelope: <><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="M4 7l8 6 8-6" /></>,
  newsfeed: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 8.5h8M8 12h8M8 15.5h5" /></>,
  book: <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" /><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  speaker: <><path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  bookmark: <path d="M7 4h10v16.5l-5-3.5-5 3.5z" />,
  gavel: <><path d="M13.5 4.5l6 6M10.5 7.5l6 6M12 6l-4.5 4.5 6 6L18 12" /><path d="M10 13l-6.5 6.5" /><path d="M3.5 21h9" /></>,
  ticket: <><path d="M3.5 8a1.5 1.5 0 0 1 1.5-1.5h14A1.5 1.5 0 0 1 20.5 8v2a2 2 0 0 0 0 4v2a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16v-2a2 2 0 0 0 0-4z" /><path d="M14 6.5v11" strokeDasharray="2 2" /></>,
  map: <><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" /><path d="M9 4.5v13M15 6.5v13" /></>,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = DEFAULT_ICON_SIZE, className, ...rest }: { name: IconName; size?: number } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={DEFAULT_STROKE_WIDTH}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"
      className={`shrink-0 ${className ?? ""}`} {...rest}>
      {PATHS[name]}
    </svg>
  );
}

// App Shell: server-only door. The shell has no server-only code today (its pieces render on server and phone
// alike and are exported from ./index); this door exists so every app has both doors, and is where any future
// server-only shell code (cookie or session reads) goes.
import "server-only";

export {};

// Wave 5 sample data handlers (social, groups, learn, content). Each owns its own file.
import { route as social } from "./social.mjs";
import { route as groups } from "./groups.mjs";
import { route as learn } from "./learn.mjs";
import { route as content } from "./content.mjs";
export function w5Route(req, res, url, body, send) {
  for (const r of [social, groups, learn, content]) if (r(req, res, url, body, send)) return true;
  return false;
}

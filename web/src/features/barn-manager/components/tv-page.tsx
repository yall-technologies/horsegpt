import { barnNumbers } from "../data/barn-live";
import { barnOn } from "../data/barn-on";
import { TvScreen } from "./tv-screen";

export async function TvPage() {
  if (!(await barnOn())) return <TvScreen every={45} />;
  const { barn_screen_refresh_seconds } = await barnNumbers(["barn_screen_refresh_seconds"]);
  return <TvScreen every={barn_screen_refresh_seconds} />;
}

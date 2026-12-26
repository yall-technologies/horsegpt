import { liveNumbers } from "@core/policy/live";
import { TvScreen } from "./tv-screen";

export async function TvPage() {
  const { barn_screen_refresh_seconds } = await liveNumbers(["barn_screen_refresh_seconds"]);
  return <TvScreen every={barn_screen_refresh_seconds} />;
}

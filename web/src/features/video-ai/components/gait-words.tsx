import "server-only";
import { liveText } from "@core/policy/live";

/** The words staff wrote for every gait look, from Admin. */
export async function GaitWords() {
  const words = await liveText("video_gait_words");
  return words ? <p>{words}</p> : null;
}

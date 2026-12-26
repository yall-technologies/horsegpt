import "server-only";
import { VIDEO } from "../config/limits";
import { appSettings } from "./app-settings";

/** How many of a horse's videos Admin shows at first. */
export const videoRules = async (): Promise<number> => (await appSettings()).number("horse_videos_first", VIDEO.first);

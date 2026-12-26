import { stripLocation } from "../../../core/photos/strip-location.ts";

/** The app's one location remover, kept under the name PaperTrail and uploads already use. */
export const stripExifGps = stripLocation;

export function webpThumbPath(sourcePath: string): string {
  return sourcePath.replace(/\.[^.]+$/, "") + ".thumb.webp";
}

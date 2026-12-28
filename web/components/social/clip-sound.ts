// Sound a poster put on a video plays from its own player and follows the picture. Every place that plays a post's video uses these.
const APART = 0.3;

/** The picture started, stopped or jumped: the sound put on it does the same. */
export function followPicture(video: HTMLVideoElement | null, voice: HTMLAudioElement | null, start: number, play: boolean) {
  if (!video || !voice) return;
  voice.currentTime = Math.max(0, video.currentTime - start);
  if (play) void voice.play().catch(() => undefined); else voice.pause();
}

/** Brings the sound back beside the picture when the two drifted apart. */
export function keepInStep(video: HTMLVideoElement, voice: HTMLAudioElement | null, start: number) {
  if (voice && !voice.paused && Math.abs(voice.currentTime - (video.currentTime - start)) > APART) voice.currentTime = Math.max(0, video.currentTime - start);
}

/** A video whose poster turned its own sound off stays quiet, also when somebody taps the player's sound button. */
export function stayQuiet(video: HTMLVideoElement, quiet: boolean | undefined) {
  if (quiet && !video.muted) video.muted = true;
}

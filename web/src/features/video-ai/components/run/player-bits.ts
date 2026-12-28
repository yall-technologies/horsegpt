/** The paths of the voice notes on a video, to be signed so they can play. */
export const voicePaths = (comments: { voicePath?: string | null }[]) => comments.flatMap((c) => (c.voicePath ? [c.voicePath] : []));

// The hidden players and sound wiring used to record a clip. Made inside the tap that asks for the clip,
// because phones only let sound start from a tap.
export type Rig = {
  videos: HTMLVideoElement[]; song: HTMLAudioElement | null; sound: MediaStreamAudioDestinationNode | null; close: () => void;
};

function unlock(el: HTMLMediaElement) {
  el.play().catch(() => {}); // stopped at once; this only tells the phone the tap asked for it
  el.pause();
}

export function makeRig(urls: string[], soundOn: boolean, songUrl: string | null): Rig {
  const audio = soundOn || songUrl ? new AudioContext() : null;
  const sound = audio ? audio.createMediaStreamDestination() : null;
  void audio?.resume();
  const wire = (el: HTMLMediaElement) => { if (audio && sound) audio.createMediaElementSource(el).connect(sound); };

  const videos = urls.map((url) => {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.playsInline = true;
    v.preload = "auto";
    v.muted = !soundOn;
    v.src = url;
    v.setAttribute("aria-hidden", "true");
    v.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
    document.body.appendChild(v);
    if (soundOn) wire(v);
    unlock(v);
    return v;
  });
  let song: HTMLAudioElement | null = null;
  if (songUrl) {
    song = new Audio();
    song.crossOrigin = "anonymous";
    song.loop = true;
    song.src = songUrl;
    wire(song);
    unlock(song);
  }

  const close = () => {
    for (const el of [...videos, ...(song ? [song] : [])]) {
      el.pause();
      el.removeAttribute("src");
      el.load();
      el.remove();
    }
    sound?.stream.getTracks().forEach((t) => t.stop());
    void audio?.close();
  };
  return { videos, song, sound, close };
}

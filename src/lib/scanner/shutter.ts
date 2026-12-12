// Local sound, independent of the microphone and the captured document.
let context: AudioContext | undefined;
let player: HTMLAudioElement | undefined;

// Use the same trimmed recording for native playback and Web Audio.
const soundUrl = "/shutter.wav";
let decoded: AudioBuffer | undefined;

export function prepareShutter() {
  if (player) return player;
  player = new Audio(soundUrl);
  player.preload = "auto";
  player.load();
  return player;
}

function playMedia() {
  const audio = prepareShutter();
  if (audio.currentTime > 0) audio.currentTime = 0;
  return new Promise<void>((resolve, reject) => {
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      audio.removeEventListener("ended", end);
      audio.removeEventListener("error", error);
      if (ok) resolve();
      else {
        audio.pause();
        reject(Error("音声を再生できません"));
      }
    };
    const end = () => finish(true),
      error = () => finish(false);
    const timer = setTimeout(error, 2200);
    audio.addEventListener("ended", end);
    audio.addEventListener("error", error);
    audio.play().catch(error);
  });
}

async function playWeb() {
  // Start the context on the click stack, before awaiting image encoding.
  if (!context || context.state === "closed")
    context = new AudioContext({ latencyHint: "interactive" });
  const ctx = context;
  const resume = ctx.resume();
  const node = ctx.createBufferSource();

  node.connect(ctx.destination);
  return new Promise<void>((resolve, reject) => {
    let stopped = false;
    const fail = () => {
      stopped = true;
      clearTimeout(timer);
      node.disconnect();
      reject(Error("音声を開始できません"));
    };
    const timer = setTimeout(fail, 1800);
    node.onended = () => {
      clearTimeout(timer);
      node.disconnect();
      resolve();
    };
    async function start() {
      if (!decoded) {
        const response = await fetch(soundUrl);
        if (!response.ok) throw Error("撮影音を読み込めません");
        decoded = await ctx.decodeAudioData(await response.arrayBuffer());
      }
      if (stopped) return;
      node.buffer = decoded;
      node.start();
    }
    resume.then(start).catch(fail);
  });
}
let playing: Promise<void> | null = null;
export function shutter() {
  if (playing) return playing;
  const session = (navigator as Navigator & { audioSession?: { type: string } })
    .audioSession;
  const previous = session?.type;
  if (session)
    try {
      session.type = "playback";
    } catch {
      /* Optional platform feature. */
    }
  // Web Audio may finish silently on iOS. Start the preloaded WAV directly
  // in the tap handler, before the camera starts encoding the captured frame.
  const mobileApple =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const play = async () => {
    try {
      await (mobileApple ? playMedia() : playWeb());
    } catch {
      await (mobileApple ? playWeb() : playMedia());
    }
  };
  playing = play().finally(() => {
    playing = null;
    if (session && previous && session.type === "playback")
      try {
        session.type = previous;
      } catch {
        /* Not writable on every device. */
      }
  });
  return playing;
}
export async function releaseShutter() {
  await playing?.catch(() => {});
  if (playing) return;
  const ctx = context;
  context = undefined;
  if (ctx && ctx.state !== "closed") await ctx.close();
}

// Local sound, independent of the microphone and the captured document.
export type SoundMode = "web" | "media";
let context: AudioContext | undefined;
let player: HTMLAudioElement | undefined;

function samples(rate: number) {
  const data = new Float32Array(Math.round(rate * 0.55));
  let seed = 7;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate - 0.06;
    if (t < 0) continue;
    seed = (seed * 16807) % 2147483647;
    const noise = seed / 1073741824 - 1;
    const elapsed = t > 0.14 ? t - 0.14 : t;
    const click =
      (noise * 0.44 + Math.sin(elapsed * (t > 0.14 ? 4900 : 7800)) * 0.4) *
      Math.exp(-elapsed * 27);
    const chime = Math.sin(2 * Math.PI * 1050 * t) * 0.31 * Math.exp(-t * 8);
    data[i] = Math.tanh((click + chime) * 1.9);
  }
  return data;
}
export function prepareShutter() {
  if (player) return player;
  const rate = 44100,
    pcm = samples(rate);
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(bytes.buffer);
  const write = (pos: number, text: string) =>
    bytes.set(new TextEncoder().encode(text), pos);
  write(0, "RIFF");
  v.setUint32(4, bytes.length - 8, true);
  write(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  write(36, "data");
  v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((n, i) => v.setInt16(44 + 2 * i, n * 32000, true));
  player = new Audio(
    URL.createObjectURL(new Blob([bytes], { type: "audio/wav" })),
  );
  player.preload = "auto";
  player.load();
  return player;
}

function playMedia() {
  const audio = prepareShutter();
  audio.currentTime = 0;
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

function playWeb() {
  // Start the context on the click stack, before awaiting image encoding.
  if (!context || context.state === "closed")
    context = new AudioContext({ latencyHint: "interactive" });
  const ctx = context;
  const resume = ctx.resume();
  const pcm = samples(ctx.sampleRate);
  const buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
  buffer.copyToChannel(pcm, 0);
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(ctx.destination);
  return new Promise<void>((resolve, reject) => {
    const fail = () => {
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
    node.start();
    resume.catch(fail);
  });
}
let playing: Promise<void> | null = null;
export function shutter(mode?: SoundMode) {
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
  const play = async () => {
    if (mode === "media") return playMedia();
    try {
      await playWeb();
    } catch (err) {
      if (mode === "web") throw err;
      await playMedia();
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

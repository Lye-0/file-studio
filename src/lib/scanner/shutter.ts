// Local sound, independent of the microphone and the captured document.
let context: AudioContext | undefined;
let player: HTMLAudioElement | undefined;

// Both playback paths use the same short, locally synthesized shutter.
const waveRate = 44100;
const cache = new Map<number, Float32Array<ArrayBuffer>>();
function samples(rate: number) {
  const cached = cache.get(rate);
  if (cached) return cached;
  const data = new Float32Array(Math.round(rate * 0.32));
  let seed = 7;
  // Band-limited friction from the travelling curtain and the latch.
  function burst(
    start: number,
    attack: number,
    decay: number,
    low: number,
    high: number,
    gain: number,
  ) {
    const a = 1 - Math.exp((-2 * Math.PI * low) / rate);
    const b = 1 - Math.exp((-2 * Math.PI * high) / rate);
    let slow = 0,
      fast = 0;
    const offset = Math.round(start * rate);
    for (
      let i = offset;
      i < Math.min(data.length, offset + decay * rate * 7);
      i++
    ) {
      const t = (i - offset) / rate;
      seed = (seed * 16807) % 2147483647;
      const noise = seed / 1073741824 - 1;
      slow += a * (noise - slow);
      fast += b * (noise - fast);
      data[i] +=
        (fast - slow) *
        gain *
        (1 - Math.exp(-t / attack)) *
        Math.exp(-t / decay);
    }
  }
  // Two mechanical impacts with brief, inharmonic body resonances.
  function impact(start: number, pitch: number, gain: number) {
    burst(start, 0.00025, 0.007, 750, 8300, 1.12 * gain);
    burst(start + 0.002, 0.001, 0.017, 180, 1700, 1.6 * gain);
    const offset = Math.round(start * rate);
    for (let i = offset; i < offset + rate * 0.09; i++) {
      const t = (i - offset) / rate;
      const phase =
        2 * Math.PI * pitch * (t + 0.0018 * (1 - Math.exp(-t * 170)));
      data[i] +=
        gain *
        (0.44 * Math.sin(phase) +
          0.26 * Math.sin(phase * 2.37) +
          0.16 * Math.sin(phase * 4.73)) *
        Math.exp(-t * 105);
    }
  }
  impact(0.012, 430, 0.83);
  burst(0.026, 0.003, 0.02, 1700, 6500, 0.58);
  burst(0.048, 0.018, 0.045, 2100, 8800, 0.66);
  impact(0.113, 305, 1);
  impact(0.128, 545, 0.35);
  burst(0.146, 0.002, 0.022, 460, 3900, 0.5);
  const early = Math.round((rate * 389) / waveRate),
    late = Math.round((rate * 751) / waveRate);
  for (let i = 0; i < data.length; i++) {
    const reflection =
      (data[i - early] || 0) * 0.16 + (data[i - late] || 0) * 0.09;
    data[i] = 0.93 * Math.tanh(1.45 * (data[i] + reflection));
  }
  cache.set(rate, data);
  return data;
}
export function prepareShutter() {
  if (player) return player;
  const rate = waveRate;
  // Allow the mobile audio route to open before the first transient.
  const pcm = new Float32Array(Math.round(rate * 0.5));
  pcm.set(samples(rate), Math.round(rate * 0.065));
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

function playWeb() {
  // Start the context on the click stack, before awaiting image encoding.
  if (!context || context.state === "closed")
    context = new AudioContext({ latencyHint: "interactive" });
  const ctx = context;
  const resume = ctx.resume();
  const rate = ctx.sampleRate;
  const pcm = samples(rate);
  const buffer = ctx.createBuffer(1, pcm.length, rate);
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
    node.start(ctx.currentTime + 0.05);
    resume.catch(fail);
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

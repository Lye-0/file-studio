// Two damped transients, encoded as mono PCM. Play as media so the click
// can complete even when the camera dialog closes during image encoding.
let player: HTMLAudioElement | undefined;
function createPlayer() {
  const rate = 44100,
    count = Math.round(rate * 0.46);
  const bytes = new Uint8Array(44 + count * 2);
  const view = new DataView(bytes.buffer);
  const label = (offset: number, s: string) =>
    bytes.set(new TextEncoder().encode(s), offset);
  label(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    const seconds = i / rate - 0.055;
    if (seconds < 0) continue;
    const second = seconds > 0.137,
      t = second ? seconds - 0.137 : seconds;
    const noise = Math.random() * 2 - 1;
    const click =
      (0.58 * noise +
        0.26 * Math.sin(t * (second ? 5200 : 8700)) +
        0.16 * Math.sin(t * 13400)) *
      Math.exp(-t * (second ? 23 : 30));
    view.setInt16(44 + i * 2, Math.tanh(click * 2.6) * 31000, true);
  }
  const audio = new Audio(
    URL.createObjectURL(new Blob([bytes], { type: "audio/wav" })),
  );
  audio.preload = "auto";
  audio.load();
  return audio;
}
export function prepareShutter() {
  return (player ??= createPlayer());
}
export async function shutter() {
  const audio = prepareShutter();
  const session = (navigator as Navigator & { audioSession?: { type: string } })
    .audioSession;
  const previous = session?.type;
  try {
    if (session)
      try {
        session.type = "playback";
      } catch {
        /* Experimental API. */
      }
    audio.currentTime = 0;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => done(false), 1700);
      const done = (ok: boolean) => {
        clearTimeout(timer);
        audio.removeEventListener("ended", end);
        audio.removeEventListener("error", error);
        if (ok) resolve();
        else reject(Error("撮影音を再生できませんでした"));
      };
      const end = () => done(true),
        error = () => done(false);
      audio.addEventListener("ended", end);
      audio.addEventListener("error", error);
      audio.play().catch(error);
    });
  } finally {
    if (session && previous && session.type === "playback")
      try {
        session.type = previous;
      } catch {
        /* Restore where supported. */
      }
  }
}

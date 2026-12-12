// Two damped transients, encoded as mono PCM. Play as media so the click
// can complete even when the camera dialog closes during image encoding.
let player: HTMLAudioElement | undefined;
function createPlayer() {
  const rate = 24000,
    count = rate * 0.27;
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
    const seconds = i / rate,
      second = seconds > 0.102,
      t = second ? seconds - 0.102 : seconds;
    const noise = Math.random() * 2 - 1;
    const click =
      (0.58 * noise +
        0.26 * Math.sin(t * (second ? 5200 : 8700)) +
        0.16 * Math.sin(t * 13400)) *
      Math.exp(-t * (second ? 36 : 49));
    view.setInt16(44 + i * 2, click * 32000, true);
  }
  return new Audio(
    "data:audio/wav;base64," + btoa(String.fromCharCode(...bytes)),
  );
}
export async function shutter() {
  const audio = (player ??= createPlayer());
  audio.currentTime = 0;
  await audio.play();
}

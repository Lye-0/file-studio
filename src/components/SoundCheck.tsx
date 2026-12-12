import { useState } from "react";
import { shutter, type SoundMode } from "@/lib/scanner/shutter";

export default function SoundCheck({
  choose,
}: {
  choose: (mode: SoundMode) => void;
}) {
  const [status, set] = useState("音が聞こえる方式を選んでください");
  async function test(mode: SoundMode) {
    const title = mode === "web" ? "Web Audio" : "WAV";
    set(title + " を試聴中…");
    try {
      await shutter(mode);
      choose(mode);
      set(title + " を選択しました（再生処理終了）");
    } catch {
      set(title + " の再生に失敗しました");
    }
  }
  return (
    <details className="sound-check">
      <summary>撮影音テスト</summary>
      <div>
        <button type="button" onClick={() => test("web")}>
          Web Audio
        </button>
        <button type="button" onClick={() => test("media")}>
          WAV
        </button>
      </div>
      <small role="status">{status}</small>
    </details>
  );
}

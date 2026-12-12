import { useEffect, useRef, useState } from "react";
import { Camera as Lens, SwitchCamera, X } from "lucide-react";
import { canvasBlob, asFile, message } from "@/lib/workspace";
import { frame, type Quad } from "@/lib/scanner/geometry";
import { Outline } from "./CornerEditor";

export function pixels(source: HTMLVideoElement | HTMLImageElement, max = 560) {
  const w =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source.naturalWidth;
  const h =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.naturalHeight;
  if (!w || !h) throw Error("画像の準備ができていません");
  const scale = Math.min(
    1,
    max / Math.max(w, h),
    Math.sqrt(12000000 / (w * h)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}
export function sample(src: HTMLImageElement | HTMLVideoElement) {
  const c = pixels(src);
  return c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
}
export default function Camera({
  close,
  capture,
  detect,
  sound,
  toggle,
}: {
  close: () => void;
  capture: (file: File, q: Quad) => void;
  detect: (data: ImageData) => Promise<Quad | null>;
  sound: boolean;
  toggle: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const video = useRef<HTMLVideoElement>(null);
  const [front, flip] = useState(false),
    [auto, autoSet] = useState(true);
  const [points, show] = useState<Quad | null>(null),
    [error, fail] = useState("");
  const [ready, setReady] = useState(false),
    [taking, take] = useState(false);
  const [torch, light] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false,
      stream: MediaStream | undefined;
    const el = video.current!;
    const hide = () => {
      if (document.hidden) close();
    };
    window.addEventListener("pagehide", close);
    document.addEventListener("visibilitychange", hide);
    async function connect() {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw Error(
            "カメラには信頼済みのHTTPS接続が必要です。写真からも追加できます。",
          );
        const next = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: front ? "user" : "environment" },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          },
          audio: false,
        });
        if (cancelled) {
          next.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = next;
        el.srcObject = stream;
        await el.play();
        if (cancelled) return;
        const caps = stream.getVideoTracks()[0].getCapabilities?.() as
          { torch?: boolean } | undefined;
        light(caps?.torch ? false : null);
        setReady(true);
      } catch (e) {
        if (!cancelled) fail(message(e) + " カメラの権限をご確認ください。");
      }
    }
    void connect();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [front, close]);
  useEffect(() => {
    if (!auto || !ready) return;
    let cancelled = false,
      pending = false,
      last: Quad | null = null;
    const timer = setInterval(async () => {
      if (pending || !video.current?.videoWidth) return;
      pending = true;
      try {
        const found = await detect(sample(video.current));
        if (cancelled) return;
        const prev = last;
        last =
          found && prev
            ? found.map((p, i) => ({
                x: p.x * 0.65 + prev[i].x * 0.35,
                y: p.y * 0.65 + prev[i].y * 0.35,
              }))
            : found;
        show(last);
      } catch {
        if (!cancelled) {
          autoSet(false);
          show(null);
        }
      } finally {
        pending = false;
      }
    }, 140);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [ready, auto, detect]);
  async function shoot() {
    take(true);
    try {
      const canvas = pixels(video.current!, 4096);
      if (sound) {
        try {
          const audio = new AudioContext(),
            osc = audio.createOscillator(),
            gain = audio.createGain();
          gain.gain.value = 0.08;
          osc.connect(gain).connect(audio.destination);
          osc.start();
          osc.stop(audio.currentTime + 0.075);
          osc.onended = () => void audio.close();
        } catch {
          /* Sound is optional. */
        }
      }
      const file = asFile(
        await canvasBlob(canvas, "image/jpeg", 0.97),
        "scan-" + Date.now() + ".jpg",
      );
      capture(file, points ?? frame());
    } catch (e) {
      fail(message(e));
      take(false);
    }
  }
  return (
    <dialog
      ref={modal}
      className="camera"
      onCancel={close}
      aria-label="撮影"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className="line">
        <button autoFocus aria-label="閉じる" onClick={close}>
          <X />
        </button>
        <b>書類スキャン</b>
        <button
          aria-label="カメラ切替"
          onClick={() => {
            setReady(false);
            show(null);
            fail("");
            flip(!front);
          }}
        >
          <SwitchCamera />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="viewfinder">
        <video ref={video} muted playsInline autoPlay />
        {points && (
          <>
            <Outline points={points} />
            {points.map((p, i) => (
              <i
                key={i}
                style={{ left: p.x * 100 + "%", top: p.y * 100 + "%" }}
              />
            ))}
          </>
        )}
      </div>
      <small>
        {points ? "書類を検出しました" : "撮影後に四隅を調整できます"}
      </small>
      <div className="inline-tools">
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={() => {
              show(null);
              autoSet(!auto);
            }}
          />{" "}
          自動検知
        </label>
        <label>
          <input type="checkbox" checked={sound} onChange={toggle} />{" "}
          アプリの撮影音
        </label>
        {torch !== null && (
          <button
            onClick={async () => {
              try {
                await (video.current!.srcObject as MediaStream)
                  .getVideoTracks()[0]
                  .applyConstraints({
                    advanced: [{ torch: !torch } as MediaTrackConstraintSet],
                  });
                light(!torch);
              } catch {
                light(null);
              }
            }}
          >
            ライト {torch ? "ON" : "OFF"}
          </button>
        )}
      </div>
      <button
        aria-label="撮影"
        className="shutter"
        disabled={!ready || taking}
        onClick={shoot}
      >
        <Lens />
      </button>
    </dialog>
  );
}

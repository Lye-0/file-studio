import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, SwitchCamera, X } from "lucide-react";
import { canvasBlob, asFile, message } from "@/lib/workspace";
import { frame, type Quad } from "@/lib/scanner/geometry";
import { shutter } from "@/lib/scanner/shutter";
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
  // Mirror object-fit: cover exactly for detection and the saved frame.
  const aspect =
    source instanceof HTMLVideoElement && source.clientHeight
      ? source.clientWidth / source.clientHeight
      : w / h;
  const sw = Math.min(w, h * aspect),
    sh = Math.min(h, w / aspect);
  const scale = Math.min(
    1,
    max / Math.max(sw, sh),
    Math.sqrt(12000000 / (sw * sh)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(
    source,
    (w - sw) / 2,
    (h - sh) / 2,
    sw,
    sh,
    0,
    0,
    canvas.width,
    canvas.height,
  );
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
  auto,
  setAuto,
  fit,
  setFit,
  front,
  setFront,
  sound,
  toggle,
}: {
  close: () => void;
  capture: (file: File, q: Quad) => void;
  detect: (data: ImageData) => Promise<Quad | null>;
  auto: boolean;
  setAuto: (v: boolean) => void;
  fit: boolean;
  setFit: (v: boolean) => void;
  front: boolean;
  setFront: (v: boolean) => void;
  sound: boolean;
  toggle: () => void;
}) {
  const [settings, options] = useState(false);

  const [audioError, setAudioError] = useState("");
  function playSound() {
    setAudioError("");
    void shutter().catch(() =>
      setAudioError(
        "撮影音を再生できません。ブラウザの音声設定をご確認ください。",
      ),
    );
  }
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const [ratio, setRatio] = useState(0);
  const video = useRef<HTMLVideoElement>(null);

  const [points, show] = useState<Quad | null>(null),
    [error, fail] = useState("");
  const [ready, setReady] = useState(false),
    [taking, take] = useState(false);
  const [torch, light] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false,
      stream: MediaStream | undefined;
    const el = video.current!;
    const resize = () => show(null);
    window.addEventListener("resize", resize);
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
      window.removeEventListener("resize", resize);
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
          setAuto(false);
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
  }, [ready, auto, detect, fit, ratio, setAuto]);
  async function shoot() {
    take(true);
    try {
      if (sound) playSound();
      const canvas = pixels(video.current!, 4096);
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
      onCancel={(e) => {
        if (settings) {
          e.preventDefault();
          options(false);
        } else close();
      }}
      aria-label="撮影"
    >
      <div
        className="viewfinder"
        style={
          fit && ratio
            ? {
                width: "min(100vw, " + ratio * 100 + "dvh)",
                aspectRatio: ratio,
              }
            : { width: "100%", height: "100%" }
        }
        onClick={() => options(false)}
      >
        <video
          onResize={(e) => {
            const v = e.currentTarget;
            if (v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
          }}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
          }}
          ref={video}
          muted
          playsInline
          autoPlay
        />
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
      <div className="cam-bar">
        <button autoFocus aria-label="閉じる" onClick={close}>
          <X size={20} />
        </button>
        <button
          aria-label="カメラ設定"
          aria-expanded={settings}
          onClick={() => options(!settings)}
        >
          <SlidersHorizontal size={19} />
        </button>
      </div>
      {settings && (
        <div className="cam-options">
          <label>
            書類の自動検知
            <input
              type="checkbox"
              role="switch"
              checked={auto}
              onChange={() => {
                show(null);
                setAuto(!auto);
              }}
            />
          </label>
          <label>
            撮影音
            <input
              type="checkbox"
              role="switch"
              checked={sound}
              onChange={() => {
                if (!sound) playSound();
                toggle();
              }}
            />
          </label>
          <label>
            ライト
            <input
              type="checkbox"
              role="switch"
              checked={!!torch}
              disabled={torch === null || !ready}
              onChange={async () => {
                const track = (
                  video.current!.srcObject as MediaStream
                ).getVideoTracks()[0];
                try {
                  await track.applyConstraints({
                    advanced: [{ torch: !torch } as MediaTrackConstraintSet],
                  });
                  light(!torch);
                } catch {
                  fail("ライトを切り替えられませんでした");
                }
              }}
            />
          </label>
          <label>
            画角全体を表示
            <input
              type="checkbox"
              role="switch"
              checked={fit}
              onChange={() => {
                show(null);
                setFit(!fit);
              }}
            />
          </label>
          <button
            onClick={() => {
              options(false);
              setReady(false);
              show(null);
              fail("");
              setFront(!front);
            }}
          >
            <SwitchCamera size={18} />
            カメラ切替
          </button>
        </div>
      )}
      {(error || audioError) && <p role="alert">{error || audioError}</p>}
      <button
        aria-label="撮影"
        className="shutter"
        disabled={!ready || taking}
        onClick={shoot}
      />
    </dialog>
  );
}

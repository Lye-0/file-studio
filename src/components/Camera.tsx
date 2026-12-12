import MorphX from "./MorphX";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal, SwitchCamera } from "lucide-react";
import { canvasBlob, asFile, message } from "@/lib/workspace";
import { frame, type Quad } from "@/lib/scanner/geometry";
import { useFeedback } from "./Feedback";
import SoundCheck from "./SoundCheck";
import {
  prepareShutter,
  shutter,
  releaseShutter,
  type SoundMode,
} from "@/lib/scanner/shutter";
import { Outline } from "./CornerEditor";

export function pixels(
  source: HTMLVideoElement | HTMLImageElement,
  max = 560,
  canvas = document.createElement("canvas"),
) {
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
  const width = Math.max(1, Math.round(sw * scale)),
    height = Math.max(1, Math.round(sh * scale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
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

  front,
  setFront,
  mode,
  choose,
  sound,
  toggle,
}: {
  close: () => void;
  capture: (file: File, q: Quad) => void;
  detect: (data: ImageData) => Promise<Quad | null>;
  auto: boolean;
  setAuto: (v: boolean) => void;

  front: boolean;
  setFront: (v: boolean) => void;
  mode?: SoundMode;
  choose: (mode: SoundMode) => void;
  sound: boolean;
  toggle: () => void;
}) {
  const { notify } = useFeedback();
  const [settings, options] = useState(false);

  const [audioError, setAudioError] = useState("");
  function playSound() {
    setAudioError("");
    return shutter(mode).then(
      () => true,
      () => {
        setAudioError(
          "撮影音を再生できません。端末のメディア音量もご確認ください。",
        );
        return false;
      },
    );
  }
  const modal = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = modal.current!;
    el.setAttribute("autofocus", "");
    el.showModal();
    el.focus({ preventScroll: true });
    try {
      prepareShutter();
    } catch {
      /* Try again on tap. */
    }
    return () => {
      el.close();
      void releaseShutter();
    };
  }, []);
  const screen = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  const [points, show] = useState<Quad | null>(null),
    [error, fail] = useState("");
  const [ready, setReady] = useState(false),
    [taking, take] = useState(false);
  const [torch, light] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false,
      stream: MediaStream | undefined;
    const el = video.current!,
      canvas = screen.current!;
    let raf = 0,
      visible = false,
      last = 0,
      stable = 0,
      dimensions = "";
    const paint = (time: number) => {
      if (cancelled) return;
      if (
        el.videoWidth &&
        el.videoHeight &&
        el.clientWidth &&
        el.clientHeight &&
        el.readyState >= 2 &&
        time - last >= 30
      ) {
        const size = [
          el.videoWidth,
          el.videoHeight,
          el.clientWidth,
          el.clientHeight,
        ].join(":");
        stable = size === dimensions ? stable + 1 : 1;
        dimensions = size;
        if (stable >= 2) {
          pixels(
            el,
            Math.min(
              1600,
              Math.ceil(
                Math.max(el.clientWidth, el.clientHeight) * devicePixelRatio,
              ),
            ),
            canvas,
          );
          if (!visible) {
            visible = true;
            setReady(true);
          }
        }
        last = time;
      }
      raf = requestAnimationFrame(paint);
    };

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
        raf = requestAnimationFrame(paint);
      } catch (e) {
        if (!cancelled)
          fail(
            e instanceof DOMException
              ? "カメラを起動できません。アクセス許可や他のアプリでの使用状況をご確認ください。"
              : message(e),
          );
      }
    }
    void connect();
    return () => {
      window.removeEventListener("resize", resize);
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [front, close]);
  useEffect(() => {
    if (!auto || !ready || taking) return;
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
  }, [ready, auto, detect, setAuto, taking]);
  async function shoot() {
    take(true);
    try {
      const click = sound ? playSound() : undefined;
      const canvas = pixels(video.current!, 4096);
      const file = asFile(
        await canvasBlob(canvas, "image/jpeg", 0.97),
        "scan-" + Date.now() + ".jpg",
      );
      if ((await click) === false)
        notify("撮影しましたが、撮影音を再生できませんでした。");
      if (modal.current?.open) capture(file, points ?? frame());
    } catch (e) {
      fail(message(e));
      take(false);
    }
  }
  return createPortal(
    <dialog
      ref={modal}
      className="studio board camera"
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
        data-taking={taking}
        onClick={() => options(false)}
      >
        <video aria-hidden="true" ref={video} muted playsInline autoPlay />
        <canvas
          ref={screen}
          className="camera-screen"
          aria-label="カメラ映像"
        />
        {!ready && <div className="camera-mask" />}
        {ready && points && (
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
      {!ready && !error && <span className="camera-wait">カメラを準備中…</span>}
      <div className="cam-bar">
        <button aria-label="閉じる" onClick={close}>
          <MorphX size={20} />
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
          {process.env.NODE_ENV === "development" && (
            <SoundCheck choose={choose} />
          )}
        </div>
      )}
      {(error || audioError) && (
        <p role="alert">
          {error || audioError}
          <button
            aria-label="通知を閉じる"
            onClick={() => {
              fail("");
              setAudioError("");
            }}
          >
            <MorphX size={16} />
          </button>
        </p>
      )}
      <button
        aria-label="撮影"
        className="shutter"
        disabled={!ready || taking}
        onClick={shoot}
      />
    </dialog>,
    document.body,
  );
}

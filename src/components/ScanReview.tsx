import { useEffect, useRef, useState } from "react";
import { convertFile } from "@/lib/convert";
import { canvasBlob, pdfPageSize } from "@/lib/workspace";

async function loadScan(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(Error("画像を読み込めませんでした"));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function encodeScan(
  source: File,
  target: string,
  quality: number,
) {
  if (target === "png") return source;
  if (target !== "jpg") return convertFile(source, target, { quality });
  const image = await loadScan(source);
  const tmp = document.createElement("canvas");
  try {
    tmp.width = image.naturalWidth;
    tmp.height = image.naturalHeight;
    const ctx = tmp.getContext("2d");
    if (!ctx) throw Error("画像を処理できません。サイズを小さくしてください。");
    ctx.drawImage(image, 0, 0);
    return await canvasBlob(tmp, "image/jpeg", quality / 100);
  } finally {
    tmp.width = 0;
    image.removeAttribute("src");
  }
}

type Settings = {
  source?: File;
  ext: string;
  quality: number;
  paper: string;
  orientation: string;
  margin: number;
};

// A canvas may be unavailable under memory pressure on mobile browsers.
function DirectPreview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    ref.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- The temporary object URL belongs to this browser.
    <img
      draggable={false}
      ref={ref}
      alt="補正結果（画像のみ）"
      style={{
        width: "100%",
        height: "100%",
        display: "block",
        objectFit: "contain",
      }}
    />
  );
}
export default function ScanReview(settings: Settings) {
  const { source, ext, quality, paper, orientation, margin } = settings;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState<Settings>();
  const [approximate, setApproximate] = useState(false);
  const [failed, setFailed] = useState<Settings>();
  const matches = (previous?: Settings) =>
    previous &&
    previous.source === source &&
    previous.ext === ext &&
    previous.quality === quality &&
    previous.paper === paper &&
    previous.orientation === orientation &&
    previous.margin === margin;
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    const snapshot = { source, ext, quality, paper, orientation, margin };
    async function draw(file: File) {
      const pdf = ext === "pdf";
      let image: HTMLImageElement;
      let fallback = false;
      try {
        const blob = await encodeScan(file, pdf ? "jpg" : ext, quality);
        if (cancelled) return;
        image = await loadScan(blob);
      } catch {
        if (cancelled) return;
        image = await loadScan(file);
        fallback = true;
      }
      try {
        if (cancelled || !canvas.current) return;
        const [w, h] = pdf
          ? pdfPageSize(image, paper, margin, orientation)
          : [image.width, image.height];
        const inset = pdf ? margin : 0;
        const scale = Math.min(
          (w - 2 * inset) / image.width,
          (h - 2 * inset) / image.height,
        );
        const width = image.width * scale,
          height = image.height * scale;
        // Keep the previous frame until decoding finishes. Bound the backing store
        // independently of the full-resolution export and browser toolbar height.
        const surface = canvas.current;
        const ratio = 1600 / Math.max(w, h);
        surface.width = Math.max(1, Math.round(w * ratio));
        surface.height = Math.max(1, Math.round(h * ratio));
        const ctx = surface.getContext("2d")!;
        ctx.scale(surface.width / w, surface.height / h);
        if (pdf) {
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(image, (w - width) / 2, (h - height) / 2, width, height);
        setApproximate(fallback);
        setFailed(undefined);
        setPainted(snapshot);
      } finally {
        image.removeAttribute("src");
      }
    }
    const timer = window.setTimeout(() => {
      draw(source).catch(() => {
        if (!cancelled) setFailed(snapshot);
      });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, ext, quality, paper, orientation, margin]);
  const error = matches(failed);
  const loading = !error && !matches(painted);
  return (
    <div
      className="corrected"
      aria-busy={loading}
      style={{
        position: "relative",
        boxSizing: "border-box",
        width: "100%",
        minWidth: 0,
        height: "var(--review-height, clamp(230px, 108vw, 530px))",
        padding: 12,
        overflow: "hidden",
      }}
    >
      {/* Set both CSS dimensions before the backing store grows to 1600px,
          even when the stylesheet has not refreshed yet. */}
      <canvas
        style={{
          display: error ? "none" : "block",
          position: "static",
          width: "100%",
          height: "100%",
          objectFit: "contain",
        }}
        ref={canvas}
        role="img"
        aria-label="補正結果"
        hidden={!!error}
      />
      {error && source && <DirectPreview file={source} />}
      {(loading || error || approximate) && (
        <span role="status">
          {error
            ? "補正画像のみ表示中"
            : loading
              ? "補正中…"
              : "圧縮前の画像を表示中"}
        </span>
      )}
    </div>
  );
}

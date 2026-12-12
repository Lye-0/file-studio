import { useEffect, useRef } from "react";
import {
  ArrowLeftRight,
  Camera,
  Files,
  ImagePlus,
  ScanLine,
  Upload,
  FolderOpen,
} from "lucide-react";

// Original canvas implementation inspired by https://saurabhbhayana.com/components/ripple-grid
function RippleGrid() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!,
      host = el.parentElement!,
      ctx = el.getContext("2d");
    if (!ctx) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0,
      h = 0,
      raf = 0,
      visible = false,
      last = 0,
      stamp = -2000,
      x = 0,
      y = 0,
      accent = "",
      dot = "";
    function resize() {
      w = el.clientWidth;
      h = el.clientHeight;
      const scale = Math.min(devicePixelRatio, 2);
      el.width = Math.round(w * scale);
      el.height = Math.round(h * scale);
      ctx!.setTransform(scale, 0, 0, scale, 0, 0);
      const style = getComputedStyle(host);
      accent = style.getPropertyValue("--active").trim();
      dot = style.getPropertyValue("--ripple-dot").trim();
      refresh();
    }
    function draw(now: number) {
      if (!ctx || !w || !h) return;
      ctx.clearRect(0, 0, w, h);
      const age = (now - stamp) / 1000,
        space = w < 400 ? 16 : 19;
      for (let j = (h % space) / 2; j < h; j += space)
        for (let i = (w % space) / 2; i < w; i += space) {
          const wave = reduced.matches
            ? 0
            : (1 + Math.sin(now * 0.0016 - i * 0.018 + j * 0.022)) * 0.5;
          const delta =
            age < 1.25 ? Math.abs(Math.hypot(x - i, y - j) - age * 330) : 100;
          const pulse = reduced.matches
            ? 0
            : Math.max(0, 1 - delta / 82) * Math.max(0, 1 - age / 1.25);
          ctx.fillStyle = pulse > 0.12 ? accent : dot;
          ctx.globalAlpha = 0.34 + wave * 0.26 + pulse * 0.36;
          ctx.beginPath();
          ctx.arc(
            i,
            j - pulse * 3,
            0.85 + wave * 0.43 + pulse * 1.65,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
    }
    function animate(now: number) {
      if (now - last > (now - stamp < 1200 ? 30 : 65)) {
        draw(now);
        last = now;
      }
      raf = requestAnimationFrame(animate);
    }
    function refresh() {
      cancelAnimationFrame(raf);
      if (!visible || document.hidden || !w || !h) return;
      draw(performance.now());
      if (!reduced.matches) raf = requestAnimationFrame(animate);
    }
    function pulse(e: MouseEvent) {
      if (reduced.matches) return;
      const b = el.getBoundingClientRect();
      const now = performance.now();
      if (e.type === "pointermove" && now - stamp < 115) return;
      x = e.clientX - b.left;
      y = e.clientY - b.top;
      stamp = now;
    }
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    const ro = new ResizeObserver(resize);
    const mo = new MutationObserver(resize);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    io.observe(el);
    ro.observe(el);
    host.addEventListener("pointerdown", pulse);
    host.addEventListener("pointermove", pulse);
    host.addEventListener("dragover", pulse);
    reduced.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      host.removeEventListener("pointerdown", pulse);
      host.removeEventListener("pointermove", pulse);
      host.removeEventListener("dragover", pulse);
      reduced.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="ripple-grid" />;
}
const types = {
  convert: [
    ArrowLeftRight,
    "ファイルをドロップ",
    "画像・音声・PDFをまとめて変換",
    "ファイルを選択",
  ],
  edit: [ImagePlus, "画像をドロップ", "サイズ・向き・画質を調整", "画像を選択"],
  pdf: [
    Files,
    "PDF・画像を追加",
    "PDFや画像を結合・分割・並べ替え",
    "PDF・画像を選択",
  ],
  scan: [
    ScanLine,
    "書類を撮影",
    "撮影した書類の傾きを補正して画像やPDFに",
    "写真を選択",
  ],
  shelf: [
    FolderOpen,
    "ファイルを置く",
    "ここにドラッグして一覧に追加",
    "ファイルを追加",
  ],
} as const;
export default function Intake({
  kind,
  pick,
  camera,
  disabled,
}: {
  kind: keyof typeof types;
  pick: () => void;
  camera?: () => void;
  disabled?: boolean;
}) {
  const [Icon, title, description, label] = types[kind];
  return (
    <div
      className={"intake drop-area intake-" + kind}
      onClick={(e) => {
        if (!disabled && !(e.target as Element).closest("button")) pick();
      }}
    >
      <RippleGrid />
      {kind === "shelf" && (
        <button
          type="button"
          className="intake-hit"
          aria-label={label}
          disabled={disabled}
          onClick={pick}
        />
      )}
      <div className="intake-content">
        <div className="intake-icon">
          <Icon size={30} strokeWidth={1.8} />
        </div>
        <strong>{title}</strong>
        <small>{description}</small>
        {kind !== "shelf" && (
          <div className="intake-buttons">
            {camera && (
              <button
                className="primary"
                disabled={disabled}
                type="button"
                onClick={camera}
              >
                <Camera size={18} />
                カメラを起動
              </button>
            )}
            <button
              className={camera ? "tool" : "primary"}
              type="button"
              disabled={disabled}
              onClick={pick}
            >
              {camera ? <ImagePlus size={18} /> : <Upload size={18} />}
              {label}
            </button>
          </div>
        )}
        <span className="drop-caption">
          {kind === "shelf" ? "" : "ここにドロップ"}
        </span>
      </div>
    </div>
  );
}

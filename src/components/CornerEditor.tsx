import Range from "./Range";
import { useEffect, useRef, useState } from "react";
import { clamp, valid, type Quad } from "@/lib/scanner/geometry";

export function Outline({ points }: { points: Quad }) {
  return (
    <svg
      className="outline-scan"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      aria-hidden
    >
      <path
        d={
          "M0 0H1V1H0Z M" + points.map((p) => p.x + " " + p.y).join(" L") + "Z"
        }
        fillRule="evenodd"
        fill="#06152878"
      />
      <polygon
        points={points.map((p) => p.x + "," + p.y).join(" ")}
        stroke="white"
        fill="none"
        vectorEffect="non-scaling-stroke"
        strokeWidth={2}
      />
    </svg>
  );
}
export default function CornerEditor({
  url,
  points,
  onChange,
}: {
  url: string;
  points: Quad;
  onChange: (q: Quad) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [aspect, ratio] = useState(1);
  const [zoom, setZoom] = useState(1);
  const surface = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(-1);
  function place(i: number, x: number, y: number) {
    const next = points.map((p, j) =>
      j === i ? { x: clamp(x), y: clamp(y) } : p,
    );
    if (valid(next)) onChange(next);
  }
  useEffect(() => {
    const el = surface.current!;
    let distance = 0,
      scale = 1;
    function pinch(e: TouchEvent) {
      if (e.touches.length !== 2) {
        distance = 0;
        return;
      }
      const [a, b] = Array.from(e.touches);
      const next = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (!distance) {
        distance = next;
        scale = Number(el.dataset.zoom);
      }
      if (e.cancelable) e.preventDefault();
      if (distance)
        setZoom(Math.min(3, Math.max(1, (scale * next) / distance)));
    }
    el.addEventListener("touchmove", pinch, { passive: false });
    el.addEventListener("touchend", pinch);
    return () => {
      el.removeEventListener("touchmove", pinch);
      el.removeEventListener("touchend", pinch);
    };
  }, []);
  const [bounds, measure] = useState({ width: 0, height: 0 });
  const p = points[drag];
  return (
    <>
      <div
        className="zoom-window"
        ref={surface}
        data-zoom={zoom}
        style={{ aspectRatio: aspect }}
      >
        <div style={{ width: zoom * 100 + "%" }}>
          <div
            className="photo"
            ref={box}
            style={{ width: "min(100%, " + 54 * aspect * zoom + "svh)" }}
          >
            <img
              style={{ width: "100%", maxHeight: "none" }}
              onLoad={(e) =>
                ratio(
                  e.currentTarget.naturalWidth / e.currentTarget.naturalHeight,
                )
              }
              alt="切り取り範囲"
              draggable={false}
              src={url}
            />
            <Outline points={points} />
            {points.map(({ x, y }, i) => (
              <button
                key={i}
                className="corner"
                aria-label={["左上", "右上", "右下", "左下"][i] + "の角"}
                style={{ left: x * 100 + "%", top: y * 100 + "%" }}
                onKeyDown={(e) => {
                  if (!e.key.startsWith("Arrow")) return;
                  e.preventDefault();
                  const step = e.shiftKey ? 0.02 : 0.002;
                  place(
                    i,
                    x +
                      (e.key === "ArrowLeft"
                        ? -step
                        : e.key === "ArrowRight"
                          ? step
                          : 0),
                    y +
                      (e.key === "ArrowUp"
                        ? -step
                        : e.key === "ArrowDown"
                          ? step
                          : 0),
                  );
                }}
                onPointerDown={(e) => {
                  if (e.isPrimary) {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    measure(box.current!.getBoundingClientRect());
                    setDrag(i);
                  }
                }}
                onLostPointerCapture={() => setDrag(-1)}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    const b = box.current!.getBoundingClientRect();
                    place(
                      i,
                      (e.clientX - b.x) / b.width,
                      (e.clientY - b.y) / b.height,
                    );
                  }
                }}
              />
            ))}
            {p && (
              <div
                className="loupe"
                style={{
                  left: p.x > 0.5 ? "5%" : "auto",
                  right: p.x > 0.5 ? "auto" : "5%",
                  backgroundImage: "url(" + url + ")",
                  backgroundSize:
                    bounds.width * 2 + "px " + bounds.height * 2 + "px",
                  backgroundPosition:
                    54 -
                    p.x * bounds.width * 2 +
                    "px " +
                    (54 - p.y * bounds.height * 2) +
                    "px",
                }}
              >
                ＋
              </div>
            )}
          </div>
        </div>
      </div>
      <Range
        label="拡大"
        value={Math.round(zoom * 100)}
        min={100}
        max={300}
        onChange={(v) => setZoom(v / 100)}
      />
    </>
  );
}

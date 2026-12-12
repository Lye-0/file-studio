import { useEffect, useLayoutEffect, useRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { renderThumbnail } from "@/lib/pagePreview";

export default function PdfFilmstrip({
  pdf,
  index,
  go,
}: {
  pdf: PDFDocumentProxy;
  index: number;
  go: (i: number) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = strip.current!;
    const item = row.children[index];
    const bounds = row.getBoundingClientRect(),
      box = item.getBoundingClientRect();
    if (box.left < bounds.left || box.right > bounds.right)
      row.scrollLeft += box.left - bounds.left - (bounds.width - box.width) / 2;
  }, [index]);
  useEffect(() => {
    const row = strip.current!;
    // Keep only nearby images, and rasterize one page at a time.
    const pending = new Set<HTMLImageElement>();
    let running = false,
      disposed = false;
    async function drain() {
      if (running) return;
      running = true;
      for (const image of pending) {
        try {
          const src = await renderThumbnail(
            pdf,
            Number(image.dataset.index),
            144,
          );
          if (!disposed && pending.has(image)) image.src = src;
        } catch {
          // The page number is still usable if a thumbnail fails.
        }
        pending.delete(image);
      }
      running = false;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (disposed) return;
        for (const entry of entries) {
          const image = entry.target as HTMLImageElement;
          if (entry.isIntersecting) pending.add(image);
          else {
            pending.delete(image);
            image.removeAttribute("src");
          }
        }
        void drain();
      },
      { root: row, rootMargin: "0px 160px" },
    );
    row.querySelectorAll("img").forEach((img) => observer.observe(img));
    return () => {
      disposed = true;
      observer.disconnect();
      pending.clear();
    };
  }, [pdf]);
  return (
    <div
      className="pdf-filmstrip"
      ref={strip}
      role="group"
      aria-label="ページ一覧"
    >
      {Array.from({ length: pdf.numPages }, (_, i) => (
        <button
          key={i}
          aria-label={i + 1 + "ページ目を表示"}
          aria-current={index === i ? "page" : undefined}
          onClick={() => go(i)}
        >
          <img data-index={i} alt="" draggable={false} width={44} height={54} />
          <span>{i + 1}</span>
        </button>
      ))}
    </div>
  );
}

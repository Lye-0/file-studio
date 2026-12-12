import { useEffect, useRef } from "react";
import { FileText, ImageIcon, Music } from "lucide-react";
import { category } from "@/lib/workspace";
import { getPdfjs } from "@/lib/utils/pdfjs";
import { convertFile } from "@/lib/convert";

async function preview(file: File) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  if (category(file) === "pdf") {
    const lib = await getPdfjs();
    const task = lib.getDocument({ data: await file.arrayBuffer() });
    try {
      const page = await (await task.promise).getPage(1);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: 320 / Math.max(width, height),
      });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    } finally {
      await task.destroy();
    }
  } else {
    const img = new Image();
    let url = URL.createObjectURL(file);
    try {
      img.src = url;
      try {
        await img.decode();
      } catch {
        URL.revokeObjectURL(url);
        url = URL.createObjectURL(await convertFile(file, "png", {}));
        img.src = url;
        await img.decode();
      }
      const scale = Math.min(
        1,
        320 / Math.max(img.naturalWidth, img.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(url);
      img.removeAttribute("src");
    }
  }
  return canvas.toDataURL("image/jpeg", 0.86);
}

// Decode at most one source at a time, and keep only small previews in the list.
let pending = Promise.resolve();
const cache = new WeakMap<File, string>();
export default function Thumbnail({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current!;
    element.hidden = true;
    if (category(file) === "audio") return;
    let cancelled = false;
    pending = pending
      .then(async () => {
        if (cancelled) return;
        let thumb = cache.get(file);
        if (!thumb) {
          thumb = await preview(file);
          cache.set(file, thumb);
        }
        if (cancelled) return;
        element.src = thumb;
        element.hidden = false;
      })
      .catch(() => {
        /* File type icon or page number stays visible on unsupported formats. */
      });
    return () => {
      cancelled = true;
    };
  }, [file]);
  return (
    <span className="thumb">
      {category(file) === "audio" ? (
        <Music />
      ) : category(file) === "pdf" ? (
        <FileText />
      ) : (
        <ImageIcon />
      )}
      <img draggable={false} ref={image} alt="" />
    </span>
  );
}

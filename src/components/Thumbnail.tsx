import { useEffect, useRef } from "react";

// Decode at most one source at a time, and keep only small previews in the list.
let pending = Promise.resolve();
const cache = new WeakMap<File, string>();
export default function Thumbnail({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current!;
    element.hidden = true;
    let cancelled = false;
    pending = pending
      .then(async () => {
        if (cancelled) return;
        let thumb = cache.get(file);
        if (!thumb) {
          const img = new Image();
          const url = URL.createObjectURL(file);
          try {
            img.src = url;
            await img.decode();
            if (cancelled) return;
            const canvas = document.createElement("canvas");
            const scale = Math.min(
              1,
              128 / Math.max(img.naturalWidth, img.naturalHeight),
            );
            canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
            const ctx = canvas.getContext("2d")!;
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            thumb = canvas.toDataURL("image/jpeg", 0.8);
            cache.set(file, thumb);
          } finally {
            URL.revokeObjectURL(url);
            img.removeAttribute("src");
          }
        }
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
  return <img ref={image} alt="" />;
}

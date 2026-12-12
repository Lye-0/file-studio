import { useEffect, useLayoutEffect, useState, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
} from "lucide-react";
import { category } from "@/lib/workspace";
import { getPdfjs } from "@/lib/utils/pdfjs";
import { renderThumbnail } from "@/lib/pagePreview";
import { convertFile } from "@/lib/convert";
import { formatBytes } from "@/lib/utils/formatBytes";
import { getExt } from "@/lib/formats";
import { downloadBlob } from "@/lib/utils/download";
import PdfFilmstrip from "./PdfFilmstrip";
import MorphX from "./MorphX";

export default function FilePreview({
  file,
  close,
}: {
  file: File;
  close: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [pdf, setPdf] = useState<import("pdfjs-dist").PDFDocumentProxy>();
  const [zoom, setZoom] = useState(false);
  const [index, move] = useState(0);
  const [url, show] = useState("");
  const [failed, fail] = useState(false);
  const audio = category(file) === "audio";
  useLayoutEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    let cancelled = false,
      objectUrl = "";
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    async function load() {
      if (category(file) === "pdf") {
        const lib = await getPdfjs();
        const data = await file.arrayBuffer();
        if (cancelled) return;
        task = lib.getDocument({ data });
        const doc = await task.promise;
        if (!cancelled) setPdf(doc);
      } else {
        objectUrl = URL.createObjectURL(file);
        if (!audio) {
          const img = new Image();
          img.src = objectUrl;
          try {
            await img.decode();
          } catch {
            URL.revokeObjectURL(objectUrl);
            if (cancelled) return;
            const png = await convertFile(file, "png", {});
            if (cancelled) return;
            objectUrl = URL.createObjectURL(png);
          }
        }
        if (!cancelled) show(objectUrl);
      }
    }
    load().catch(() => {
      if (!cancelled) fail(true);
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      void task?.destroy();
    };
  }, [file, audio]);
  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    renderThumbnail(pdf, index, 1600).then(
      (src) => {
        if (!cancelled) show(src);
      },
      () => {
        if (!cancelled) fail(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [pdf, index]);
  function go(i: number) {
    if (i === index) return;
    setZoom(false);
    show("");
    fail(false);
    move(i);
  }
  return (
    <dialog
      ref={modal}
      className="popup file-preview"
      aria-labelledby="preview-name"
      onCancel={close}
    >
      <div className="popup-head">
        <div className="preview-info">
          <strong id="preview-name">{file.name}</strong>
          <small>
            <b>{getExt(file.name).toUpperCase()}</b>
            {formatBytes(file.size)}
            {pdf && " · " + pdf.numPages + "ページ"}
          </small>
        </div>
        <button onClick={close} aria-label="閉じる">
          <MorphX />
        </button>
      </div>

      {pdf && <PdfFilmstrip pdf={pdf} index={index} go={go} />}
      <div className="preview-media" data-zoom={zoom} data-audio={audio}>
        {failed ? (
          <p>このファイルはプレビューできません</p>
        ) : !url ? (
          <p role="status">読み込み中…</p>
        ) : audio ? (
          <audio controls src={url} onError={() => fail(true)} />
        ) : (
          <img
            draggable={false}
            src={url}
            alt={pdf ? index + 1 + "ページ目" : file.name}
            onError={() => fail(true)}
          />
        )}
      </div>
      <div className="preview-tools">
        <button
          aria-label="ダウンロード"
          onClick={() => downloadBlob(file, file.name)}
        >
          <Download size={19} />
        </button>
        {pdf && (
          <div className="preview-pages">
            <button
              className="tool"
              aria-label="前のページ"
              disabled={!index}
              onClick={() => go(index - 1)}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              {index + 1} / {pdf.numPages}
            </span>
            <button
              className="tool"
              aria-label="次のページ"
              disabled={index + 1 >= pdf.numPages}
              onClick={() => go(index + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
        {!audio && (
          <button
            disabled={!url || failed}
            aria-label={zoom ? "全体を表示" : "拡大"}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? <ZoomOut size={20} /> : <ZoomIn size={20} />}
          </button>
        )}
      </div>
    </dialog>
  );
}

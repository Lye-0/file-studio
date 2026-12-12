type PdfPage = import("pdfjs-dist").PDFPageProxy;

// Bound rasterization, including PDFs with unusually large custom page sizes.
export function exportViewport(page: PdfPage) {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(
    2,
    4096 / Math.max(base.width, base.height),
    Math.sqrt(10_000_000 / (base.width * base.height)),
  );
  if (!Number.isFinite(scale) || scale <= 0)
    throw Error("PDFページのサイズを読み取れません");
  return page.getViewport({ scale });
}

import { exportViewport } from "./pdfRaster";
import { PDFDocument } from "pdf-lib";
import { getCategory, getExt, normalizeExt } from "./formats";
import { convertFile } from "./convert";
import { getPdfjs } from "./utils/pdfjs";
import { downloadBlob } from "./utils/download";

export const category = (file: File) => getCategory(getExt(file.name));
export const stem = (name: string) => name.replace(/\.[^.]+$/, "");
export const asFile = (blob: Blob, name: string) =>
  new File([blob], name, { type: blob.type });
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "処理できませんでした";
export function ordered<T>(list: T[], from: number, to: number) {
  const next = list.slice();
  if (from < 0 || to < 0 || to >= list.length) return list;
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
export async function zipFiles(files: File[]) {
  const { default: Zip } = await import("jszip");
  const zip = new Zip();
  for (const f of files) {
    let name = f.name,
      i = 1;
    while (zip.file(name))
      name = stem(f.name) + " (" + ++i + ")." + getExt(f.name);
    zip.file(name, f);
  }
  downloadBlob(await zip.generateAsync({ type: "blob" }), "files.zip");
}
export function pdfPageSize(
  img: { width: number; height: number },
  paper: string,
  margin: number,
  orientation: string,
) {
  let [w, h] =
    paper === "A4"
      ? [595, 842]
      : paper === "B5"
        ? [516, 729]
        : paper === "Letter"
          ? [612, 792]
          : [img.width * 0.75 + margin * 2, img.height * 0.75 + margin * 2];
  if (
    orientation !== "auto"
      ? (orientation === "landscape") !== w > h
      : paper !== "auto" && img.width > img.height
  )
    [w, h] = [h, w];
  return [w, h] as const;
}
export async function composePdf(
  files: File[],
  paper = "auto",
  margin = 0,
  name = "書類.pdf",
  orientation = "auto",
) {
  if (files.length === 1 && category(files[0]) === "pdf") return files[0];
  const out = await PDFDocument.create({ updateMetadata: false });
  for (const file of files) {
    if (category(file) === "pdf") {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      for (const page of await out.copyPages(doc, doc.getPageIndices()))
        out.addPage(page);
      continue;
    }
    const ext = normalizeExt(getExt(file.name));
    const input = ["png", "jpg"].includes(ext)
      ? file
      : await convertFile(file, "png", {});
    const bytes = await input.arrayBuffer();
    const img =
      ext === "jpg" ? await out.embedJpg(bytes) : await out.embedPng(bytes);
    const [w, h] = pdfPageSize(img, paper, margin, orientation);
    const page = out.addPage([w, h]);
    const size = img.scaleToFit(w - margin * 2, h - margin * 2);
    page.drawImage(img, {
      ...size,
      x: (w - size.width) / 2,
      y: (h - size.height) / 2,
    });
  }
  return new File([new Uint8Array(await out.save())], name, {
    type: "application/pdf",
  });
}
export function canvasBlob(
  canvas: HTMLCanvasElement,
  type = "image/jpeg",
  quality = 0.94,
) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b && b.type === type
          ? resolve(b)
          : reject(
              Error(
                "画像を出力できませんでした。形式またはサイズを変更してください。",
              ),
            ),
      type,
      quality,
    ),
  );
}
export async function pdfImages(
  file: File,
  ext = "png",
  range = "",
  stop = () => false,
) {
  const lib = await getPdfjs();
  const task = lib.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const pages = range.trim()
      ? range.split(/[,、]/).map(Number)
      : Array.from({ length: pdf.numPages }, (_, i) => i + 1);
    if (pages.some((n) => !Number.isInteger(n) || n < 1 || n > pdf.numPages))
      throw Error("選んだページが見つかりません。ページを選び直してください。");
    const files: File[] = [];
    for (const n of new Set(pages)) {
      if (stop()) break;
      const page = await pdf.getPage(n),
        canvas = document.createElement("canvas");
      try {
        const viewport = exportViewport(page);
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        files.push(
          asFile(
            await canvasBlob(
              canvas,
              ext === "png" ? "image/png" : "image/jpeg",
            ),
            stem(file.name) + "-" + n + "." + ext,
          ),
        );
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }
    }
    return files;
  } finally {
    await task.destroy();
  }
}

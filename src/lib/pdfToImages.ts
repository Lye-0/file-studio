"use client";

import { pdfImages } from "./workspace";

// Retain the legacy single-page API while sharing cleanup and size limits.
export async function pdfToFirstPageImage(
  file: File,
  target: "png" | "jpg",
  onProgress: (p: number) => void,
): Promise<Blob> {
  onProgress(0.05);
  const [image] = await pdfImages(file, target, "1");
  onProgress(1);
  return image;
}

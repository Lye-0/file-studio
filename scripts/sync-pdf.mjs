import { copyFile } from "node:fs/promises";
for (const file of ["pdf.mjs", "pdf.worker.mjs"]) {
  await copyFile(
    new URL(import.meta.resolve("pdfjs-dist/build/" + file)),
    new URL("../public/pdfjs/" + file, import.meta.url),
  );
}

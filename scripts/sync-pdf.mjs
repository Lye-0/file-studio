import { syncRuntime } from "./sync-runtime.mjs";
for (const file of ["pdf.mjs", "pdf.worker.mjs"]) {
  await syncRuntime(
    new URL(import.meta.resolve("pdfjs-dist/build/" + file)),
    new URL("../public/pdfjs/" + file, import.meta.url),
  );
}

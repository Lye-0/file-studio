import { readFile, readdir, writeFile } from "node:fs/promises";
const build = (await readFile(".next/BUILD_ID", "utf8")).trim();
const chunks = await readdir(".next/static", { recursive: true });
const assets = [
  "/",
  "/?tab=convert",
  "/?tab=edit",
  "/?tab=pdf",
  "/?tab=scan",
  "/manifest.webmanifest",
  "/icon.svg",
  "/favicon.ico",
  "/app-192.png",
  "/app-512.png",
  "/maskable-512.png",
  "/apple-touch-icon.png",
  "/shutter.wav",
  ...chunks
    .filter((path) => /\.(js|css|woff2|svg)$/.test(path))
    .map((path) => "/_next/static/" + path.replaceAll("\\", "/")),
];
for (const dir of ["pdfjs", "ffmpeg", "vips"]) {
  for (const file of await readdir("public/" + dir)) {
    if (dir === "vips" && !file.endsWith(".wasm") && file !== "vips-es6.js")
      continue;
    assets.push("/" + dir + "/" + file);
  }
}
const source = await readFile("scripts/service-worker.js", "utf8");
await writeFile(
  "public/sw.js",
  source
    .replace('"__BUILD__"', JSON.stringify(build))
    .replace('["__ASSETS__"]', JSON.stringify(assets)),
);

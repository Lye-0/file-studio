/// <reference lib="webworker" />

import * as Comlink from "comlink";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { PDFDocument } from "pdf-lib";
import { pngToIco } from "@/lib/ico";
import { decodeBmp, encodeBmp } from "@/lib/bmp";

export type ImageOpts = {
  scalePct?: number;
  width?: number;
  height?: number;
  keepAspect?: boolean;
  rotate?: number;
  flipX?: boolean;
  flipY?: boolean;
  quality?: number;
};

type ProgressCallback = (progress: number) => void;

type VipsApi = typeof import("wasm-vips");
type VipsImage = import("wasm-vips").Image;
type VipsModule = {
  default?: (options?: Record<string, unknown>) => Promise<VipsApi>;
};

let vipsPromise: Promise<VipsApi> | null = null;

async function getVips() {
  if (!vipsPromise) {
    vipsPromise = (async () => {
      const dynamicImport = new Function("path", "return import(path)") as (
        path: string,
      ) => Promise<VipsModule>;

      const mod = await dynamicImport("/vips/vips-es6.js");
      const Vips = mod.default ?? (mod as unknown as VipsApi);

      return await Vips({
        locateFile: (file: string) => `/vips/${file}`,
      });
    })().catch((error: unknown) => {
      vipsPromise = null;
      throw error;
    });
  }

  return vipsPromise;
}

let libheifPromise: Promise<
  typeof import("libheif-js/wasm-bundle").default
> | null = null;

async function getLibheif() {
  if (!libheifPromise) {
    libheifPromise = import("libheif-js/wasm-bundle").then(
      (mod) => mod.default ?? mod,
    );
  }

  return libheifPromise;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;

  if (err && typeof err === "object" && "message" in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }

  try {
    const text = String(err);
    return text && text !== "[object Object]" ? text : "不明なエラー";
  } catch {
    return "不明なエラー";
  }
}

function attachImageProgress(img: VipsImage, onProgress?: ProgressCallback) {
  if (!onProgress) return;

  let lastPercent = -1;
  img.onProgress = (percent: number) => {
    const next = Math.max(0, Math.min(99, Math.round(percent)));
    if (next === lastPercent) return;
    lastPercent = next;
    onProgress(next / 100);
  };
}

async function decodeHeif(buffer: ArrayBuffer) {
  const libheif = await getLibheif();
  const decoder = new libheif.HeifDecoder();
  const images = decoder.decode(new Uint8Array(buffer));

  if (!images?.length) {
    throw new Error("HEIC / HEIF画像をデコードできませんでした。");
  }

  const image = images[0];
  const width = image.get_width();
  const height = image.get_height();
  const data = new Uint8ClampedArray(width * height * 4);

  try {
    await new Promise<void>((resolve, reject) => {
      image.display({ data, width, height }, (displayData: unknown) => {
        if (!displayData) {
          reject(new Error("HEIC / HEIF画像の画素展開に失敗しました。"));
        } else {
          resolve();
        }
      });
    });

    return {
      data: new Uint8Array(data.buffer),
      width,
      height,
    };
  } finally {
    if (typeof image.free === "function") image.free();
  }
}

function newSrgbImageFromMemory(
  vips: VipsApi,
  data: Uint8Array,
  width: number,
  height: number,
  channels: 3 | 4,
) {
  const raw = vips.Image.newFromMemory(
    data,
    width,
    height,
    channels,
    vips.BandFormat.uchar,
  );

  try {
    return raw.copy({ interpretation: "srgb" });
  } finally {
    raw.delete();
  }
}

async function loadImage(
  buffer: ArrayBuffer,
  sourceExt: string,
  vips: VipsApi,
) {
  const ext = sourceExt.toLowerCase();

  if (ext === "heic" || ext === "heif") {
    const decoded = await decodeHeif(buffer);
    return newSrgbImageFromMemory(
      vips,
      decoded.data,
      decoded.width,
      decoded.height,
      4,
    );
  }

  if (ext === "bmp") {
    const decoded = decodeBmp(buffer);
    return newSrgbImageFromMemory(
      vips,
      decoded.data,
      decoded.width,
      decoded.height,
      decoded.channels,
    );
  }

  return vips.Image.newFromBuffer(new Uint8Array(buffer));
}

let ffmpegPromise: Promise<FFmpeg> | null = null;

async function getFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      // Serve the ESM API with its worker; its dynamic worker URL must not be bundled.
      const loadModule = new Function("path", "return import(path)") as (
        path: string,
      ) => Promise<typeof import("@ffmpeg/ffmpeg")>;
      const { FFmpeg } = await loadModule("/ffmpeg/index.js");
      const ffmpeg = new FFmpeg();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60_000);

      try {
        await ffmpeg.load(
          {
            // Keep the package worker unbundled: Turbopack cannot resolve its
            // dynamic import of ffmpeg-core.js. Use an absolute URL because the
            // native FFmpeg class resolves classWorkerURL against import.meta.url.
            classWorkerURL: new URL("/ffmpeg/worker.js", self.location.origin)
              .href,
            coreURL: "/ffmpeg/ffmpeg-core.js",
            wasmURL: "/ffmpeg/ffmpeg-core.wasm",
          },
          { signal: controller.signal },
        );
        return ffmpeg;
      } catch (err) {
        ffmpeg.terminate();
        const detail = controller.signal.aborted
          ? "読み込みがタイムアウトしました。もう一度お試しください。"
          : errorMessage(err);
        throw new Error(`音声変換エンジンの読み込みに失敗しました: ${detail}`);
      } finally {
        clearTimeout(timeout);
      }
    })().catch((err: unknown) => {
      ffmpegPromise = null;
      throw err;
    });
  }

  return ffmpegPromise;
}

function applyImageTransforms(
  img: VipsImage,
  vips: VipsApi,
  opts: ImageOpts = {},
) {
  let out = img;
  function replace(next: VipsImage) {
    if (out !== next) out.delete();
    out = next;
  }

  try {
    replace(out.autorot());
  } catch {
    // EXIFがない画像では何もしない
  }

  if (opts.rotate === 90) {
    replace(out.rot(vips.Angle.d90));
  } else if (opts.rotate === 180) {
    replace(out.rot(vips.Angle.d180));
  } else if (opts.rotate === 270) {
    replace(out.rot(vips.Angle.d270));
  }

  if (opts.flipX) replace(out.flip(vips.Direction.horizontal));
  if (opts.flipY) replace(out.flip(vips.Direction.vertical));

  const requestedWidth =
    typeof opts.width === "number" && opts.width > 0 ? opts.width : undefined;

  const requestedHeight =
    typeof opts.height === "number" && opts.height > 0
      ? opts.height
      : undefined;

  if (requestedWidth || requestedHeight) {
    const xScale = requestedWidth ? requestedWidth / out.width : undefined;
    const yScale = requestedHeight ? requestedHeight / out.height : undefined;

    if (opts.keepAspect !== false) {
      const scale =
        xScale && yScale ? Math.min(xScale, yScale) : (xScale ?? yScale ?? 1);

      replace(out.resize(scale));
    } else {
      const xs = xScale ?? 1;
      const ys = yScale ?? 1;

      try {
        replace(out.resize(xs, { vscale: ys }));
      } catch {
        replace(out.resize(xs));
      }
    }
  } else if (opts.scalePct && opts.scalePct !== 100) {
    replace(out.resize(opts.scalePct / 100));
  }

  return out;
}

function imageToBmp(img: VipsImage, onProgress?: ProgressCallback): Uint8Array {
  let normalized = img;
  let temporary: VipsImage | null = null;

  try {
    if (normalized.interpretation !== "srgb") {
      temporary = normalized.colourspace("srgb");
      normalized = temporary;
    }

    if (normalized.format !== "uchar") {
      const casted = normalized.cast("uchar");
      if (temporary) temporary.delete();
      temporary = casted;
      normalized = casted;
    }

    let channels: 3 | 4 = normalized.hasAlpha() ? 4 : 3;
    let packed = normalized;
    let packedTemporary: VipsImage | null = null;

    if (normalized.bands > channels) {
      packedTemporary = normalized.extractBand(0, { n: channels });
      packed = packedTemporary;
    } else if (normalized.bands < 3) {
      packedTemporary = normalized.colourspace("srgb");
      packed = packedTemporary;
      channels = packed.hasAlpha() ? 4 : 3;
    }

    attachImageProgress(packed, onProgress);
    const pixels = packed.writeToMemory() as Uint8Array;
    const bmp = encodeBmp(pixels, packed.width, packed.height, channels);

    if (packedTemporary) packedTemporary.delete();

    return bmp;
  } finally {
    if (temporary) temporary.delete();
  }
}

const api = {
  async convertImage(
    buffer: ArrayBuffer,
    sourceExt: string,
    target: string,
    opts: ImageOpts = {},
    onProgress?: ProgressCallback,
  ) {
    let img: VipsImage | null = null;

    try {
      const vips = await getVips();

      img = await loadImage(buffer, sourceExt, vips);
      img = applyImageTransforms(img, vips, opts);

      if (target === "ico") {
        const maxDim = Math.max(img.width, img.height);

        if (maxDim > 256) {
          const small = img.resize(256 / maxDim);
          img.delete();
          img = small;
        }

        attachImageProgress(img, onProgress);
        const png: Uint8Array = img.writeToBuffer(".png");
        const ico = pngToIco(png, img.width, img.height);

        img.delete();
        img = null;
        onProgress?.(1);

        const ab = ico.slice().buffer;
        return Comlink.transfer(ab, [ab]);
      }

      if (target === "bmp") {
        const bmp = imageToBmp(img, onProgress);

        img.delete();
        img = null;
        onProgress?.(1);

        const ab = bmp.slice().buffer;
        return Comlink.transfer(ab, [ab]);
      }

      if (target === "heic" || target === "heif") {
        throw new Error("HEIC / HEIFへの出力には現在対応していません。");
      }

      const ext = target === "jpeg" ? "jpg" : target;
      const options: Record<string, unknown> = {};

      if (["jpg", "webp", "avif"].includes(ext)) {
        options.Q = opts.quality ?? 82;
      }

      attachImageProgress(img, onProgress);
      const out: Uint8Array = img.writeToBuffer("." + ext, options);

      img.delete();
      img = null;

      if (out.length === 0) {
        throw new Error(`出力形式 ${target} への変換結果が空です。`);
      }

      onProgress?.(1);
      const ab = out.slice().buffer;
      return Comlink.transfer(ab, [ab]);
    } catch (err) {
      if (img) {
        try {
          img.delete();
        } catch {
          // ignore cleanup error
        }
      }

      throw new Error(`画像処理に失敗しました: ${errorMessage(err)}`);
    }
  },

  async imageToPdf(
    buffer: ArrayBuffer,
    sourceExt: string,
    opts: ImageOpts = {},
    onProgress?: ProgressCallback,
  ) {
    const vips = await getVips();
    let img: VipsImage | null = null;

    try {
      img = await loadImage(buffer, sourceExt, vips);
      img = applyImageTransforms(img, vips, opts);

      attachImageProgress(img, onProgress);
      const png: Uint8Array = img.writeToBuffer(".png");
      const w = img.width;
      const h = img.height;

      img.delete();
      img = null;

      const pdf = await PDFDocument.create({ updateMetadata: false });
      const embedded = await pdf.embedPng(png);
      const page = pdf.addPage([w, h]);

      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: w,
        height: h,
      });

      const bytes = await pdf.save();
      onProgress?.(1);
      const ab = bytes.slice().buffer;

      return Comlink.transfer(ab, [ab]);
    } catch (err) {
      if (img) {
        try {
          img.delete();
        } catch {
          // ignore cleanup error
        }
      }

      throw new Error(`PDF生成に失敗しました: ${errorMessage(err)}`);
    }
  },

  async convertAudio(
    buffer: ArrayBuffer,
    inputName: string,
    target: string,
    onProgress?: ProgressCallback,
  ) {
    const ff = await getFFmpeg();

    const handler = ({ progress }: { progress: number }) => {
      onProgress?.(Math.min(0.99, progress));
    };

    const logs: string[] = [];
    const logHandler = ({ message }: { message: string }) => {
      logs.push(message);
      if (logs.length > 8) logs.shift();
    };

    ff.on("progress", handler);
    ff.on("log", logHandler);
    const outName = "output." + target;

    try {
      await ff.writeFile(inputName, new Uint8Array(buffer));
      const exitCode = await ff.exec([
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        inputName,
        outName,
      ]);
      if (exitCode !== 0) {
        throw new Error(logs.join("\n") || `FFmpeg終了コード: ${exitCode}`);
      }

      const data = await ff.readFile(outName);
      if (!(data instanceof Uint8Array) || data.byteLength === 0) {
        throw new Error("変換後の音声データが空です。");
      }

      const ab = data.slice().buffer;
      return Comlink.transfer(ab, [ab]);
    } catch (err) {
      // FFmpeg rejects with strings; normalize them before crossing Comlink.
      throw new Error(`音声変換に失敗しました: ${errorMessage(err)}`);
    } finally {
      ff.off("progress", handler);
      ff.off("log", logHandler);
      await ff.deleteFile(inputName).catch(() => {});
      await ff.deleteFile(outName).catch(() => {});
    }
  },
};

export type WorkerApi = typeof api;

Comlink.expose(api);

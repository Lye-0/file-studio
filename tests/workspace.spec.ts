import { test, expect, type Page, type Locator } from "@playwright/test";
import { PDFDocument, degrees } from "pdf-lib";
async function pickOption(trigger: Locator, name: string) {
  await trigger.click();
  await trigger.page().getByRole("option", { name, exact: true }).click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
}
async function image(page: Page, name = "sample.png") {
  const url = await page.evaluate((name) => {
    const canvas = document.createElement("canvas");
    canvas.width = 540;
    canvas.height = 360;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#222";
    ctx.fillRect(0, 0, 540, 360);
    ctx.fillStyle = "white";
    ctx.fillRect(60, 45, 410, 260);
    ctx.fillStyle = "#222";
    ctx.font = "24px Arial";
    ctx.fillText("SAMPLE", 100, 100);
    return canvas.toDataURL(name.endsWith(".jpg") ? "image/jpeg" : "image/png");
  }, name);
  return {
    name,
    mimeType: name.endsWith(".jpg") ? "image/jpeg" : "image/png",
    buffer: Buffer.from(url.split(",")[1], "base64"),
  };
}
test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 300));
  });
});
test("convert two files and merge", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".intake-convert")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: "test-results/desktop.png" });
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles([await image(page), await image(page, "b.png")]);
  await page.getByRole("button", { name: "2件を変換" }).click();
  await expect(page.getByText("PDF編集で結合")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".entry")).toHaveCount(0);
  await page.locator(".job-results input").first().uncheck();
  await expect(page.getByText("2件中 1件を出力")).toBeVisible();
  await page.locator(".job-results input").first().check();
  await page.getByText("PDF編集で結合").click();
  await expect(page.locator(".entry")).toHaveCount(0);
  await expect(page.getByText("2ページ", { exact: true })).toBeVisible({
    timeout: 12000,
  });
  await page
    .locator("[data-drop=pdf]")
    .locator(".result-grip")
    .dragTo(page.locator("aside h2"));
  await expect(page.locator(".shelf")).toContainText("edited.pdf");
  await expect(page.locator(".shelf img").last()).toBeVisible();
  await page.locator("[data-drop=pdf] .result-grip").click();
  await expect(page.locator(".flash-note").first()).toContainText("すでに");
  await expect(page.locator(".entry")).toHaveCount(1);
});
test("drag to scanner and save two pages", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("aside input").setInputFiles(await image(page));
  await page
    .locator("aside .grip")
    .dragTo(page.locator("nav [data-drop=scan]"));
  await expect(page.locator(".corner")).toHaveCount(4, { timeout: 10000 });
  await page.locator(".corner").first().press("ArrowRight");
  await page.getByText("補正を確認").click();
  await expect(page.locator(".corrected")).toBeVisible();
  const mode = await page.locator(".scan-mode").boundingBox();
  const settings = await page.locator(".scan-settings").boundingBox();
  const output = await page.locator(".scan .output-actions").boundingBox();
  expect(settings!.y - mode!.y - mode!.height).toBeGreaterThan(12);
  expect(output!.y - settings!.y - settings!.height).toBeGreaterThanOrEqual(12);
  await page.screenshot({
    path: "test-results/scan-review.png",
    fullPage: true,
  });
  await page.locator(".page-options summary").click();
  await page.getByText("複製", { exact: true }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  const saved = page.waitForEvent("download", { timeout: 12000 });
  await page.locator(".scan .download-main").click();
  const fs = await import("node:fs/promises");
  expect(
    (
      await PDFDocument.load(await fs.readFile(await (await saved).path()))
    ).getPageCount(),
  ).toBe(2);
});
test("camera frame and stream cleanup", async ({ page }) => {
  await page.goto("/?tab=scan");
  await page.getByText("カメラを起動").click();
  await expect(page.getByText("写る範囲を広げる")).toHaveCount(0);
  await page.getByRole("button", { name: "撮影", exact: true }).click();
  await expect(page.locator(".corner")).toHaveCount(4);
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.locator(".entry")).toHaveCount(0);
});
test("source PDF rotation is preserved", async ({ page }) => {
  await page.goto("/?tab=pdf");
  const pdf = await PDFDocument.create();
  pdf.addPage().setRotation(degrees(90));
  await page.locator("[data-drop=pdf] input[type=file]").setInputFiles({
    name: "a.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await page.locator(".sheet-preview").first().click();
  await page
    .locator("[data-drop=pdf]")
    .getByRole("button", { name: "右回転" })
    .first()
    .click();
  const saved = page.waitForEvent("download", { timeout: 10000 });
  await page
    .locator("[data-drop=pdf]")
    .getByText("ダウンロード", { exact: false })
    .first()
    .click({ timeout: 5000 });
  const fs = await import("node:fs/promises");
  expect(
    (await PDFDocument.load(await fs.readFile(await (await saved).path())))
      .getPage(0)
      .getRotation().angle,
  ).toBe(180);
});

test("edit, drag result to storage, open via keyboard", async ({ page }) => {
  await page.goto("/?tab=edit");
  await page
    .locator("[data-drop=edit] input[type=file]")
    .setInputFiles(await image(page));
  await pickOption(page.locator("[data-drop=edit]").getByLabel("回転"), "90°");
  await page.locator("[data-drop=edit] .grip").dragTo(page.locator("aside h2"));
  await expect(page.locator(".entry")).toHaveCount(1, { timeout: 10000 });
  await page.getByLabel("選択したファイルの操作").press("Enter");
  await pickOption(page.getByLabel("開く機能"), "スキャン");
  await page.getByText("開く", { exact: true }).press("Enter");
  await expect(page.locator(".corner")).toHaveCount(4);
});
test("ten scans and mobile overflow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/?tab=scan");
  const img = await image(page);
  await page
    .locator(".scan input[type=file]")
    .setInputFiles(
      Array.from({ length: 10 }, (_, i) => ({ ...img, name: i + "-page.png" })),
    );
  await expect(page.locator(".strip img")).toHaveCount(10);
  await expect(page.locator(".entry")).toHaveCount(0);
  await page
    .locator(".scan .result-grip")
    .dragTo(page.locator("nav [data-drop=pdf]"));
  await expect(
    page.locator("[data-drop=pdf]").getByText("10ページ", { exact: true }),
  ).toBeVisible({ timeout: 14000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: "test-results/pdf.png", fullPage: true });
});
test("touch drag on narrow screen and ZIP export", async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await page.goto("/");
  await page.locator("aside input").setInputFiles(await image(page));
  const a = await page.locator("aside .grip").boundingBox();
  const b = await page.locator("nav [data-drop=scan]").boundingBox();
  const client = await page.context().newCDPSession(page);
  for (const [type, p] of [
    ["touchStart", a],
    ["touchMove", b],
    ["touchEnd", null],
  ] as const) {
    await client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: p ? [{ x: p.x + p.width / 2, y: p.y + p.height / 2 }] : [],
    });
  }
  await expect(page.locator(".corner")).toHaveCount(4);
  await page.locator(".page-options summary").click();
  await page.getByText("複製", { exact: true }).click();
  await page.locator(".export-settings summary").click();
  await pickOption(page.locator(".scan").getByLabel("出力"), "PNG");
  const dl = page.waitForEvent("download");
  await page.getByLabel("保存方法を選択").click();
  await page.locator(".scan").getByText("ZIP保存").click();
  expect((await dl).suggestedFilename()).toBe("files.zip");
  await page.close();
});
test("PDF selected pages can be converted to images", async ({ page }) => {
  await page.goto("/");
  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.addPage();
  await page.locator("[data-drop=convert] input[type=file]").setInputFiles({
    name: "x.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await page.getByText("ページを選択", { exact: false }).first().click();
  await page.getByRole("button", { name: "1ページ目" }).click();
  await page.getByRole("button", { name: "決定" }).click();
  await page.getByRole("button", { name: "1件を変換" }).click();
  await expect(page.locator(".job-results")).toContainText("x-2.png");
  await expect(page.locator(".job-results")).not.toContainText("x-1.png");
});

test("live document bounds persist after capture and tracks stop", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d")!;
    const draw = () => {
      ctx.fillStyle = "#222";
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = "#fff";
      ctx.fillRect(128, 72, 388, 322);
    };
    draw();
    navigator.mediaDevices.getUserMedia = async () => {
      document.body.dataset.stream = "live";
      const timer = setInterval(draw, 75);
      const stream = canvas.captureStream(15);
      const track = stream.getVideoTracks()[0];
      const stop = track.stop.bind(track);
      track.stop = () => {
        stop();
        clearInterval(timer);
        document.body.dataset.stream = track.readyState;
      };
      return stream;
    };
  });
  await page.goto("/?tab=scan");
  for (let i = 0; i < 10; i++) {
    await page
      .getByText(i === 0 ? "カメラを起動" : "追加撮影", { exact: true })
      .click();
    const dot = page.locator(".viewfinder i").first();
    await expect(dot).toBeVisible();
    const left = await dot.evaluate((el) => el.style.left);
    expect(parseFloat(left)).toBeCloseTo(20, 0);
    await page.getByRole("button", { name: "撮影", exact: true }).click();
    await expect(page.locator("body")).toHaveAttribute("data-stream", "ended");
    await expect(page.locator(".corner").first()).toHaveAttribute(
      "style",
      new RegExp("left: " + left),
    );
  }
  await expect(page.locator(".strip img")).toHaveCount(10);
});

test("scan output only, camera options, sound and theme", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?tab=scan");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByLabel("ライトモードに切替").click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByLabel("ダークモードに切替").click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByText("カメラを起動").click();
  await expect(page.locator(".shutter")).toBeEnabled();
  await expect(page.locator(".cam-bar button").first()).not.toBeFocused();
  await expect(page.locator(".cam-options")).toHaveCount(0);
  const video = await page.locator(".camera-screen").boundingBox();
  expect(video!.height).toBeGreaterThan(820);
  await page.getByLabel("カメラ設定").click();
  await expect(page.getByRole("switch")).toHaveCount(3);
  await expect(page.locator("video")).toHaveCSS("opacity", "0");
  await expect(page.getByText("写る範囲を広げる")).toHaveCount(0);
  await page.evaluate(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      document.body.dataset.audioStarted = "yes";
      return resume.call(this);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const data = this.buffer?.getChannelData(0);
      const rate = this.buffer?.sampleRate ?? 0;
      const peak = (start: number, end: number) =>
        data
          ?.subarray(Math.round(start * rate), Math.round(end * rate))
          .some((n) => Math.abs(n) > 0.25);
      if (
        data &&
        data.length / rate < 0.45 &&
        peak(0.06, 0.1) &&
        peak(0.14, 0.17) &&
        peak(0.28, 0.33)
      ) {
        this.addEventListener("ended", () => {
          document.body.dataset.played = String(
            Number(document.body.dataset.played || 0) + 1,
          );
        });
      }
      return start.apply(this, args);
    };
  });
  await page.getByRole("switch", { name: "撮影音" }).click();
  expect(
    await page.locator("body").getAttribute("data-audio-started"),
  ).toBeNull();
  await page.screenshot({ path: "test-results/camera.png" });
  await page.locator(".shutter").click();
  await expect(page.locator("body")).toHaveAttribute("data-played", "1");
  await expect(page.locator(".entry")).toHaveCount(0);
  await page.locator(".export-settings summary").click();
  await pickOption(page.locator(".scan").getByLabel("出力"), "PNG");
  const dl = page.waitForEvent("download");
  await page.locator(".scan .download-main").click();
  await dl;
  await expect(page.locator(".entry")).toHaveCount(0);
  await page.locator(".scan .result-grip").click();
  await expect(page.locator(".entry")).toHaveCount(1);
  await expect(page.locator(".entry img")).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: "test-results/night.png", fullPage: true });
});
test("drag a thumbnail and reorder", async ({ page }) => {
  await page.goto("/");
  await page
    .locator("aside input")
    .setInputFiles([await image(page, "a.png"), await image(page, "b.png")]);
  await expect(page.locator(".entry img").first()).toBeVisible();
  await page.locator(".entry .select-file").last().click();
  const a = await page.locator(".entry .grip").first().boundingBox();
  await page.mouse.move(a!.x + 10, a!.y + 15);
  await page.mouse.down();
  await page.mouse.move(a!.x + 12, a!.y + 82, { steps: 10 });
  await expect(page.locator(".drag-copy img")).toBeVisible();
  await page.mouse.up();
  await expect(page.locator(".entry").first()).toContainText("b.png");
  await expect(page.locator(".drag-copy")).toHaveCount(0);
});

test("image previews on each tab and TIFF fallback", async ({ page }) => {
  await page.goto("/");
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles(await image(page));
  await expect(page.locator(".job img")).toBeVisible();
  await pickOption(page.locator(".job .choice"), "TIFF");
  await page.getByRole("button", { name: "1件を変換" }).click();
  await expect(page.locator(".job img")).toHaveCount(2);
  await expect(page.locator(".job img").last()).toBeVisible();
  await expect(page.locator(".entry")).toHaveCount(0);
  await page.locator(".result-grip").click();
  await expect(page.locator(".entry")).toHaveCount(1);
  await expect(page.locator(".entry img").last()).toBeVisible();
  await page
    .locator(".entry .grip")
    .last()
    .dragTo(page.locator("nav [data-drop=edit]"));
  await expect(page.locator("[data-drop=edit] img").last()).toBeVisible();
  await page.locator("nav [data-drop=convert]").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({ path: "test-results/convert.png" });
  await page.setViewportSize({ width: 375, height: 760 });
  await expect(page.locator(".job img").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});

test("PDF pages, dialogs, drop target and slider geometry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 780 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const doc = await PDFDocument.create();
  for (let i = 0; i < 3; i++)
    doc
      .addPage([300 + i * 10, 400])
      .drawText("Document " + (i + 1), { x: 32, y: 320, size: 24 });
  await page.locator("[data-drop=convert] input[type=file]").setInputFiles({
    name: "スキャン.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await expect(page.locator(".source-preview img[src]")).toBeVisible();
  await page
    .locator(".source-preview img")
    .evaluate((el) => (el as HTMLImageElement).decode());
  await page.screenshot({ path: "test-results/flow.png" });
  await page.locator(".page-choice").click();
  await expect(page.locator(".pick-grid img")).toHaveCount(3);
  await page.getByRole("button", { name: "2ページ目" }).click();
  await page.screenshot({ path: "test-results/picker.png" });
  await page.getByText("決定", { exact: true }).click();
  await page.locator("aside input").setInputFiles({
    name: "スキャン.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await page.getByLabel("選択したファイルの操作").click();
  await page.getByText("名前を変更", { exact: true }).click();
  await page.getByLabel("ファイル名", { exact: true }).fill("sample");
  await page.getByText("変更する", { exact: true }).click();
  await expect(page.locator(".entry")).toContainText("sample.pdf");
  const thumb = page.locator(".entry .select-file");
  const filename = page.locator(".entry .file");
  const width = await filename.evaluate((el) => el.clientWidth);
  await thumb.click();
  await expect(thumb).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".file-preview")).toHaveCount(0);
  await thumb.click();
  await expect(thumb.locator(".chosen-badge")).toBeVisible();
  expect(await filename.evaluate((el) => el.clientWidth)).toBe(width);
  expect(
    await filename
      .locator("small")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.screenshot({ path: "test-results/shelf.png" });
  await page.locator(".entry .file").click();
  await expect(page.locator("#preview-name")).toHaveText("sample.pdf");
  await page.getByLabel("次のページ").click();
  await expect(
    page.locator(".file-preview .preview-media img"),
  ).toHaveAttribute("alt", "2ページ目");
  await page.screenshot({ path: "test-results/preview.png" });
  await page.locator(".file-preview").getByLabel("拡大").click();
  expect(
    await page
      .locator(".preview-media")
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true);
  await page.getByLabel("全体を表示").click();
  await page.keyboard.press("Escape");
  const a = await page.locator(".entry .grip").boundingBox(),
    b = await page.locator("nav [data-drop=pdf]").boundingBox();
  await page.mouse.move(a!.x + 10, a!.y + 18);
  await page.mouse.down();
  await page.mouse.move(b!.x + 30, b!.y + 22, { steps: 8 });
  await expect(page.locator("nav [data-receive]")).toBeVisible();
  await page.screenshot({ path: "test-results/drag.png" });
  await page.mouse.up();
  await expect(page.locator(".pdf-tile")).toHaveCount(3);
  await page
    .locator(".page-grip")
    .first()
    .dragTo(page.locator(".pdf-tile").last());
  await page.locator(".sheet-preview").nth(1).click();
  await page.screenshot({
    path: "test-results/pdf-mobile.png",
    fullPage: true,
  });
  const download = page.waitForEvent("download");
  await page
    .locator("[data-drop=pdf]")
    .getByText("ダウンロード", { exact: true })
    .click();
  const fs = await import("node:fs/promises");
  const moved = await PDFDocument.load(
    await fs.readFile(await (await download).path()),
  );
  expect(moved.getPages().map((p) => p.getWidth())).toEqual([310, 320, 300]);
  await page.locator("nav [data-drop=scan]").click();
  await page.locator(".scan input[type=file]").setInputFiles(await image(page));
  await expect(page.locator(".photo img")).toBeVisible();
  await page.locator(".export-settings summary").click();
  await page.locator(".scan-settings .adjust summary").click();
  const paper = page.locator(".export-settings").getByLabel("用紙");
  await paper.scrollIntoViewIfNeeded();
  await page.getByRole("slider", { name: "品質" }).focus();
  const pos = await paper.boundingBox();
  for (const key of ["Home", "End"]) {
    await page.getByRole("slider", { name: "品質" }).press(key);
    expect(await paper.boundingBox()).toEqual(pos);
  }
  const zoom = page.getByRole("slider", { name: "拡大" });
  await zoom.focus();
  const before = await zoom.boundingBox();
  await zoom.press("End");
  expect(await zoom.boundingBox()).toEqual(before);
  await page.screenshot({ path: "test-results/sliders.png", fullPage: true });
});

test("notification overlays, share cancellation and PDF transfer dialog", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {
        throw new DOMException(
          "Abort due to cancellation of share.",
          "AbortError",
        );
      },
    });
  });
  await page.goto("/");
  const doc = await PDFDocument.create();
  doc.addPage();
  doc.addPage();
  await page.locator("aside input").setInputFiles({
    name: "scan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await expect(page.locator(".flash-note")).toHaveCSS("position", "fixed");
  await page.getByLabel("通知を閉じる").click();
  await expect(page.locator(".flash-note")).toHaveCount(0);
  await page.getByLabel("選択したファイルの操作").click();
  await page
    .locator("#file-actions")
    .getByText("共有", { exact: true })
    .click();
  await expect(page.locator(".flash-note")).toHaveCount(0);
  await page
    .locator(".entry .grip")
    .dragTo(page.locator("nav [data-drop=edit]"));
  await expect(
    page.getByRole("dialog", { name: "画像にするページを選択" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "1ページ目" }).click();
  await page.getByText("画像編集で開く", { exact: true }).click();
  await expect(page.locator("[data-drop=edit] img").first()).toBeVisible();
  await expect(page.locator("article [data-drop=edit]")).toContainText(
    "scan-2.png",
  );
});
test("split then drag a page to another PDF", async ({ page }) => {
  await page.goto("/?tab=pdf");
  const doc = await PDFDocument.create();
  for (let i = 0; i < 3; i++) doc.addPage();
  await page.locator("[data-drop=pdf] input[type=file]").setInputFiles({
    name: "split.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await page.locator(".sheet-preview").nth(1).click();
  await page.getByRole("button", { name: "分割" }).click();
  await expect(page.locator(".pdf-grid")).toHaveCount(2);
  await expect(page.getByText(/ページを選んで編集/)).toHaveCount(1);
  const result = page.locator(".pdf-document .result-grip").first();
  await result.dragTo(page.locator(".sheet-preview").first());
  await expect(page.locator(".entry")).toHaveCount(0);
  await result.click();
  await expect(page.locator(".entry")).toHaveCount(1);
  await page.locator(".entry .grip").click();
  await page.locator(".entry .file").click();
  await expect(page.locator(".file-preview .preview-media img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".pdf-grid")).toHaveCount(2);
  await page
    .locator(".pdf-grid")
    .last()
    .locator(".page-grip")
    .first()
    .dragTo(page.locator(".pdf-grid").first().locator(".sheet-preview"));
  await expect(
    page.locator(".pdf-grid").first().locator(".pdf-tile"),
  ).toHaveCount(2);
  await expect(
    page.locator(".pdf-grid").last().locator(".pdf-tile"),
  ).toHaveCount(1);
});

test("consistent intake, output geometry and explicit shelf actions", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {
        document.body.dataset.shared = "yes";
      },
    });
  });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  for (const tab of ["edit", "pdf", "scan", "convert"]) {
    await page.locator("nav [data-drop=" + tab + "]").click();
    await expect(page.locator("article .ripple-grid:visible")).toHaveCount(1);
    await expect(page.locator(".intake-" + tab + " canvas")).toBeVisible();
  }
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles(await image(page));
  await page.getByRole("button", { name: "1件を変換" }).click();
  const bar = page.locator("article .output-actions:visible");
  await expect(bar.locator(".share-output")).toBeVisible();
  await bar.scrollIntoViewIfNeeded();
  await bar.evaluate((el) => {
    const measure = () =>
      (document.body.dataset.sizes =
        (document.body.dataset.sizes || "") +
        ";" +
        Array.from(el.querySelectorAll("button"))
          .map((b) => [b.offsetWidth, b.offsetHeight].join("x"))
          .join(","));
    measure();
    new MutationObserver(measure).observe(el, {
      attributes: true,
      subtree: true,
      childList: true,
    });
  });
  const dl = page.waitForEvent("download");
  await bar.locator(".download-main").click();
  await dl;
  await expect(bar).toHaveAttribute("data-phase", "done");
  const label = await bar.locator(".download-main span").elementHandle();
  await bar.locator(".share-output").click();
  expect(await label!.evaluate((el) => el.isConnected)).toBe(true);
  await expect(page.locator("body")).toHaveAttribute("data-shared", "yes");
  await expect(page.locator(".entry")).toHaveCount(0);
  await bar.locator(".result-grip").click();
  await expect(page.locator(".entry")).toHaveCount(1);
  await bar.locator(".result-grip").click();
  await expect(page.locator(".flash-note").first()).toContainText("すでに");
  await expect(page.locator(".entry")).toHaveCount(1);
  const sizes = (await page.locator("body").getAttribute("data-sizes"))!
    .split(";")
    .filter(Boolean);
  expect(sizes.length).toBeGreaterThan(2);
  expect(new Set(sizes).size).toBe(1);
});

test("first paint stays masked, camera is full size and off makes no sound", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 794 });
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return original(constraints);
    };
    const play = HTMLAudioElement.prototype.play;
    HTMLAudioElement.prototype.play = function () {
      document.body.dataset.unwanted = "true";
      return play.call(this);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      document.body.dataset.unwanted = "true";
      start.apply(this, args);
    };
  });
  await page.goto("/?tab=scan");
  await page.getByText("カメラを起動").click();
  await expect(page.locator(".camera-mask")).toBeVisible();
  expect(await page.locator(".camera-mask").boundingBox()).toMatchObject({
    x: 0,
    y: 0,
    width: 393,
    height: 794,
  });
  await expect(page.locator(".shutter")).toBeEnabled();
  expect(await page.locator(".camera-screen").boundingBox()).toMatchObject({
    x: 0,
    y: 0,
    width: 393,
    height: 794,
  });
  await page.locator(".shutter").click();
  await expect(page.locator(".corner")).toHaveCount(4);
  expect(await page.locator("body").getAttribute("data-unwanted")).toBeNull();
});
test("no automatic additions to shelf on PDF merge or download", async ({
  page,
}) => {
  await page.goto("/?tab=pdf");
  const doc = await PDFDocument.create();
  doc.addPage();
  const source = {
    name: "paper.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  };
  await page.locator("[data-drop=pdf] input[type=file]").setInputFiles(source);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "結合", exact: true }).click();
  await (await chooser).setFiles(source);
  await expect(page.locator(".pdf-tile")).toHaveCount(2);
  await expect(page.locator(".entry")).toHaveCount(0);
  const dl = page.waitForEvent("download");
  await page.locator(".pdf-document .download-main").click();
  await dl;
  await expect(page.locator(".entry")).toHaveCount(0);
});

test("all four output bars stay fixed on a narrow screen during generation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {},
    });
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  for (const tab of ["convert", "edit", "pdf", "scan"]) {
    await page.locator("nav [data-drop=" + tab + "]").click();
    const panel = page.locator("article [data-drop=" + tab + "]");
    await panel
      .locator("input[type=file]")
      .first()
      .setInputFiles(await image(page));
    if (tab === "convert")
      await page.getByRole("button", { name: "1件を変換" }).click();
    const bar = panel.locator(".output-actions").first();
    await expect(bar.locator(".share-output")).toBeVisible();
    await panel.evaluate(async (el) => {
      await Promise.all(el.getAnimations().map((a) => a.finished));
    });
    await bar.scrollIntoViewIfNeeded();
    const handle = bar.locator(".result-grip");
    await expect(handle.locator("svg")).toHaveCount(1);
    await handle.dragTo(bar.locator(".download-main"));
    await expect(panel.locator(".output-actions")).toHaveCount(1);
    await expect(page.locator(".entry")).toHaveCount(0);
    expect(
      await panel
        .locator("img")
        .evaluateAll((images) =>
          images.every((img) => img.getAttribute("draggable") === "false"),
        ),
    ).toBeTruthy();
    const box = await handle.boundingBox();
    const glyph = await handle.locator("svg").boundingBox();
    expect(
      Math.abs(box!.y + box!.height / 2 - glyph!.y - glyph!.height / 2),
    ).toBeLessThan(1);
    expect(
      Math.abs(box!.x + box!.width / 2 - glyph!.x - glyph!.width / 2),
    ).toBeLessThan(1);
    await bar.evaluate((el) => {
      const dimensions = () =>
        Array.from(el.querySelectorAll("button"))
          .map((b) =>
            [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight].join(
              ",",
            ),
          )
          .join(":");
      const sizes = new Set([dimensions()]);
      new MutationObserver(() => {
        sizes.add(dimensions());
        el.setAttribute("data-width-count", String(sizes.size));
        if (sizes.size > 1) console.log(Array.from(sizes).join(";"));
        if (
          el.querySelector(".download-main span")!.scrollWidth >
          el.querySelector(".download-main")!.clientWidth
        )
          el.setAttribute("data-clipped", "yes");
      }).observe(el, {
        attributeFilter: ["data-phase"],
        childList: true,
        subtree: true,
      });
    });
    const dl = page.waitForEvent("download");
    await bar.locator(".download-main").click();
    await dl;
    await expect(bar).toHaveAttribute("data-phase", "done");
    await expect(bar).toHaveAttribute("data-width-count", "1");
    expect(await bar.getAttribute("data-clipped")).toBeNull();
    await expect(page.locator(".entry")).toHaveCount(0);
  }
});
test("visual intake with reduced motion and both themes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.setViewportSize({ width: 393, height: 780 });
  await page.goto("/");
  for (const tab of ["convert", "edit", "pdf", "scan"]) {
    await page.locator("nav [data-drop=" + tab + "]").click();
    const intake = page.locator(".intake-" + tab);
    await expect(intake).toBeVisible();
    await expect
      .poll(() =>
        intake
          .locator("canvas")
          .evaluate((el) => (el as HTMLCanvasElement).width),
      )
      .toBeGreaterThan(200);
    const read = () =>
      intake
        .locator("canvas")
        .evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    const before = await read();
    await intake.hover();
    expect(await read()).toEqual(before);
    if (tab === "pdf") await page.getByLabel("ライトモードに切替").click();
    await page.screenshot({ path: "test-results/intake-" + tab + ".png" });
  }
});

test("PDF preview jumps through a long thumbnail strip", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 794 });
  await page.goto("/");
  const doc = await PDFDocument.create();
  for (let i = 0; i < 40; i++) doc.addPage().drawText("Page " + (i + 1));
  await page.locator("aside input").setInputFiles({
    name: "資料.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await page.locator(".entry .file").click();
  const strip = page.locator(".pdf-filmstrip");
  await expect(strip.locator("button")).toHaveCount(40);
  await expect(strip.locator("img").first()).toHaveAttribute("src", /^data:/);
  await expect(strip.locator("img").last()).not.toHaveAttribute(
    "src",
    /^data:/,
  );
  await strip.locator("button").nth(36).click();
  await expect(page.locator(".preview-media img")).toHaveAttribute(
    "alt",
    "37ページ目",
  );
  await page.getByLabel("次のページ").click();
  await expect(strip.locator("[aria-current=page]")).toHaveText("38");
  await expect(strip.locator("[aria-current=page] img")).toHaveAttribute(
    "src",
    /^data:/,
  );
  await expect(page.locator(".preview-media img")).toHaveAttribute(
    "alt",
    "38ページ目",
  );
  await page.screenshot({ path: "test-results/long-pdf.png" });
});
test("scan settings clamp the viewport on close", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 650 });
  await page.goto("/?tab=scan");
  await page.locator(".scan input[type=file]").setInputFiles(await image(page));
  await page.getByText("補正を確認").click();
  await expect(page.locator(".corrected")).toBeVisible();
  const settings = page.locator(".scan-settings .export-settings summary");
  await settings.click();
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  await settings.click();
  await expect(page.locator(".scan .export-settings")).not.toHaveAttribute(
    "open",
    "",
  );
  expect(
    await page.evaluate(
      () =>
        scrollY +
        document.documentElement.clientHeight -
        document.documentElement.scrollHeight,
    ),
  ).toBeLessThanOrEqual(1);
  await expect(page.locator(".scan .download-main")).toBeInViewport();
});

test("scan review follows live edits, quality and PDF layout without resizing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 740 });
  await page.goto("/?tab=scan");
  await page.locator(".scan input[type=file]").setInputFiles(await image(page));
  const review = page.locator(".corrected");
  const canvas = review.locator("canvas");
  const ready = async () => {
    await expect(review).toHaveAttribute("aria-busy", "false");
    await expect(canvas).toBeVisible();
    const box = await review.boundingBox();
    const imageBox = await canvas.boundingBox();
    const settings = await page.locator(".scan-settings").boundingBox();
    expect(imageBox!.x).toBeGreaterThanOrEqual(box!.x);
    expect(imageBox!.y).toBeGreaterThanOrEqual(box!.y);
    expect(imageBox!.x + imageBox!.width).toBeLessThanOrEqual(
      box!.x + box!.width + 0.5,
    );
    expect(imageBox!.y + imageBox!.height).toBeLessThanOrEqual(
      box!.y + box!.height + 0.5,
    );
    expect(imageBox!.y + imageBox!.height).toBeLessThan(settings!.y);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(page.viewportSize()!.width);
    await expect(canvas).toHaveCSS("object-fit", "contain");
    await expect(page.getByText("補正を確認")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  };
  await page.getByText("補正を確認").click();
  await ready();
  const height = await review.evaluate((el) => el.clientHeight);
  await page.setViewportSize({ width: 393, height: 830 });
  expect(await review.evaluate((el) => el.clientHeight)).toBe(height);
  await page.locator(".adjust summary").click();
  await page.getByText("全範囲", { exact: true }).click();
  await ready();
  const ratio = () =>
    canvas.evaluate((el: HTMLCanvasElement) => el.width / el.height);
  const pixels = () =>
    canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL().slice(-3000));
  expect(await ratio()).toBeGreaterThan(1);
  await page.locator(".adjust").getByText("右回転").click();
  await ready();
  expect(await ratio()).toBeLessThan(1);
  await pickOption(page.locator(".adjust").getByLabel("比率"), "正方形");
  await ready();
  expect(await ratio()).toBeCloseTo(1);
  await pickOption(
    page.locator(".adjust").getByRole("combobox", { name: "色" }),
    "白黒",
  );
  await ready();
  await page.locator(".export-settings summary").click();
  const high = await pixels();
  await page.getByRole("slider", { name: "品質" }).press("Home");
  await ready();
  expect(await pixels()).not.toBe(high);
  await pickOption(page.locator(".export-settings").getByLabel("用紙"), "A4");
  await pickOption(page.locator(".export-settings").getByLabel("向き"), "横");
  await ready();
  expect(await ratio()).toBeCloseTo(842 / 595);
  expect(await review.evaluate((el) => el.clientHeight)).toBe(height);
  await review.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/review-live.png" });
  for (const [width, height] of [
    [320, 640],
    [844, 390],
    [393, 794],
  ]) {
    await page.setViewportSize({ width, height });
    await ready();
  }
});

test("scan JPEG preview and PDF export without vips", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 790 });
  await page.goto("/?tab=scan");
  await page.route("**/vips/**", (r) => r.abort());
  await page
    .locator(".scan input[type=file]")
    .setInputFiles(
      process.env.SCAN_FIXTURE || (await image(page, "photo.jpg")),
    );
  await page.getByText("補正を確認").click();
  const review = page.locator(".corrected");
  await expect(review).toHaveAttribute("aria-busy", "false", {
    timeout: 15000,
  });
  await expect(review.locator("canvas")).toBeVisible({ timeout: 1500 });
  await review.screenshot({ path: "test-results/scan-jpeg.png" });
  await page.locator(".adjust summary").click();
  await page.locator(".adjust").getByText("右回転").click();
  await expect(review).toHaveAttribute("aria-busy", "false", {
    timeout: 15000,
  });
  await expect(review.locator("canvas")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.locator(".scan .download-main").click();
  const fs = await import("node:fs/promises");
  const doc = await PDFDocument.load(
    await fs.readFile(await (await download).path()),
  );
  expect(doc.getPageCount()).toBe(1);
});

test("scan falls back to corrected image when preview canvas is unavailable", async ({
  page,
}) => {
  await page.goto("/?tab=scan");
  await page.locator(".scan input[type=file]").setInputFiles(await image(page));
  await expect(page.locator(".corner")).toHaveCount(4);
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (this: HTMLCanvasElement, ...args: unknown[]) {
        return this.closest(".corrected")
          ? null
          : Reflect.apply(original, this, args);
      },
    });
  });
  await page.getByText("補正を確認").click();
  const fallback = page.locator(".corrected img");
  await expect(fallback).toBeVisible();
  await expect
    .poll(() => fallback.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test("iPhone playback path plays the WAV only on capture", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS like Mac OS X)",
    });
    const play = HTMLAudioElement.prototype.play;
    HTMLAudioElement.prototype.play = function () {
      document.body.dataset.audioStarted = "yes";
      const result = play.call(this);
      this.addEventListener(
        "ended",
        async () => {
          const wav = await (await fetch(this.src)).arrayBuffer();
          const samples = new Int16Array(wav, 44);
          if (
            !this.muted &&
            this.volume > 0 &&
            samples.some((n) => Math.abs(n) > 8000)
          ) {
            document.body.dataset.wav = String(
              Number(document.body.dataset.wav || 0) + 1,
            );
          }
        },
        { once: true },
      );
      return result;
    };
  });
  await page.goto("/?tab=scan");
  await page.getByText("カメラを起動").click();
  await expect(page.locator(".shutter")).toBeEnabled();
  await page.getByLabel("カメラ設定").click();
  await page.getByRole("switch", { name: "撮影音" }).click();
  expect(
    await page.locator("body").getAttribute("data-audio-started"),
  ).toBeNull();
  await page.locator(".shutter").click();
  await expect(page.locator("body")).toHaveAttribute("data-wav", "1");
  await expect(page.locator(".corner")).toHaveCount(4);
});

test("custom dropdown keyboard, dismissal and narrow layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?tab=scan");
  await page.locator(".scan input[type=file]").setInputFiles(await image(page));
  await page.locator(".export-settings summary").click();
  const paper = page.getByRole("combobox", { name: "用紙" });
  await paper.click();
  const menu = page.getByRole("listbox");
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(640);
  await page.screenshot({
    path: "test-results/choices.png",
    animations: "disabled",
  });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(paper).toHaveText("A4");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await paper.press("Enter");
  await page.keyboard.press("End");
  await page.screenshot({
    path: "test-results/choices-dark.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(paper).toHaveText("A4");
  await expect(menu).toHaveCount(0);
  await paper.click();
  await page.mouse.click(5, 6);
  await expect(menu).toHaveCount(0);
});

test.describe("PWA", () => {
  test.use({ serviceWorkers: "allow" });
  test("installed app loads scan and converts images offline", async ({
    page,
    context,
  }) => {
    test.skip(!process.env.TEST_BUILD, "production service worker");
    await page.goto("/");
    const link = await page.locator("link[rel=manifest]").getAttribute("href");
    const manifest = await (await page.request.get(link!)).json();
    expect(manifest.display).toBe("standalone");
    for (const icon of manifest.icons)
      expect((await page.request.get(icon.src)).ok()).toBeTruthy();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.goto("/?tab=scan");
    await expect(page.locator(".intake-scan")).toBeVisible();
    await page
      .locator(".scan input[type=file]")
      .setInputFiles(await image(page));
    await page.getByText("補正を確認").click();
    await expect(page.locator(".corrected")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await page.locator("nav [data-drop=convert]").click();
    await page
      .locator("[data-drop=convert] input[type=file]")
      .setInputFiles(await image(page));
    await page.getByText("1件を変換").click();
    await expect(
      page.locator("[data-drop=convert] .download-main"),
    ).toBeVisible();
  });
});
test("drag a selection, cancel, reorder and send the group", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator("aside input")
    .setInputFiles(
      await Promise.all(
        ["a", "b", "c", "d"].map((n) => image(page, n + ".png")),
      ),
    );
  const rows = page.locator(".shelf .entry");
  await rows.nth(1).locator(".select-file").click();
  await rows.nth(3).locator(".select-file").click();
  const grip = rows.first().locator(".grip");
  await grip.hover();
  await page.mouse.down();
  await page.locator("nav [data-drop=pdf]").hover();
  await expect(page.locator("nav [data-drop=pdf]")).toHaveAttribute(
    "data-receive",
    "true",
  );
  await expect(page.locator(".drag-stack")).toHaveText("2件");
  const badge = page.locator(".drag-stack strong");
  await expect(badge).toHaveCSS("background-color", "rgb(40, 97, 191)");
  await expect
    .poll(() =>
      badge.evaluate((node) => getComputedStyle(node, "::before").content),
    )
    .toBe('"+"');
  await page.mouse.move(2, 2);
  await expect(page.locator(".drag-stack")).not.toHaveAttribute(
    "data-can-drop",
  );
  await expect
    .poll(() =>
      badge.evaluate((node) => getComputedStyle(node, "::before").content),
    )
    .toBe("none");
  await page.locator("nav [data-drop=pdf]").hover();
  await expect
    .poll(() =>
      badge.evaluate((node) => getComputedStyle(node, "::before").content),
    )
    .toBe('"+"');
  await expect(page.locator(".drag-stack .thumb")).toHaveCount(2);
  await page.locator(".drag-stack").evaluate(async (node) => {
    await Promise.all(
      node.getAnimations({ subtree: true }).map((a) => a.finished),
    );
  });
  const angles = await page
    .locator(".drag-stack .thumb")
    .evaluateAll((tiles) =>
      tiles.map((tile) => new DOMMatrix(getComputedStyle(tile).transform).b),
    );
  expect(angles[0] * angles[1]).toBeLessThan(0);
  const nav = await page.locator("nav").boundingBox();
  const bundle = await page.locator(".drag-stack").boundingBox();
  expect(bundle!.y).toBeGreaterThan(nav!.y + nav!.height);
  await page.screenshot({
    path: "test-results/multi-drag.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".drag-copy")).toHaveCount(0);
  await expect(rows.first()).toBeVisible();
  await grip.dragTo(rows.last());
  await expect(rows.locator("b")).toHaveText([
    "b.png",
    "d.png",
    "a.png",
    "c.png",
  ]);
  await rows
    .last()
    .locator(".grip")
    .dragTo(page.locator("nav [data-drop=pdf]"));
  await expect(page.locator(".pdf-tile")).toHaveCount(2);
});

test("touch carries all selected shelf files on mobile", async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 393, height: 790 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  await page.goto("/");
  const input = await image(page);
  await page
    .locator("aside input")
    .setInputFiles(
      Array.from({ length: 4 }, (_, i) => ({ ...input, name: i + ".png" })),
    );
  const a = await page.locator(".shelf .grip").first().boundingBox();
  const b = await page.locator("nav [data-drop=scan]").boundingBox();
  const client = await page.context().newCDPSession(page);
  for (const [type, p] of [
    ["touchStart", a],
    ["touchMove", b],
  ] as const) {
    await client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: [{ x: p!.x + p!.width / 2, y: p!.y + p!.height / 2 }],
    });
  }
  await expect(page.locator(".drag-stack")).toHaveText("4件");
  await expect(page.locator(".drag-stack .thumb")).toHaveCount(3);
  await page.screenshot({
    path: "test-results/multi-touch.png",
    animations: "disabled",
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.locator(".scan [data-page]")).toHaveCount(4);
  await page.close();
});

test("shelf action picker, drag highlights and native image drag guard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 820 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page
    .locator("aside input")
    .setInputFiles([await image(page), await image(page, "other.png")]);
  await page.getByLabel("選択したファイルの操作").click();
  await page.locator("#file-actions").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  const picker = page.getByLabel("開く機能");
  const open = page.getByText("開く", { exact: true });
  const box = await picker.boundingBox(),
    arrow = await picker.locator("svg").boundingBox(),
    button = await open.boundingBox();
  expect(Math.abs(box!.y - button!.y)).toBeLessThan(1);
  expect(arrow!.x).toBeGreaterThan(box!.x + box!.width - 40);
  await page.screenshot({
    path: "test-results/actions-mobile.png",
    animations: "disabled",
  });
  await open.click();
  await expect(page.locator(".job")).toHaveCount(2);
  const img = page.locator(".source-preview img").first();
  await expect(img).toBeVisible();
  expect(
    await img.evaluate((node) =>
      node.dispatchEvent(
        new DragEvent("dragstart", { bubbles: true, cancelable: true }),
      ),
    ),
  ).toBe(false);
  await img.dragTo(page.locator(".job").last());
  await expect(page.locator(".job")).toHaveCount(2);
  await page.evaluate(() => scrollTo(0, 0));
  const grip = page.locator(".shelf .grip").first();
  await grip.hover();
  await page.mouse.down();
  await page.mouse.move(170, 465, { steps: 6 });
  await expect(page.locator("article [data-receive]")).toBeVisible();
  await page.screenshot({
    path: "test-results/drop-panel.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator("[data-receive]")).toHaveCount(0);
  const payload = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["sample"], "example.png", { type: "image/png" }));
    return data;
  });
  await page
    .locator("aside")
    .dispatchEvent("dragover", { dataTransfer: payload });
  await expect(page.locator("aside")).toHaveAttribute("data-receive", "true");
  await page
    .locator("aside")
    .dispatchEvent("dragleave", { dataTransfer: payload });
  await expect(page.locator("[data-receive]")).toHaveCount(0);
});

test("touch drag scrolls shelf and page, then uses the current drop target", async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 393, height: 700 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: "block",
  });
  await page.goto("/");
  const input = await image(page);
  const files = (prefix: string) =>
    Array.from({ length: 6 }, (_, i) => ({
      ...input,
      name: prefix + i + ".png",
    }));
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles(files("job"));
  await page.locator("aside input").setInputFiles(files("item"));
  const client = await page.context().newCDPSession(page);
  const touch = (
    x: number,
    y: number,
    type: "touchStart" | "touchMove" = "touchMove",
  ) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y }] });
  const shelf = page.locator(".shelf");
  const grip = await shelf.locator(".grip").first().boundingBox();
  const rect = await shelf.boundingBox();
  await touch(grip!.x + 10, grip!.y + 15, "touchStart");
  await touch(rect!.x + rect!.width - 3, grip!.y + 15);
  await expect
    .poll(() => shelf.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(90);
  await touch(190, 694);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(400);
  await touch(190, 350);
  await expect(page.locator("article [data-receive]")).toBeVisible();
  const top = await page.evaluate(() => scrollY);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await page.evaluate(() => scrollY)).toBe(top);
  const header = await page.locator("header").boundingBox();
  await touch(190, header!.y + header!.height + 5);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(120);
  await touch(190, 550);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.locator(".job")).toHaveCount(12);
  await expect(page.locator(".drag-copy")).toHaveCount(0);
  await page.close();
});
test("PDF edge scroll stops on cancel", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 700 });
  await page.goto("/?tab=pdf");
  const doc = await PDFDocument.create();
  for (let i = 0; i < 12; i++) doc.addPage();
  await page.locator("[data-drop=pdf] input[type=file]").setInputFiles({
    name: "pages.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await page.locator(".page-grip").first().hover();
  const initial = await page.evaluate(() => scrollY);
  await page.mouse.down();
  await page.mouse.move(160, 697);
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeGreaterThan(initial + 180);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".floating-page")).toHaveCount(0);
  const end = await page.evaluate(() => scrollY);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await page.evaluate(() => scrollY)).toBe(end);
});

// Chromium normally clamps immediately. Model the stale scroll offset seen
// on mobile Safari so a missing application correction fails this test.
async function holdBottom(page: Page) {
  await page.evaluate(async () => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    const root = document.documentElement;
    window.scrollTo(0, root.scrollHeight);
    const before = window.scrollY;
    if (!before) throw Error("Expected a scrollable workspace");
    const original = Object.getOwnPropertyDescriptor(window, "scrollY")!;
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      get: () => before,
    });
    const scroll = window.scrollTo.bind(window);
    window.scrollTo = ((options: ScrollToOptions) => {
      if (
        options.behavior === "instant" &&
        options.top === root.scrollHeight - root.clientHeight &&
        options.top < before
      ) {
        Object.defineProperty(window, "scrollY", original);
        window.scrollTo = scroll;
        document.body.dataset.clamped = "yes";
      }
      scroll(options);
    }) as typeof window.scrollTo;
  });
}
async function checkBottom(page: Page) {
  await expect(page.locator("body")).toHaveAttribute("data-clamped", "yes");
  const remaining = await page.evaluate(
    () =>
      document.documentElement.scrollHeight -
      document.documentElement.clientHeight -
      window.scrollY,
  );
  expect(Math.abs(remaining)).toBeLessThanOrEqual(1);
}
test("joining the last split PDF back into the first clamps the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 844 });
  await page.goto("/?tab=pdf");
  const doc = await PDFDocument.create();
  doc.addPage();
  doc.addPage();
  await page.locator("[data-drop=pdf] input[type=file]").setInputFiles({
    name: "merge.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await page.locator(".sheet-preview").last().click();
  await page.getByText("分割", { exact: true }).click();
  await expect(page.locator(".pdf-document")).toHaveCount(2);
  await holdBottom(page);
  await page
    .locator(".page-grip")
    .last()
    .dragTo(page.locator(".sheet-preview").first());
  await expect(page.locator(".pdf-document")).toHaveCount(1);
  await expect(page.locator(".pdf-tile")).toHaveCount(2);
  await checkBottom(page);
});
for (const tab of ["convert", "edit", "scan"]) {
  test(
    tab + " clamps a stale scroll offset when content shrinks",
    async ({ page }) => {
      await page.setViewportSize({ width: 393, height: 650 });
      await page.goto("/?tab=" + tab);
      const panel = page.locator("article [data-drop=" + tab + "]");
      const file = await image(page);
      await panel
        .locator("input[type=file]")
        .first()
        .setInputFiles(
          tab === "convert"
            ? [
                file,
                { ...file, name: "second.png" },
                { ...file, name: "third.png" },
              ]
            : file,
        );
      if (tab === "edit")
        await panel.getByText("px指定", { exact: true }).click();
      if (tab === "scan")
        await panel.locator(".export-settings summary").click();
      const control =
        tab === "convert"
          ? panel.getByLabel("変換一覧から外す").last()
          : tab === "edit"
            ? panel.getByRole("button", { name: "%", exact: true })
            : panel.locator(".export-settings summary");
      await control.waitFor();
      await holdBottom(page);
      await control.evaluate((el) => (el as HTMLElement).click());
      await checkBottom(page);
    },
  );
}

test("removing a conversion below the viewport preserves a valid position", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 650 });
  await page.goto("/");
  const source = await image(page);
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles(
      Array.from({ length: 6 }, (_, i) => ({ ...source, name: i + ".png" })),
    );
  await expect(page.locator(".job")).toHaveCount(6);
  await page.evaluate(() => window.scrollTo(0, 250));
  await page
    .getByLabel("変換一覧から外す")
    .last()
    .evaluate((el) => (el as HTMLElement).click());
  await expect(page.locator(".job")).toHaveCount(5);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(250);
});

test("image conversion recovers after the WASM download fails", async ({
  page,
}) => {
  let blocked = true;
  await page.route("**/vips/*.wasm", (route) =>
    blocked ? route.abort() : route.continue(),
  );
  await page.goto("/");
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles(await image(page));
  await page.getByRole("button", { name: "1件を変換" }).click();
  await expect(page.getByRole("button", { name: "再試行" })).toBeVisible();
  blocked = false;
  await page.getByRole("button", { name: "再試行" }).click();
  await expect(page.locator("[data-drop=convert] .download-main")).toBeVisible({
    timeout: 15000,
  });
});
test("large PDF pages have bounded image dimensions and release canvas on error", async ({
  page,
}) => {
  await page.goto("/");
  const doc = await PDFDocument.create();
  doc.addPage([20000, 10000]).drawText("LARGE");
  const upload = {
    name: "large.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  };
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles(upload);
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      if (this.width > 2000 && !document.body.dataset.failedOnce) {
        document.body.dataset.failedOnce = "yes";
        (
          window as unknown as { failedCanvas: HTMLCanvasElement }
        ).failedCanvas = this;
        callback(null);
      } else original.call(this, callback, ...args);
    };
  });
  await page.getByRole("button", { name: "1件を変換" }).click();
  await expect(page.getByRole("button", { name: "再試行" })).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { failedCanvas: HTMLCanvasElement }).failedCanvas
          .width,
    ),
  ).toBe(0);
  await page.getByRole("button", { name: "再試行" }).click();
  await expect(
    page.locator("[data-drop=convert] .download-main"),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.locator("[data-drop=convert] .download-main").click();
  const fs = await import("node:fs/promises");
  const png = await fs.readFile(await (await download).path());
  expect(png.readUInt32BE(16)).toBe(4096);
  expect(png.readUInt32BE(20)).toBe(2048);
});

test("audio conversion loads native FFmpeg modules and produces FLAC", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles("public/shutter.wav");
  await pickOption(
    page.getByRole("combobox", { name: "shutter.wav 出力形式", exact: true }),
    "FLAC",
  );
  await page.getByRole("button", { name: "1件を変換" }).click();
  await expect(page.locator("[data-drop=convert] .download-main")).toBeVisible({
    timeout: 45000,
  });
  const download = page.waitForEvent("download");
  await page.locator("[data-drop=convert] .download-main").click();
  const fs = await import("node:fs/promises");
  const bytes = await fs.readFile(await (await download).path());
  expect(bytes.subarray(0, 4).toString()).toBe("fLaC");
});

test("intake keeps file selection across the full drop area", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 844 });
  for (const tab of ["convert", "edit", "pdf", "scan"]) {
    await page.goto("/?tab=" + tab);
    await page.locator(".intake-" + tab).scrollIntoViewIfNeeded();
    const labels = {
      convert: "ファイルを選択",
      edit: "画像を選択",
      pdf: "PDF・画像を選択",
      scan: "写真を選択",
    };
    const keyboardChooser = page.waitForEvent("filechooser");
    await page
      .locator(".intake-" + tab)
      .getByRole("button", {
        name: labels[tab as keyof typeof labels],
        exact: true,
      })
      .press("Enter");
    await (await keyboardChooser).setFiles([]);
    const box = await page.locator(".intake-" + tab).boundingBox();
    for (const position of [
      { x: 12, y: 12 },
      { x: box!.width - 12, y: box!.height / 2 },
      { x: box!.width - 12, y: box!.height - 12 },
    ]) {
      const chooser = page.waitForEvent("filechooser");
      await page.locator(".intake-" + tab).click({ position });
      await (await chooser).setFiles([]);
    }
    const chooser = page.waitForEvent("filechooser");
    await page
      .locator(".intake-" + tab)
      .click({ position: { x: box!.width / 2, y: box!.height / 2 } });
    await (await chooser).setFiles(await image(page));
    await expect(page.locator(".intake-" + tab)).toHaveCount(0);
  }
});

test("camera locks page scrolling and restores the previous page position", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 844 });
  await page.goto("/?tab=scan");
  await page.evaluate(() => {
    document.querySelector<HTMLElement>(".desk")!.style.minHeight = "1900px";
    document.body.style.position = "relative";
    document.body.style.overflow = "auto";
    document.documentElement.style.overflow = "auto";
    window.scrollTo(0, 250);
  });
  const before = await page.evaluate(() => ({
    y: scrollY,
    body: document.body.getAttribute("style"),
    root: document.documentElement.getAttribute("style"),
  }));
  expect(before.y).toBe(250);
  await page.getByText("カメラを起動").evaluate((el) =>
    el.addEventListener(
      "click",
      () => {
        document.body.dataset.cameraReturnY = String(scrollY);
      },
      { capture: true, once: true },
    ),
  );
  await page.getByText("カメラを起動").click();
  const returnY = await page.evaluate(() =>
    Number(document.body.dataset.cameraReturnY),
  );
  await expect(page.locator(".shutter")).toBeEnabled();
  await expect(page.locator("body")).toHaveCSS("position", "fixed");
  const controls = [".cam-bar", ".shutter"];
  const boxes = await Promise.all(
    controls.map((s) => page.locator(s).boundingBox()),
  );
  await page.mouse.move(190, 400);
  await page.mouse.wheel(0, 450);
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 190, y: 500 }],
  });
  for (let y = 480; y >= 280; y -= 20)
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 190, y }],
    });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await client.detach();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(
    await Promise.all(controls.map((s) => page.locator(s).boundingBox())),
  ).toEqual(boxes);
  await page.getByLabel("カメラ設定").click();
  // A short landscape screen must allow the settings panel itself to scroll.
  await page.setViewportSize({ width: 844, height: 300 });
  const panel = page.locator(".cam-options");
  await expect
    .poll(() => panel.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBeGreaterThan(0);
  await panel.hover();
  await page.mouse.wheel(0, 75);
  await expect
    .poll(() => panel.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.setViewportSize({ width: 393, height: 844 });
  await page.getByRole("button", { name: "閉じる", exact: true }).click();
  await expect(page.locator(".camera")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(returnY);
  expect(
    await page.evaluate(() => ({
      body: document.body.getAttribute("style"),
      root: document.documentElement.getAttribute("style"),
    })),
  ).toEqual({ body: before.body, root: before.root });
});

test("camera controls fit the visible viewport from the first frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 844 });
  await page.addInitScript(() => {
    const vv = window.visualViewport!;
    let height = 785.75,
      top = 0;
    Object.defineProperties(vv, {
      height: { configurable: true, get: () => height },
      offsetTop: { configurable: true, get: () => top },
    });
    (
      window as unknown as {
        resizeCameraViewport: (h: number, t: number) => void;
      }
    ).resizeCameraViewport = (h, t) => {
      height = h;
      top = t;
      vv.dispatchEvent(new Event("resize"));
      vv.dispatchEvent(new Event("scroll"));
    };
  });
  await page.goto("/?tab=scan");
  await page.getByText("カメラを起動").click();
  const camera = page.locator(".camera");
  expect(await camera.boundingBox()).toMatchObject({
    x: 0,
    y: 0,
    width: 393,
    height: 785,
  });
  const check = async () => {
    const frame = (await camera.boundingBox())!;
    for (const selector of [".cam-bar button", ".shutter"]) {
      for (const control of await page.locator(selector).all()) {
        const box = (await control.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(frame.y);
        expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
      }
    }
  };
  await check();
  const before = await page.locator(".shutter").boundingBox();
  await expect(page.locator(".shutter")).toBeEnabled();
  expect(await page.locator(".shutter").boundingBox()).toEqual(before);
  await page.evaluate(() =>
    (
      window as unknown as {
        resizeCameraViewport: (h: number, t: number) => void;
      }
    ).resizeCameraViewport(704.75, 1.25),
  );
  expect(await camera.boundingBox()).toMatchObject({ y: 1.25, height: 704 });
  await check();
  await page.getByRole("button", { name: "閉じる", exact: true }).click();
  await page.getByText("カメラを起動").click();
  expect(await camera.boundingBox()).toMatchObject({ y: 1.25, height: 704 });
  await check();
  await page.getByRole("button", { name: "閉じる", exact: true }).click();
});

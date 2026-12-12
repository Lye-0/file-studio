import { test, expect, type Page } from "@playwright/test";
import { PDFDocument, degrees } from "pdf-lib";
async function image(page: Page, name = "sample.png") {
  const url = await page.evaluate(() => {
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
    return canvas.toDataURL();
  });
  return {
    name,
    mimeType: "image/png",
    buffer: Buffer.from(url.split(",")[1], "base64"),
  };
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 300));
  });
});
test("convert two files and merge", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".drop-area")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: "test-results/desktop.png" });
  await page
    .locator("[data-drop=convert] input[type=file]")
    .setInputFiles([await image(page), await image(page, "b.png")]);
  await page.getByRole("button", { name: "2件を変換" }).click();
  await expect(page.getByText("PDF編集で結合")).toBeVisible({ timeout: 20000 });
  await page.getByText("PDF編集で結合").click();
  await expect(page.getByText("2ページ", { exact: true })).toBeVisible({
    timeout: 12000,
  });
  await page
    .locator("[data-drop=pdf]")
    .locator(".result-grip")
    .dragTo(page.locator("aside h2"));
  await expect(page.locator(".shelf")).toContainText("edited.pdf");
  await expect(page.locator(".shelf img").last()).toBeVisible();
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
  await page.locator(".page-options summary").click();
  await page.getByText("複製", { exact: true }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  const saved = page.waitForEvent("download", { timeout: 12000 });
  await page.getByText("1つのPDFに保存").click();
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
  await page.locator("[draggable=true]").first().click();
  await page
    .locator("[data-drop=pdf]")
    .getByText("右回転", { exact: false })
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
  await page.locator("[data-drop=edit]").getByLabel("回転").selectOption("90");
  await page.locator("[data-drop=edit] .grip").dragTo(page.locator("aside h2"));
  await expect(page.locator(".entry")).toHaveCount(2, { timeout: 10000 });
  await page.getByLabel("選択したファイルの操作").press("Enter");
  await page.getByLabel("開く機能").selectOption("scan");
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
  await page.locator(".scan").getByLabel("出力").selectOption("png");
  const dl = page.waitForEvent("download");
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
  await page.getByPlaceholder("すべて（例 1,3）").fill("2");
  await page.getByRole("button", { name: "1件を変換" }).click();
  await expect(page.locator(".shelf")).toContainText("x-2.png");
  await expect(page.locator(".shelf")).not.toContainText("x-1.png");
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
  await page.getByLabel("ダークモードに切替").click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByText("カメラを起動").click();
  await expect(page.locator(".shutter")).toBeEnabled();
  await expect(page.locator(".cam-options")).toHaveCount(0);
  const video = await page.locator("video").boundingBox();
  expect(video!.height).toBeGreaterThan(820);
  await page.getByLabel("カメラ設定").click();
  await expect(page.getByRole("switch")).toHaveCount(4);
  await page.evaluate(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = async function () {
      await play.call(this);
      if (this instanceof HTMLAudioElement)
        this.onended = () => {
          document.body.dataset.played = String(
            Number(document.body.dataset.played || 0) + 1,
          );
        };
    };
  });
  await page.getByRole("switch", { name: "画角全体を表示" }).click();
  await expect
    .poll(async () => (await page.locator("video").boundingBox())!.height)
    .toBeLessThan(500);
  await page.getByRole("switch", { name: "画角全体を表示" }).click();
  await page.getByRole("switch", { name: "撮影音" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-played", "1");
  await page.screenshot({ path: "test-results/camera.png" });
  await page.locator(".shutter").click();
  await expect(page.locator("body")).toHaveAttribute("data-played", "2");
  await expect(page.locator(".entry")).toHaveCount(0);
  await page.locator(".scan").getByLabel("出力").selectOption("png");
  await page.getByText("画像を保存", { exact: true }).click();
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
  await page.locator(".job select").selectOption("tiff");
  await page.getByRole("button", { name: "1件を変換" }).click();
  await expect(page.locator(".job img")).toHaveCount(2);
  await expect(page.locator(".job img").last()).toBeVisible();
  await expect(page.locator(".entry")).toHaveCount(2);
  await expect(page.locator(".entry img").last()).toBeVisible();
  await page
    .locator(".entry .grip")
    .last()
    .dragTo(page.locator("nav [data-drop=edit]"));
  await expect(page.locator("[data-drop=edit] img").last()).toBeVisible();
  await page.locator("nav [data-drop=convert]").click();
  await page.getByLabel("ダークモードに切替").click();
  await page.screenshot({ path: "test-results/convert.png" });
  await page.setViewportSize({ width: 375, height: 760 });
  await expect(page.locator(".job img").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});

import Choice from "./Choice";
import { closeAccordion } from "./accordion";
import Intake from "./Intake";
import {
  useCallback,
  useEffect,
  useState,
  useRef,
  useContext,
  useImperativeHandle,
  type Ref,
} from "react";
import {
  Camera as CameraIcon,
  Images,
  GripVertical,
  Scan,
  ScanLine,
} from "lucide-react";
import { wrap, transfer, type Remote } from "comlink";
import type { ScannerApi } from "@/workers/scanner.worker";
import { frame, type Quad } from "@/lib/scanner/geometry";
import OutputActions from "./OutputActions";
import { Transfer, type Receiver } from "./Transfer";
import Thumbnail from "./Thumbnail";
import { useFeedback } from "./Feedback";
import Range from "./Range";
import { fileDrag } from "./fileDrag";
import Camera, { pixels, sample } from "./Camera";
import ScanReview, { encodeScan } from "./ScanReview";
import CornerEditor from "./CornerEditor";
import {
  asFile,
  canvasBlob,
  composePdf,
  message,
  ordered,
} from "@/lib/workspace";
import { convertFile } from "@/lib/convert";

type Page = {
  custom?: boolean;
  original: File;
  points: Quad;
  mode: string;
  ratio: number;
  turn: number;
  output?: File;
};
async function decode(file: File) {
  const img = new Image();
  const url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}
function useUrl(blob?: Blob) {
  const [url, set] = useState("");
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Object URLs are owned by this effect.
    set(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
export default function Scanner({
  ref,
  active,
}: {
  ref: Ref<Receiver>;
  active: boolean;
}) {
  const worker = useRef<Worker | null>(null),
    remote = useRef<Remote<ScannerApi> | null>(null);
  const engine = useCallback(() => {
    if (!remote.current) {
      worker.current = new Worker(
        new URL("../workers/scanner.worker.ts", import.meta.url),
      );
      remote.current = wrap<ScannerApi>(worker.current);
    }
    return remote.current;
  }, []);
  useEffect(
    () => () => {
      worker.current?.terminate();
      remote.current = null;
    },
    [],
  );
  const detect = useCallback(
    (data: ImageData) => engine().detect(transfer(data, [data.data.buffer])),
    [engine],
  );
  const api = useContext(Transfer)!;
  const [pages, set] = useState<Page[]>([]),
    [index, pick] = useState(0);
  const [auto, setAuto] = useState(true),
    [front, setFront] = useState(false);
  const [camera, open] = useState(false),
    [sound, toggle] = useState(false),
    [busy, wait] = useState(false);
  const { ask, notify: fail } = useFeedback();
  const [replace, retake] = useState(false);
  const [ext, format] = useState("pdf"),
    [name, rename] = useState("スキャン"),
    [paper, size] = useState("auto"),
    [margin, pad] = useState(0),
    [orientation, orient] = useState("auto"),
    [quality, adjust] = useState(92);
  const [review, preview] = useState(false);
  const [custom, aspect] = useState(1.4);
  const page = pages[index];
  const url = useUrl(page?.original);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = strip.current;
    const el = list?.children[index];
    if (list && el)
      list.scrollLeft +=
        el.getBoundingClientRect().left - list.getBoundingClientRect().left;
  }, [index]);
  const input = useRef<HTMLInputElement>(null);
  const close = useCallback(() => open(false), []);
  useEffect(() => {
    if (!active) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Never reopen the camera on tab return.
      open(false);
    }
  }, [active]);
  function change(patch: Partial<Page>) {
    set(
      pages.map((p, i) =>
        i === index ? { ...p, output: undefined, ...patch } : p,
      ),
    );
  }
  function select(i: number) {
    pick(i);
    preview(false);
    fail("");
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  useImperativeHandle(ref, () => ({
    async open(files) {
      if (busy || camera) throw Error("撮影・処理を完了してください");
      const next: Page[] = [];
      wait(true);
      try {
        for (let original of files) {
          let img;
          try {
            img = await decode(original);
          } catch {
            original = asFile(
              await convertFile(original, "png", {}),
              "scan.png",
            );
            img = await decode(original);
          }
          const points =
            (await detect(sample(img)).catch(() => null)) ?? frame();
          next.push({ original, points, mode: "カラー", ratio: 0, turn: 0 });
        }
        set([...pages, ...next]);
        select(pages.length);
      } finally {
        wait(false);
      }
    },
  }));
  function capture(original: File, points: Quad) {
    const next = { original, points, mode: "カラー", ratio: 0, turn: 0 };

    close();
    set(
      replace
        ? pages.map((p, i) => (i === index ? next : p))
        : [...pages, next],
    );
    select(replace ? index : pages.length);
  }
  const render = useCallback(
    async (p: Page) => {
      if (p.output) return p.output;
      const canvas = pixels(await decode(p.original), 4096);
      const ctx = canvas.getContext("2d")!;
      const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      const data = await engine().warp(
        transfer(src, [src.data.buffer]),
        p.points,
        p.ratio,
        p.mode,
        p.turn,
      );
      canvas.width = data.width;
      canvas.height = data.height;
      ctx.putImageData(data, 0, 0);
      try {
        return asFile(await canvasBlob(canvas, "image/png"), "補正.png");
      } finally {
        canvas.width = 0;
      }
    },
    [engine],
  );
  useEffect(() => {
    if (!review || !active || !page || page.output) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      render(page).then(
        (output) => {
          if (!cancelled)
            set((prev) =>
              prev.map((p, i) =>
                i === index && p === page ? { ...p, output } : p,
              ),
            );
        },
        (err) => {
          if (!cancelled) {
            preview(false);
            fail(message(err));
          }
        },
      );
    }, 70);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [review, active, page, index, render, fail]);
  async function output(list = pages) {
    const batch: File[] = [];
    for (const p of list) {
      const source = await render(p);
      const target = ext === "pdf" ? "jpg" : ext;
      const blob = await encodeScan(source, target, quality);
      batch.push(
        asFile(
          blob,
          (name || "スキャン") + "-" + (pages.indexOf(p) + 1) + "." + target,
        ),
      );
    }
    return ext === "pdf"
      ? [
          await composePdf(
            batch,
            paper,
            margin,
            (name || "スキャン") + ".pdf",
            orientation,
          ),
        ]
      : batch;
  }
  function move(from: number, to: number) {
    set(ordered(pages, from, to));
    select(to);
  }
  return (
    <section className="board">
      <div className="line">
        <h2>書類スキャン</h2>
        {pages.length > 0 && <small>{pages.length}ページ</small>}
      </div>

      {active && camera && (
        <Camera
          close={close}
          capture={capture}
          auto={auto}
          setAuto={setAuto}
          front={front}
          setFront={setFront}
          sound={sound}
          toggle={() => toggle(!sound)}
          detect={detect}
        />
      )}
      <fieldset disabled={busy} className="scan">
        <div className="inline-tools scan-add" hidden={!page}>
          <button
            className="primary"
            onClick={() => {
              retake(false);
              open(true);
            }}
          >
            <CameraIcon size={18} />
            追加撮影
          </button>
          <button className="tool" onClick={() => input.current?.click()}>
            <Images size={17} />
            写真を追加
          </button>
          <input
            ref={input}
            hidden
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              api.send(async () => files, "scan");
              e.target.value = "";
            }}
          />
        </div>
        {!page ? (
          <Intake
            kind="scan"
            camera={() => {
              retake(false);
              open(true);
            }}
            pick={() => input.current?.click()}
            disabled={busy}
          />
        ) : (
          <>
            <div className="strip" ref={strip}>
              {pages.map((p, i) => (
                <div key={i} data-page={i} className="inline-tools">
                  <button
                    className="grip"
                    onKeyDown={(e) => {
                      if (e.key === "ArrowLeft" && i > 0) move(i, i - 1);
                      if (e.key === "ArrowRight" && i < pages.length - 1)
                        move(i, i + 1);
                    }}
                    aria-label="ページを移動"
                    onPointerDown={(e) =>
                      fileDrag(
                        e,
                        () => output([p]),
                        "補正結果",
                        api.send,
                        "scan",
                        move,
                      )
                    }
                  >
                    <GripVertical size={16} />
                  </button>
                  <button aria-pressed={i === index} onClick={() => select(i)}>
                    <Thumbnail file={p.output ?? p.original} />
                    {i + 1}
                  </button>
                </div>
              ))}
            </div>
            <details className="page-options">
              <summary onClick={closeAccordion}>
                {index + 1} ページ目の操作
              </summary>
              <div className="inline-tools">
                <button
                  onClick={() => {
                    set([...pages, { ...page }]);
                    select(pages.length);
                  }}
                >
                  複製
                </button>
                <button
                  onClick={() => {
                    retake(true);
                    open(true);
                  }}
                >
                  撮り直す
                </button>
                <button
                  onClick={async () => {
                    if (
                      await ask({
                        title: index + 1 + "ページ目を削除しますか？",
                        action: "削除する",
                        destructive: true,
                      })
                    ) {
                      set(pages.filter((p) => p !== page));
                      select(Math.max(0, index - 1));
                    }
                  }}
                >
                  削除
                </button>
              </div>
            </details>
            <div className="scan-mode" role="group" aria-label="表示の切り替え">
              <button aria-pressed={!review} onClick={() => preview(false)}>
                <Scan size={16} />
                四隅を調整
              </button>
              <button aria-pressed={review} onClick={() => preview(true)}>
                <ScanLine size={16} />
                補正を確認
              </button>
            </div>
            {review ? (
              <ScanReview
                source={page.output}
                ext={ext}
                quality={quality}
                paper={paper}
                orientation={orientation}
                margin={margin}
              />
            ) : (
              url && (
                <CornerEditor
                  key={url}
                  url={url}
                  points={page.points}
                  onChange={(points) => change({ points })}
                />
              )
            )}
            <div className="scan-settings">
              <details className="adjust">
                <summary onClick={closeAccordion}>
                  切り取り・回転・色調整<small>{page.mode}</small>
                </summary>
                <div className="inline-tools">
                  <button
                    className="tool"
                    onClick={() =>
                      run(async () => {
                        const points = await detect(
                          sample(await decode(page.original)),
                        );
                        if (!points)
                          throw Error(
                            "書類を検出できません。白い点を動かしてください。",
                          );
                        change({ points });
                      })
                    }
                  >
                    再検知
                  </button>
                  <button
                    className="tool"
                    onClick={() => change({ points: frame(0) })}
                  >
                    全範囲
                  </button>
                  <button
                    className="tool"
                    onClick={() => {
                      change({ turn: (page.turn + 90) % 360 });
                      preview(true);
                    }}
                  >
                    右回転
                  </button>
                  <label>
                    比率{" "}
                    <Choice
                      aria-label="比率"
                      value={page.custom ? "custom" : page.ratio}
                      onValueChange={(choice) =>
                        change({
                          custom: choice === "custom",
                          ratio: choice === "custom" ? custom : +choice,
                        })
                      }
                    >
                      <option value={0}>自動</option>
                      <option value={210 / 297}>A4</option>
                      <option value={182 / 257}>B5</option>
                      <option value={8.5 / 11}>Letter</option>
                      <option value={1}>正方形</option>
                      <option value="custom">カスタム</option>
                    </Choice>
                  </label>
                  {page.custom && (
                    <label>
                      幅 / 高さ{" "}
                      <input
                        type="number"
                        min=".1"
                        max="10"
                        step=".01"
                        value={page.ratio}
                        onChange={(e) => {
                          const ratio = Math.max(
                            0.1,
                            Math.min(10, +e.target.value),
                          );
                          aspect(ratio);
                          change({ ratio });
                        }}
                      />
                    </label>
                  )}
                  <label>
                    色{" "}
                    <Choice
                      aria-label="色"
                      value={page.mode}
                      onValueChange={(choice) => change({ mode: choice })}
                    >
                      {[
                        "カラー",
                        "補正",
                        "グレー",
                        "白黒",
                        "影を軽減",
                        "文字を強調",
                      ].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </Choice>
                  </label>
                </div>
              </details>
              <details className="export-settings">
                <summary onClick={closeAccordion}>
                  保存設定<small>{ext.toUpperCase()}</small>
                </summary>
                <div className="inline-tools">
                  <label>
                    出力{" "}
                    <Choice
                      aria-label="出力"
                      value={ext}
                      onValueChange={(choice) => format(choice)}
                    >
                      {["pdf", "jpg", "png", "webp"].map((t) => (
                        <option key={t} value={t}>
                          {t.toUpperCase()}
                        </option>
                      ))}
                    </Choice>
                  </label>
                  <label>
                    名前{" "}
                    <input
                      value={name}
                      onChange={(e) => rename(e.target.value)}
                    />
                  </label>
                  {ext !== "png" && (
                    <Range
                      label="品質"
                      min={1}
                      max={100}
                      value={quality}
                      onChange={adjust}
                    />
                  )}
                  {ext === "pdf" && (
                    <>
                      <label>
                        用紙{" "}
                        <Choice
                          aria-label="用紙"
                          value={paper}
                          onValueChange={(choice) => size(choice)}
                        >
                          <option value="auto">自動</option>
                          <option>A4</option>
                          <option>B5</option>
                          <option>Letter</option>
                        </Choice>
                      </label>
                      <label>
                        向き{" "}
                        <Choice
                          aria-label="向き"
                          value={orientation}
                          onValueChange={(choice) => orient(choice)}
                        >
                          <option value="auto">自動</option>
                          <option value="portrait">縦</option>
                          <option value="landscape">横</option>
                        </Choice>
                      </label>
                      <label>
                        余白{" "}
                        <Choice
                          aria-label="余白"
                          value={margin}
                          onValueChange={(choice) => pad(+choice)}
                        >
                          <option value={0}>なし</option>
                          <option value={14}>5 mm</option>
                          <option value={28}>10 mm</option>
                        </Choice>
                      </label>
                    </>
                  )}
                </div>
              </details>{" "}
            </div>
            <OutputActions
              source={() => output()}
              count={ext === "pdf" ? 1 : pages.length}
              current={ext !== "pdf" ? () => output([page]) : undefined}
              disabled={busy}
            />
          </>
        )}
      </fieldset>

      {busy && (
        <div className="loading-edge" role="status" aria-label="処理中" />
      )}
    </section>
  );
}

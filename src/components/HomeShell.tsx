"use client";
import { useWorkspaceScroll } from "./useWorkspaceScroll";
import Choice from "./Choice";
import Intake from "./Intake";
import { useEffect, useRef, useState } from "react";
import {
  Plus,
  FolderOpen,
  Moon,
  Sun,
  Ellipsis,
  GripVertical,
  Check,
  Download,
  Trash2,
  Archive,
  Pencil,
  Layers,
  Share2,
} from "lucide-react";
import Thumbnail from "./Thumbnail";
import AppTabs, { tabs, type AppTab } from "./AppTabs";
import { Transfer, type Receiver, type Source } from "./Transfer";
import ConvertPanel from "./ConvertPanel";
import EditPanel from "./EditPanel";
import PdfEditPanel from "./PdfEditPanel";
import Scanner from "./Scanner";
import {
  asFile,
  category,
  composePdf,
  pdfImages,
  zipFiles,
  message,
  stem,
} from "@/lib/workspace";
import { getExt } from "@/lib/formats";
import { downloadBlob } from "@/lib/utils/download";
import { formatBytes } from "@/lib/utils/formatBytes";

import { FeedbackProvider, useFeedback } from "./Feedback";
import { shelfAddition } from "@/lib/shelf";
import FilePreview from "./FilePreview";
import { fileDrag, dragOrder } from "./fileDrag";
function ThemeToggle() {
  const [dark, setDark] = useState(false);
  function apply(value: boolean) {
    document.documentElement.dataset.theme = value ? "dark" : "light";
    setDark(value);
  }
  useEffect(() => {
    let value = matchMedia("(prefers-color-scheme: dark)").matches;
    try {
      const saved = localStorage.getItem("studio-theme");
      if (saved) value = saved === "dark";
    } catch {}
    const timer = requestAnimationFrame(() => apply(value));
    return () => cancelAnimationFrame(timer);
  }, []);
  return (
    <button
      className="theme-toggle"
      aria-label={dark ? "ライトモードに切替" : "ダークモードに切替"}
      onClick={() => {
        apply(!dark);
        try {
          localStorage.setItem("studio-theme", dark ? "light" : "dark");
        } catch {}
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
export default function HomeShell({ initialTab }: { initialTab: AppTab }) {
  return (
    <FeedbackProvider>
      <Workspace initialTab={initialTab} />
    </FeedbackProvider>
  );
}
function Workspace({ initialTab }: { initialTab: AppTab }) {
  const desk = useWorkspaceScroll();
  const [tab, set] = useState(initialTab);
  const [preview, setPreview] = useState<File>();
  const [files, store] = useState<File[]>([]);
  const [selected, select] = useState<File[]>([]);
  const { ask, notify: note } = useFeedback();
  const [busy, wait] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const convert = useRef<Receiver>(null),
    edit = useRef<Receiver>(null),
    pdf = useRef<Receiver>(null),
    scan = useRef<Receiver>(null);
  const [destination, choose] = useState<AppTab>(initialTab);
  const [share, enableShare] = useState(false);
  const externalTarget = useRef<HTMLElement | null>(null);
  function highlight(target: HTMLElement | null) {
    if (externalTarget.current === target) return;
    externalTarget.current?.removeAttribute("data-receive");
    if (target) target.dataset.receive = "true";
    externalTarget.current = target;
  }
  function destinationAt(el: Element) {
    return (
      el.closest<HTMLElement>("[data-drop]") ??
      el
        .closest("main")
        ?.querySelector<HTMLElement>("article > [data-drop]:not([hidden])") ??
      null
    );
  }
  const active = files.filter((f) => selected.includes(f));
  useEffect(() => {
    const timer = requestAnimationFrame(() =>
      enableShare(typeof navigator.canShare === "function"),
    );
    const pop = () => {
      const next =
        tabs.find(
          (t) => t.id === new URL(location.href).searchParams.get("tab"),
        )?.id ?? "convert";
      set(next);
      choose(next);
    };
    window.addEventListener("popstate", pop);
    return () => {
      cancelAnimationFrame(timer);
      window.removeEventListener("popstate", pop);
    };
  }, []);
  function change(id: AppTab) {
    if (id === tab) return;
    const url = new URL(location.href);
    url.searchParams.set("tab", id);
    history.pushState(null, "", url);
    set(id);
    choose(id);
  }
  useEffect(() => {
    const list = document.querySelector<HTMLElement>(".shelf");
    const item = list?.querySelector<HTMLElement>("[data-chosen=true]");
    if (!list || !item) return;
    const rect = list.getBoundingClientRect(),
      row = item.getBoundingClientRect();
    if (row.left < rect.left || row.right > rect.right)
      list.scrollLeft += row.left - rect.left;
    if (row.top < rect.top || row.bottom > rect.bottom)
      list.scrollTop += row.top - rect.top;
  }, [selected, files]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    note("");
    try {
      await fn();
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      note(message(e));
    } finally {
      wait(false);
    }
  }
  function send(source: Source, goal: string) {
    void run(async () => {
      const batch = await source();
      if (!batch.length) return;
      if (
        batch.reduce((n, f) => n + f.size, 0) > 150 * 1024 * 1024 &&
        !(await ask({
          title: "大きなファイルを開きますか？",
          description:
            "合計150MBを超えています。端末のメモリが不足する場合があります。",
          action: "開く",
        }))
      )
        return;
      if (
        batch.some(
          (f) =>
            category(f) === "unsupported" &&
            !(goal === "shelf" && getExt(f.name) === "ico"),
        )
      )
        throw Error("対応していない形式が含まれています");

      if (goal === "shelf") {
        const { added, selected } = await shelfAddition(files, batch);
        store((prev) => [...prev, ...added]);
        select(selected);
        note(
          added.length
            ? added.length + "件をファイル一覧に追加しました"
            : "すでにファイル一覧にあります",
        );
        return;
      }
      const id = tabs.find((t) => t.id === goal)!.id;
      let input = batch;
      if (id !== "convert" && batch.some((f) => category(f) === "audio"))
        throw Error(
          "音声は変換タブで開けます。画像またはPDFを選択してください",
        );
      if (id === "pdf") input = [await composePdf(batch)];
      if (id === "scan" || id === "edit") {
        input = [];
        for (const f of batch) {
          if (category(f) !== "pdf") {
            input.push(f);
            continue;
          }
          const range = await ask({
            pdf: f,
            title: "画像にするページを選択",
            action: id === "edit" ? "画像編集で開く" : "スキャンで開く",
          });
          if (range === null) return;
          input.push(...(await pdfImages(f, "png", range)));
        }
      }
      const ref = { convert, edit, pdf, scan }[id];
      await ref.current!.open(input);
      change(id);
      if (window.innerWidth <= 820)
        document.querySelector("article")?.scrollIntoView({ block: "start" });
    });
  }
  function shelfOrder(from: number, to: number) {
    const group = active.includes(files[from]) ? active : [files[from]];
    return dragOrder(
      files.length,
      new Set(group.map((file) => files.indexOf(file))),
      from,
      to,
    );
  }
  function drag(
    e: React.PointerEvent,
    source: Source,
    title: string,
    item?: File,
  ) {
    if (!busy)
      fileDrag(
        e,
        source,
        title,
        send,
        tab,
        item
          ? (from, to) => store(shelfOrder(from, to).map((i) => files[i]))
          : undefined,
      );
  }
  const one = active[0];

  async function rename() {
    const name = await ask({
      title: "ファイル名を変更",
      action: "変更する",
      name: stem(one.name),
      extension: getExt(one.name),
    });
    if (!name || /[\\/:*?"<>|]/.test(name)) return;
    const next = asFile(one, name + "." + getExt(one.name));
    store(files.map((f) => (f === one ? next : f)));
    select([next]);
  }
  function drop(e: React.DragEvent) {
    highlight(null);
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    const dest = destinationAt(e.target as Element)?.dataset.drop;
    const batch = Array.from(e.dataTransfer.files);
    send(async () => batch, dest ?? tab);
  }
  return (
    <Transfer.Provider value={{ drag, send }}>
      <main
        className="studio"
        onDragStartCapture={(e) => {
          // Internal transfers use pointer capture. Never re-import a preview as a dropped file.
          if (
            (e.target as Element).closest(
              "img, canvas, .thumb, .grip, .page-grip",
            )
          )
            e.preventDefault();
        }}
        onDragEnd={() => highlight(null)}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            highlight(destinationAt(e.target as Element));
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node))
            highlight(null);
        }}
        onDropCapture={drop}
      >
        <header>
          <h1>
            <span>
              <Layers size={22} />
            </span>
            ファイル工房
          </h1>
          <AppTabs activeTab={tab} onChange={change} />
          <ThemeToggle />
          <small className="return-target" data-drop="shelf">
            <FolderOpen size={16} />
            ファイルへ
          </small>
        </header>
        <div className="desk" ref={desk}>
          <aside data-drop="shelf">
            <div className="line">
              <h2>
                <FolderOpen size={18} />
                ファイル <small>{files.length}</small>
              </h2>
              <button className="tool" onClick={() => picker.current?.click()}>
                <Plus size={16} />
                追加
              </button>
            </div>
            <input
              type="file"
              hidden
              multiple
              ref={picker}
              onChange={(e) => {
                const batch = Array.from(e.target.files ?? []);
                send(async () => batch, "shelf");
                e.target.value = "";
              }}
            />
            {!files.length ? (
              <Intake kind="shelf" pick={() => picker.current?.click()} />
            ) : (
              <>
                <div className="shelf">
                  {files.map((f, i) => (
                    <div
                      className="entry"
                      data-index={i}
                      key={i + "-" + f.name}
                      data-chosen={active.includes(f)}
                    >
                      <button
                        className="grip"
                        aria-label={f.name + " をドラッグ、矢印キーで並べ替え"}
                        onKeyDown={(e) => {
                          const d = ["ArrowUp", "ArrowLeft"].includes(e.key)
                            ? -1
                            : ["ArrowRight", "ArrowDown"].includes(e.key)
                              ? 1
                              : 0;
                          if (!d) return;
                          e.preventDefault();
                          const next = i + d;
                          if (next < 0 || next >= files.length) return;
                          const order = shelfOrder(i, next);
                          store(order.map((n) => files[n]));
                          requestAnimationFrame(() =>
                            document
                              .querySelectorAll<HTMLButtonElement>(
                                ".shelf .grip",
                              )
                              [order.indexOf(i)]?.focus(),
                          );
                        }}
                        onPointerDown={(e) =>
                          drag(
                            e,
                            async () => (active.includes(f) ? active : [f]),
                            active.includes(f) ? active.length + "件" : f.name,
                            f,
                          )
                        }
                      >
                        <GripVertical size={18} />
                      </button>
                      <button
                        className="select-file"
                        title="選択・解除"
                        aria-label={f.name + " を選択"}
                        aria-pressed={active.includes(f)}
                        onClick={() =>
                          select(
                            active.includes(f)
                              ? active.filter((a) => a !== f)
                              : [...active, f],
                          )
                        }
                      >
                        <Thumbnail file={f} />
                        {active.includes(f) && (
                          <span className="chosen-badge">
                            <Check size={11} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                      <button
                        className="file"
                        title={f.name + " をプレビュー"}
                        onClick={() => setPreview(f)}
                      >
                        <span>
                          <b>{f.name}</b>
                          <small>
                            {getExt(f.name).toUpperCase()} ·{" "}
                            {formatBytes(f.size)}
                          </small>
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
                <div className="line shelf-footer">
                  <button
                    className="link"
                    onClick={() =>
                      select(active.length === files.length ? [] : files)
                    }
                  >
                    {active.length === files.length ? "選択解除" : "すべて選択"}
                  </button>
                  {one && (
                    <>
                      <small>{active.length}件選択</small>
                      <button
                        className="more"
                        aria-label="選択したファイルの操作"
                        popoverTarget="file-actions"
                      >
                        <Ellipsis size={20} />
                      </button>
                      <div popover="auto" id="file-actions" className="actions">
                        <h3>{active.length}件を選択中</h3>
                        <div className="send">
                          <Choice
                            aria-label="開く機能"
                            value={destination}
                            onValueChange={(choice) => choose(choice as AppTab)}
                          >
                            {tabs.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.label}
                              </option>
                            ))}
                          </Choice>
                          <button
                            className="primary"
                            disabled={busy}
                            popoverTarget="file-actions"
                            popoverTargetAction="hide"
                            onClick={() =>
                              send(async () => active, destination)
                            }
                          >
                            開く
                          </button>
                        </div>
                        <div
                          onClick={(e) => {
                            if ((e.target as Element).closest("button"))
                              document
                                .getElementById("file-actions")
                                ?.hidePopover();
                          }}
                        >
                          {active.length === 1 && (
                            <button onClick={rename}>
                              <Pencil />
                              名前を変更
                            </button>
                          )}
                          <button
                            onClick={() =>
                              active.forEach((f) => downloadBlob(f, f.name))
                            }
                          >
                            <Download />
                            ダウンロード
                          </button>
                          {active.length > 1 && (
                            <button onClick={() => run(() => zipFiles(active))}>
                              <Archive />
                              ZIP保存
                            </button>
                          )}
                          {share && (
                            <button
                              onClick={() =>
                                run(async () => {
                                  try {
                                    await navigator.share({ files: active });
                                  } catch (e) {
                                    if (
                                      e instanceof Error &&
                                      e.name === "AbortError"
                                    )
                                      return;
                                    throw Error(
                                      "共有できませんでした。ファイルを保存してからお試しください。",
                                    );
                                  }
                                })
                              }
                            >
                              <Share2 />
                              共有
                            </button>
                          )}
                          <button
                            className="danger"
                            onClick={async () => {
                              if (
                                await ask({
                                  title:
                                    active.length +
                                    "件を一覧から削除しますか？",
                                  description:
                                    "端末に保存した元ファイルは残ります。",
                                  action: "削除する",
                                  destructive: true,
                                })
                              ) {
                                store(files.filter((f) => !active.includes(f)));
                                select([]);
                              }
                            }}
                          >
                            <Trash2 />
                            一覧から削除
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </aside>
          <article>
            {busy && (
              <div className="loading-edge" role="status" aria-label="準備中" />
            )}
            <div hidden={tab !== "convert"} data-drop="convert">
              <ConvertPanel ref={convert} />
            </div>
            <div hidden={tab !== "edit"} data-drop="edit">
              <EditPanel ref={edit} />
            </div>
            <div hidden={tab !== "pdf"} data-drop="pdf">
              <PdfEditPanel ref={pdf} />
            </div>
            <div hidden={tab !== "scan"} data-drop="scan">
              <Scanner ref={scan} active={tab === "scan"} />
            </div>
          </article>
        </div>
        {preview && (
          <FilePreview file={preview} close={() => setPreview(undefined)} />
        )}
      </main>
    </Transfer.Provider>
  );
}

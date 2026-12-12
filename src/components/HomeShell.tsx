"use client";
import { useEffect, useRef, useState } from "react";
import {
  Plus,
  FolderOpen,
  ShieldCheck,
  GripVertical,
  Check,
  Download,
  Trash2,
  Archive,
  ArrowUp,
  ArrowDown,
  Pencil,
  Layers,
  FileText,
  Music,
  Image as ImageIcon,
  X,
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
  ordered,
  pdfImages,
  zipFiles,
  message,
  stem,
} from "@/lib/workspace";
import { getExt } from "@/lib/formats";
import { downloadBlob } from "@/lib/utils/download";
import { formatBytes } from "@/lib/utils/formatBytes";

function Thumb({ file }: { file: File }) {
  const kind = category(file);
  return (
    <span className="thumb">
      {kind === "pdf" ? (
        <FileText />
      ) : kind === "audio" ? (
        <Music />
      ) : (
        <>
          <ImageIcon />
          <Thumbnail file={file} />
        </>
      )}
    </span>
  );
}
export default function HomeShell({ initialTab }: { initialTab: AppTab }) {
  const [tab, set] = useState(initialTab);
  const [files, store] = useState<File[]>([]);
  const [selected, select] = useState<File[]>([]);
  const [info, note] = useState("");
  const [busy, wait] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const convert = useRef<Receiver>(null),
    edit = useRef<Receiver>(null),
    pdf = useRef<Receiver>(null),
    scan = useRef<Receiver>(null);
  const [destination, choose] = useState<AppTab>(initialTab);
  const [share, enableShare] = useState(false);
  const [over, highlight] = useState(false);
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
  function add(batch: File[]) {
    store((prev) => Array.from(new Set([...prev, ...batch])));
    select(batch);
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    note("");
    try {
      await fn();
    } catch (e) {
      note(message(e));
    } finally {
      wait(false);
    }
  }
  function send(source: Source, goal = "shelf") {
    void run(async () => {
      const batch = await source();
      if (!batch.length) return;
      if (
        batch.reduce((n, f) => n + f.size, 0) > 150 * 1024 * 1024 &&
        !confirm(
          "合計150MBを超えています。端末のメモリが不足する場合があります。続行しますか？",
        )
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
      add(batch);
      if (goal === "shelf") {
        note(batch.length + "件をファイルに追加しました");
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
          const range = prompt(
            f.name + " のページ番号（例 1,3 ／ 空欄ですべて）",
            "",
          );
          if (range === null) return;
          input.push(...(await pdfImages(f, "png", range)));
        }
      }
      const ref = { convert, edit, pdf, scan }[id];
      await ref.current!.open(input);
      change(id);
      if (window.innerWidth <= 820)
        document.querySelector("article")?.scrollIntoView({ block: "start" });
      note(
        input.length +
          "件を" +
          tabs.find((t) => t.id === id)!.label +
          "で開きました",
      );
    });
  }
  function drag(
    e: React.PointerEvent,
    source: Source,
    title: string,
    item?: File,
  ) {
    if (!e.isPrimary || e.button !== 0 || busy) return;
    const el = e.currentTarget as HTMLElement;
    const pointer = e.pointerId;
    el.setPointerCapture(pointer);
    const tag = document.createElement("span");
    tag.className = "drag-tag";
    tag.textContent = title;
    let target: HTMLElement | null = null;
    function move(ev: PointerEvent) {
      if (ev.pointerId !== pointer) return;
      if (
        !tag.isConnected &&
        Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5
      )
        return;
      if (!tag.isConnected) {
        document.body.append(tag);
        document.body.classList.add("dragging-file");
      }
      tag.style.transform =
        "translate(" + ev.clientX + "px," + ev.clientY + "px)";
      target?.removeAttribute("data-over");
      target =
        document
          .elementFromPoint(ev.clientX, ev.clientY)
          ?.closest<HTMLElement>(
            item ? "[data-index],[data-drop]" : "[data-drop]",
          ) ?? null;
      target?.setAttribute("data-over", "");
    }
    function end(ev?: PointerEvent) {
      if (ev && ev.pointerId !== pointer) return;
      tag.remove();
      document.body.classList.remove("dragging-file");
      target?.removeAttribute("data-over");
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("lostpointercapture", cancel);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancel);
      if (!ev) return;
      if (!target) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5)
          send(source, item ? tab : "shelf");
        return;
      }
      if (item && target.dataset.index !== undefined)
        store(
          ordered(files, files.indexOf(item), Number(target.dataset.index)),
        );
      else if (target.dataset.drop) send(source, target.dataset.drop);
    }
    function cancel() {
      end();
    }
    function escape(key: KeyboardEvent) {
      if (key.key === "Escape") cancel();
    }
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("lostpointercapture", cancel);
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", cancel);
  }
  const one = active[0],
    index = files.indexOf(one);
  function rename() {
    const name = prompt("ファイル名（拡張子を除く）", stem(one.name))?.trim();
    if (!name || /[\\/:*?"<>|]/.test(name)) return;
    const next = asFile(one, name + "." + getExt(one.name));
    store(files.map((f) => (f === one ? next : f)));
    select([next]);
  }
  function drop(e: React.DragEvent) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    highlight(false);
    const dest = (e.target as Element).closest<HTMLElement>("[data-drop]")
      ?.dataset.drop;
    const batch = Array.from(e.dataTransfer.files);
    send(async () => batch, dest);
  }
  return (
    <Transfer.Provider value={{ drag, send, add }}>
      <main
        className="studio"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            highlight(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node))
            highlight(false);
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
          <small className="privacy">
            <ShieldCheck size={16} />
            端末内で処理
          </small>
          <small className="return-target" data-drop="shelf">
            <FolderOpen size={16} />
            ファイルへ
          </small>
        </header>
        <div className="desk">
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
                send(async () => batch);
                e.target.value = "";
              }}
            />
            {!files.length ? (
              <button
                className="empty-shelf"
                onClick={() => picker.current?.click()}
              >
                <FolderOpen size={30} />
                ここにファイルを追加<small>変換や編集の結果も置けます</small>
              </button>
            ) : (
              <>
                <div className="line">
                  <button
                    className="link"
                    onClick={() =>
                      select(active.length === files.length ? [] : files)
                    }
                  >
                    {active.length === files.length ? "選択解除" : "すべて選択"}
                  </button>
                  <small>{active.length}件選択</small>
                </div>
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
                        aria-label={f.name + " をドラッグ、または押して開く"}
                        onPointerDown={(e) =>
                          drag(
                            e,
                            async () => (active.includes(f) ? active : [f]),
                            active.includes(f) ? active.length + "件" : f.name,
                            f,
                          )
                        }
                        onClick={(e) => {
                          if (!e.detail) send(async () => [f], tab);
                        }}
                      >
                        <GripVertical size={18} />
                      </button>
                      <button
                        className="file"
                        aria-pressed={active.includes(f)}
                        onClick={() =>
                          select(
                            active.includes(f)
                              ? active.filter((a) => a !== f)
                              : [...active, f],
                          )
                        }
                      >
                        <Thumb file={f} />
                        <span>
                          <b>{f.name}</b>
                          <small>{formatBytes(f.size)}</small>
                        </span>
                        {active.includes(f) && <Check size={15} />}
                      </button>
                    </div>
                  ))}
                </div>
                {!!one && (
                  <>
                    <div className="tools">
                      {active.length === 1 && (
                        <>
                          <button aria-label="名前を変更" onClick={rename}>
                            <Pencil />
                          </button>
                          <button
                            disabled={!index}
                            aria-label="前へ"
                            onClick={() =>
                              store(ordered(files, index, index - 1))
                            }
                          >
                            <ArrowUp />
                          </button>
                          <button
                            aria-label="後へ"
                            disabled={index === files.length - 1}
                            onClick={() =>
                              store(ordered(files, index, index + 1))
                            }
                          >
                            <ArrowDown />
                          </button>
                        </>
                      )}
                      <button
                        aria-label="選択を保存"
                        onClick={() =>
                          active.forEach((f) => downloadBlob(f, f.name))
                        }
                      >
                        <Download />
                      </button>
                      {active.length > 1 && (
                        <button
                          aria-label="ZIP保存"
                          onClick={() => run(() => zipFiles(active))}
                        >
                          <Archive />
                        </button>
                      )}
                      {share && (
                        <button
                          aria-label="共有"
                          onClick={() =>
                            run(() => navigator.share({ files: active }))
                          }
                        >
                          <Share2 />
                        </button>
                      )}
                      <button
                        aria-label="選択を削除"
                        onClick={() => {
                          if (
                            confirm(
                              active.length +
                                "件をファイル一覧から外しますか？",
                            )
                          ) {
                            store(files.filter((f) => !active.includes(f)));
                            select([]);
                          }
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                    <div className="send">
                      <select
                        aria-label="開く機能"
                        value={destination}
                        onChange={(e) => choose(e.target.value as AppTab)}
                      >
                        {tabs.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => send(async () => active, destination)}
                      >
                        開く
                      </button>
                    </div>
                  </>
                )}
                <small className="hint">取っ手をタブへドラッグして開く</small>
              </>
            )}
          </aside>
          <article className={over ? "hovering" : ""}>
            {info && (
              <div role="status" className="notice">
                {info}
                <button aria-label="閉じる" onClick={() => note("")}>
                  <X size={17} />
                </button>
              </div>
            )}
            {busy && <p role="status">準備中…</p>}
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
      </main>
    </Transfer.Provider>
  );
}

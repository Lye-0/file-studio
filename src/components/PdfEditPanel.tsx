"use client";
import { useFeedback } from "./Feedback";
import { dragPdf } from "./pdfDrag";
import {
  GripHorizontal,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
  FilePlus2,
  Files,
} from "lucide-react";
import { useImperativeHandle, useContext, type Ref } from "react";
import { Result, Transfer, type Receiver } from "./Transfer";
import { asFile } from "@/lib/workspace";

import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { PDFDocument, degrees } from "pdf-lib";
import FileActionButtons from "@/components/FileActionButtons";
import { getPdfjs } from "@/lib/utils/pdfjs";
import { triggerDownload } from "@/lib/utils/download";

/* ── Types ── */

import { renderThumbnail } from "@/lib/pagePreview";
interface PdfPageItem {
  id: string;
  source: File;
  sourcePageIndex: number;
  rotation: number;
  thumbnail: string | null;
}

interface PdfDocGroup {
  id: string;
  name: string;
  pages: PdfPageItem[];
}

/* ── Helpers ── */

let nextId = 0;
function uid() {
  return `p${++nextId}_${Date.now()}`;
}
function docUid() {
  return `d${++nextId}_${Date.now()}`;
}

function getOutputFilename(
  group: PdfDocGroup,
  index: number,
  total: number,
): string {
  if (total <= 1) return group.name.replace(/\.pdf$/i, "") + "_edited.pdf";
  const base = group.name.replace(/\.pdf$/i, "");
  return `${base}_part${index + 1}.pdf`;
}

/* ── Thumbnail generation ── */

async function readPages(source: File) {
  const lib = await getPdfjs();
  const task = lib.getDocument({ data: await source.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const pages: PdfPageItem[] = [];
    for (let i = 0; i < pdf.numPages; i++) {
      const thumbnail = await renderThumbnail(pdf, i);
      pages.push({
        id: uid(),
        source,
        sourcePageIndex: i,
        rotation: 0,
        thumbnail,
      });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/* ── Generate PDF bytes from a group ── */

async function generateGroupPdf(group: PdfDocGroup): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const docs = new Map<File, PDFDocument>();
  for (const p of group.pages) {
    const srcDoc =
      docs.get(p.source) ??
      (await PDFDocument.load(await p.source.arrayBuffer()));
    docs.set(p.source, srcDoc);
    const [copied] = await out.copyPages(srcDoc, [p.sourcePageIndex]);
    const page = out.addPage(copied);
    if (p.rotation !== 0) {
      page.setRotation(degrees((page.getRotation().angle + p.rotation) % 360));
    }
  }
  return out.save();
}

/* ── Split modal ── */

/* ── Single PDF group block ── */

function PdfGroupBlock({
  group,
  groupIndex,
  totalGroups,

  onPageMove,
  onSplit,
  onDelete,
  onUpdatePages,
  setError,
}: {
  group: PdfDocGroup;
  groupIndex: number;
  totalGroups: number;

  onPageMove: (
    sourceGroupId: string,
    sourcePageIndex: number,
    targetGroupId: string,
    targetPosition: number,
  ) => void;
  onSplit: (groupId: string, splitIndex: number) => void;
  onDelete: (groupId: string) => void;
  onUpdatePages: (groupId: string, pages: PdfPageItem[]) => void;

  setError: (msg: string) => void;
}) {
  const api = useContext(Transfer)!;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { ask } = useFeedback();
  const [exporting, setExporting] = useState(false);
  const pdfBlobRef = useRef<Blob | null>(null);

  const pages = group.pages;
  const selectedIndex = pages.findIndex((p) => p.id === selectedId);

  // ページが変更されたらPDF blobキャッシュを無効化
  useEffect(() => {
    pdfBlobRef.current = null;
  }, [pages]);

  function selectPage(id: string) {
    setSelectedId((prev) => (prev === id ? null : id));
  }

  function rotatePage(direction: 1 | -1) {
    if (selectedIndex < 0) return;
    pdfBlobRef.current = null;
    const next = pages.map((p, i) =>
      i === selectedIndex
        ? { ...p, rotation: (p.rotation + direction * 90 + 360) % 360 }
        : p,
    );
    onUpdatePages(group.id, next);
  }

  async function deletePage() {
    if (selectedIndex < 0) return;
    if (pages.length <= 1) {
      if (
        await ask({
          title: "このPDFを削除しますか？",
          description:
            "最後のページを削除すると、このPDFが編集画面から消えます。",
          destructive: true,
          action: "削除する",
        })
      )
        onDelete(group.id);
      return;
    }
    pdfBlobRef.current = null;
    onUpdatePages(
      group.id,
      pages.filter((_, i) => i !== selectedIndex),
    );
    setSelectedId(null);
  }

  function handleAddPdf() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".pdf,application/pdf";
    input.onchange = async (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      try {
        const newPages = await readPages(f);
        api.add([f]);
        onUpdatePages(group.id, [...pages, ...newPages]);
      } catch {
        setError("このPDFは現在編集できません");
      }
    };
    input.click();
  }

  /* ── Download ── */

  async function downloadGroup() {
    setExporting(true);
    try {
      const blob = await getGroupBlob();
      triggerDownload(
        URL.createObjectURL(blob),
        getOutputFilename(group, groupIndex, totalGroups),
      );
    } catch {
      setError("PDFの生成に失敗しました");
    } finally {
      setExporting(false);
    }
  }

  async function getGroupBlob(): Promise<Blob> {
    if (pdfBlobRef.current) return pdfBlobRef.current;
    const bytes = await generateGroupPdf(group);
    const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
    pdfBlobRef.current = blob;
    return blob;
  }

  async function shareGroup() {
    setExporting(true);
    try {
      const blob = await getGroupBlob();
      const { shareFile } = await import("@/lib/utils/share");
      const filename = getOutputFilename(group, groupIndex, totalGroups);
      const { ok, cancelled } = await shareFile(blob, filename);
      if (cancelled) return;
      if (!ok) {
        setError(
          "共有の準備ができました。もう一度共有ボタンを押してください。",
        );
        return;
      }
      setError("");
    } catch {
      setError("共有に失敗しました");
    } finally {
      setExporting(false);
    }
  }

  function getShareBlob() {
    return pdfBlobRef.current;
  }

  return (
    <div className="pdf-document">
      <div className="line">
        <div className="pdf-name">
          <b>{group.name}</b>
          <small>{pages.length}ページ</small>
        </div>
        <button className="tool" onClick={handleAddPdf}>
          <FilePlus2 size={16} />
          結合
        </button>
      </div>
      <div className="page-actions">
        {selectedIndex < 0 ? (
          <span>ページを選んで編集 · 取っ手で並べ替え</span>
        ) : (
          <>
            <small>{selectedIndex + 1}ページ目</small>
            <button
              aria-label="左回転"
              title="左回転"
              onClick={() => rotatePage(-1)}
            >
              <RotateCcw />
            </button>
            <button
              aria-label="右回転"
              title="右回転"
              onClick={() => rotatePage(1)}
            >
              <RotateCw />
            </button>
            <button
              disabled={selectedIndex <= 0}
              title="このページから分割"
              onClick={() => {
                onSplit(group.id, selectedIndex);
                setSelectedId(null);
              }}
            >
              <Scissors />
              分割
            </button>
            <button
              aria-label="ページを削除"
              className="remove-page"
              onClick={deletePage}
            >
              <Trash2 />
            </button>
          </>
        )}
      </div>
      <div className="pdf-grid" data-pdf-grid={group.id}>
        {pages.map((page, i) => (
          <div className="pdf-tile" key={page.id}>
            <div className="sheet">
              <button
                className="sheet-preview"
                onPointerDown={(e) => {
                  if (e.pointerType === "mouse")
                    dragPdf(e, group.id, i, onPageMove);
                }}
                aria-pressed={selectedId === page.id}
                aria-label={i + 1 + "ページ目"}
                onClick={() => selectPage(page.id)}
              >
                {page.thumbnail && (
                  <img
                    alt=""
                    draggable={false}
                    src={page.thumbnail}
                    style={{
                      transform:
                        "rotate(" +
                        page.rotation +
                        "deg) scale(" +
                        (page.rotation % 180 ? 0.77 : 1) +
                        ")",
                    }}
                  />
                )}
              </button>
              <div className="sheet-meta">
                <span>{i + 1}</span>
                <button
                  aria-label={i + 1 + "ページ目を移動"}
                  className="page-grip"
                  onPointerDown={(e) => dragPdf(e, group.id, i, onPageMove)}
                  onKeyDown={(e) => {
                    const step = ["ArrowUp", "ArrowLeft"].includes(e.key)
                      ? -1
                      : ["ArrowDown", "ArrowRight"].includes(e.key)
                        ? 1
                        : 0;
                    if (step && i + step >= 0 && i + step < pages.length) {
                      e.preventDefault();
                      onPageMove(group.id, i, group.id, i + step);
                    }
                  }}
                >
                  <GripHorizontal size={20} />
                </button>
                <small>{page.rotation ? page.rotation + "°" : ""}</small>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 result-row">
        <Result
          source={async () => [
            asFile(
              await getGroupBlob(),
              getOutputFilename(group, groupIndex, totalGroups),
            ),
          ]}
        />
        <FileActionButtons
          onDownload={downloadGroup}
          onShare={shareGroup}
          getShareBlob={getShareBlob}
          filename={getOutputFilename(group, groupIndex, totalGroups)}
          disabled={exporting || pages.length === 0}
        />
      </div>
    </div>
  );
}
/* ── Main component ── */

export default function PdfEditPanel({ ref }: { ref: Ref<Receiver> }) {
  const api = useContext(Transfer)!;
  const [groups, setGroups] = useState<PdfDocGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const { notify: setError } = useFeedback();
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingAllPdfs, setDownloadingAllPdfs] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const totalPages = groups.reduce((sum, g) => sum + g.pages.length, 0);
  const hasMultiple = groups.length > 1;

  /* ── PDF loading ── */

  async function loadPdf(file: File) {
    if (file.type !== "application/pdf" && !file.name.endsWith(".pdf")) {
      setError("PDFファイルを選択してください");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const newPages = await readPages(file);
      setGroups((prev) => [
        ...prev,
        { id: docUid(), name: file.name, pages: newPages },
      ]);
    } catch {
      setError("このPDFは現在編集できません");
      throw Error("PDFを読み込めませんでした");
    } finally {
      setLoading(false);
    }
  }

  useImperativeHandle(ref, () => ({
    open: async (files) => {
      if (loading) throw Error("読み込み中です");
      await loadPdf(files[0]);
    },
  }));
  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    const batch = Array.from(e.target.files ?? []);
    if (f) api.send(async () => batch, "pdf");
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) api.send(async () => [f], "pdf");
  }

  /* ── Group operations ── */

  function handleUpdatePages(groupId: string, pages: PdfPageItem[]) {
    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, pages } : g)),
    );
  }

  function handleSplit(groupId: string, splitIndex: number) {
    setGroups((prev) => {
      const idx = prev.findIndex((g) => g.id === groupId);
      if (idx < 0) return prev;
      const group = prev[idx];
      const part1 = group.pages.slice(0, splitIndex);
      const part2 = group.pages.slice(splitIndex);
      if (part2.length === 0) return prev;
      const base = group.name.replace(/\.pdf$/i, "");
      const newGroup: PdfDocGroup = {
        id: docUid(),
        name: `${base}_part2.pdf`,
        pages: part2,
      };
      const next = [...prev];
      next[idx] = { ...group, name: `${base}_part1.pdf`, pages: part1 };
      next.splice(idx + 1, 0, newGroup);
      return next;
    });
  }

  function handleDeleteGroup(groupId: string) {
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
  }

  /* ── Page move between groups ── */

  function handlePageMove(
    sourceGroupId: string,
    sourcePageIndex: number,
    targetGroupId: string,
    targetPosition: number,
  ) {
    setGroups((prev) => {
      const sourceGroup = prev.find((g) => g.id === sourceGroupId);
      if (!sourceGroup) return prev;

      const page = sourceGroup.pages[sourcePageIndex];
      if (!page) return prev;

      // Same-block reorder
      if (sourceGroupId === targetGroupId) {
        const next = [...prev];
        const idx = next.findIndex((g) => g.id === sourceGroupId);
        const pages = [...next[idx].pages];
        const [moved] = pages.splice(sourcePageIndex, 1);
        pages.splice(targetPosition, 0, moved);
        next[idx] = { ...next[idx], pages };
        return next;
      }

      // Cross-block move
      const newSourcePages = sourceGroup.pages.filter(
        (_, i) => i !== sourcePageIndex,
      );
      const targetGroup = prev.find((g) => g.id === targetGroupId);
      if (!targetGroup) return prev;

      const newTargetPages = [...targetGroup.pages];
      newTargetPages.splice(targetPosition, 0, page);

      let next = prev.map((g) => {
        if (g.id === sourceGroupId) return { ...g, pages: newSourcePages };
        if (g.id === targetGroupId) return { ...g, pages: newTargetPages };
        return g;
      });

      // Remove empty source group
      if (newSourcePages.length === 0) {
        next = next.filter((g) => g.id !== sourceGroupId);
      }

      return next;
    });
  }

  /* ── Download all as ZIP ── */

  async function downloadAll() {
    if (groups.length === 0) return;
    setDownloadingAll(true);
    setError("");
    try {
      if (groups.length === 1) {
        const bytes = await generateGroupPdf(groups[0]);
        const blob = new Blob([new Uint8Array(bytes)], {
          type: "application/pdf",
        });
        triggerDownload(
          URL.createObjectURL(blob),
          getOutputFilename(groups[0], 0, 1),
        );
        return;
      }
      const zip = new JSZip();
      for (let i = 0; i < groups.length; i++) {
        const bytes = await generateGroupPdf(groups[i]);
        zip.file(getOutputFilename(groups[i], i, groups.length), bytes);
      }
      const zipBlob = await zip.generateAsync({ type: "blob" });
      triggerDownload(URL.createObjectURL(zipBlob), "pdf_edited.zip");
    } catch {
      setError("一括ダウンロードに失敗しました");
    } finally {
      setDownloadingAll(false);
    }
  }

  /* ── Download all as individual PDFs ── */

  async function downloadAllPdfs() {
    if (groups.length === 0) return;
    setDownloadingAllPdfs(true);
    setError("");
    try {
      for (let i = 0; i < groups.length; i++) {
        const bytes = await generateGroupPdf(groups[i]);
        const blob = new Blob([new Uint8Array(bytes)], {
          type: "application/pdf",
        });
        triggerDownload(
          URL.createObjectURL(blob),
          getOutputFilename(groups[i], i, groups.length),
        );
      }
    } catch {
      setError("PDFの生成に失敗しました");
    } finally {
      setDownloadingAllPdfs(false);
    }
  }

  /* ── Render ── */

  return (
    <section className="board pdf-panel">
      <h2>PDF編集</h2>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,image/*"
        className="hidden"
        onChange={handleFileInput}
      />

      {groups.length === 0 ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ")
              fileInputRef.current?.click();
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 bg-white py-20 text-gray-400 transition hover:border-green-400 hover:bg-green-50 ${
            loading ? "pointer-events-none opacity-60" : ""
          }`}
        >
          <Files size={42} strokeWidth={1.5} />
          <span className="mt-3 text-sm">
            {loading ? "PDFを読み込んでいます…" : "PDF・画像を選択"}
          </span>
          {!loading && (
            <span className="mt-1 text-xs">またはここにドロップ</span>
          )}
        </div>
      ) : (
        <>
          {/* Global header */}
          <div className="line">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-gray-700">
                全{totalPages}ページ · PDF {groups.length}件
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                ＋ 追加
              </button>
            </div>
          </div>

          {/* PDF group blocks */}
          <div className="flex flex-col gap-4">
            {groups.map((group, i) => (
              <PdfGroupBlock
                key={group.id}
                group={group}
                groupIndex={i}
                totalGroups={groups.length}

                onPageMove={handlePageMove}
                onSplit={handleSplit}
                onDelete={handleDeleteGroup}
                onUpdatePages={handleUpdatePages}

                setError={setError}
              />
            ))}
          </div>

          {/* Global download all */}
          {hasMultiple && (
            <div className="mt-4 flex justify-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={downloadAll}
                disabled={downloadingAll || downloadingAllPdfs}
                className="whitespace-nowrap rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[12px] font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-40 sm:px-5 sm:py-3 sm:text-sm"
              >
                {downloadingAll ? "生成中…" : "ZIPで一括保存"}
              </button>
              <button
                type="button"
                onClick={downloadAllPdfs}
                disabled={downloadingAll || downloadingAllPdfs}
                className="whitespace-nowrap rounded-xl bg-green-600 px-3 py-2.5 text-[12px] font-medium text-white shadow-sm hover:bg-green-700 disabled:opacity-40 sm:px-5 sm:py-3 sm:text-sm"
              >
                {downloadingAllPdfs ? "生成中…" : "PDFを一括保存"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

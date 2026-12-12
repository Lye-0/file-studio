"use client";
import { useFeedback } from "./Feedback";
import ArrowProgress from "./ArrowProgress";
import { formatBytes } from "@/lib/utils/formatBytes";
import Thumbnail from "./Thumbnail";
import {
  useContext,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  FileOutput,
  LoaderCircle,
  GripVertical,
  ChevronDown,
  Layers,
  CircleAlert,
  Download,
  Plus,
  UploadCloud,
  X,
  Repeat2,
} from "lucide-react";
import { Transfer, type Receiver } from "./Transfer";
import { getTargets, getExt, normalizeExt } from "@/lib/formats";
import { convertFile } from "@/lib/convert";
import { asFile, message, pdfImages, stem, zipFiles } from "@/lib/workspace";
import { downloadBlob } from "@/lib/utils/download";

function formats(f: File) {
  const ext = normalizeExt(getExt(f.name));
  return getTargets(ext).filter((t) => t !== ext);
}
type Job = {
  file: File;
  target: string;
  range: string;
  error?: string;
  output?: File[];
  progress?: number;
};
export default function ConvertPanel({ ref }: { ref: Ref<Receiver> }) {
  const [jobs, set] = useState<Job[]>([]);
  const { ask, notify } = useFeedback();
  const api = useContext(Transfer)!;
  const picker = useRef<HTMLInputElement>(null);
  const [busy, start] = useState(false);
  const stop = useRef(false);
  useImperativeHandle(ref, () => ({
    open(files) {
      if (busy) throw Error("変換完了後に追加してください");
      set((old) => [
        ...old,
        ...files
          .filter((f) => !old.some((j) => j.file === f))
          .map((file) => ({ file, target: formats(file)[0], range: "" })),
      ]);
    },
  }));
  function update(file: File, patch: Partial<Job>) {
    set((list) => list.map((j) => (j.file === file ? { ...j, ...patch } : j)));
  }
  async function run(list: Job[]) {
    start(true);
    stop.current = false;
    const results: File[] = [];
    try {
      for (const { file, target, range } of list) {
        if (stop.current) break;
        update(file, { error: "", progress: 0, output: undefined });
        try {
          const output =
            getExt(file.name) === "pdf"
              ? await pdfImages(file, target, range, () => stop.current)
              : [
                  asFile(
                    await convertFile(file, target, {}, (p) =>
                      update(file, { progress: p * 100 }),
                    ),
                    stem(file.name) + "." + target,
                  ),
                ];
          if (stop.current) {
            update(file, { progress: undefined });
            break;
          }
          results.push(...output);
          update(file, { output, progress: 100 });
        } catch (e) {
          notify(message(e));
          update(file, { error: message(e), progress: undefined });
        }
      }
      if (results.length) {
        api.add(results);
        notify(results.length + "件の変換結果をファイルに追加しました");
      }
    } finally {
      start(false);
    }
  }
  const common = jobs.length
    ? formats(jobs[0].file).filter((t) =>
        jobs.every((j) => formats(j.file).includes(t)),
      )
    : [];
  const results = jobs.flatMap((j) => j.output ?? []);
  return (
    <section className="board">
      <div className="line">
        <h2>ファイル変換</h2>
        {!!jobs.length && (
          <button
            className="tool"
            onClick={() => picker.current?.click()}
            disabled={busy}
          >
            <Plus size={16} />
            追加
          </button>
        )}
      </div>
      <input
        ref={picker}
        type="file"
        hidden
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          api.send(async () => files, "convert");
          e.target.value = "";
        }}
      />
      {!jobs.length ? (
        <button className="drop-area" onClick={() => picker.current?.click()}>
          <span className="art">
            <span>JPG</span>
            <span>PDF</span>
            <i>
              <Repeat2 size={35} />
            </i>
          </span>
          <strong>ファイルをドロップ</strong>
          <small>画像・音声・PDF をまとめて変換できます</small>
          <span className="primary">
            <UploadCloud size={19} />
            ファイルを選択
          </span>
        </button>
      ) : (
        <>
          {jobs.length > 1 && !!common.length && (
            <label>
              まとめて指定{" "}
              <select
                disabled={busy}
                value=""
                onChange={(e) =>
                  set(
                    jobs.map((j) => ({
                      ...j,
                      target: e.target.value,
                      output: undefined,
                      error: "",
                      progress: undefined,
                    })),
                  )
                }
              >
                <option value="" disabled>
                  形式を選択
                </option>
                {common.map((t) => (
                  <option key={t} value={t}>
                    {t.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          )}

          {jobs.map(({ file, target, range, error, output, progress }, i) => {
            const running = progress !== undefined && !output && !error;
            const isPdf = getExt(file.name) === "pdf";
            return (
              <div className="job conversion" key={i}>
                <div className="line">
                  <b title={file.name}>{file.name}</b>
                  <small>{formatBytes(file.size)}</small>
                  <button
                    aria-label="変換一覧から外す"
                    disabled={busy}
                    onClick={() => set(jobs.filter((j) => j.file !== file))}
                  >
                    <X size={17} />
                  </button>
                </div>
                <div className="flow">
                  <div className="source-preview">
                    <Thumbnail file={file} />
                    <span>{getExt(file.name).toUpperCase()}</span>
                  </div>
                  <div className="flow-control">
                    <label>
                      <select
                        aria-label={file.name + " 出力形式"}
                        disabled={busy}
                        value={target}
                        onChange={(e) =>
                          update(file, {
                            target: e.target.value,
                            output: undefined,
                            error: "",
                            progress: undefined,
                          })
                        }
                      >
                        {formats(file).map((t) => (
                          <option value={t} key={t}>
                            {t.toUpperCase()}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={15} />
                    </label>
                    <ArrowProgress
                      active={running}
                      progress={output ? 100 : (progress ?? 0)}
                    />
                  </div>
                  {output?.length ? (
                    <div className="target-preview">
                      <Thumbnail file={output[0]} />
                      <span>{target.toUpperCase()}</span>
                    </div>
                  ) : (
                    <div className="target-empty" data-running={running}>
                      {running ? (
                        <LoaderCircle className="turn" />
                      ) : error ? (
                        <CircleAlert />
                      ) : (
                        <FileOutput />
                      )}
                      <small>
                        {running ? "変換中" : error ? "変換失敗" : "変換待ち"}
                      </small>
                    </div>
                  )}
                </div>
                {isPdf && (
                  <button
                    className="page-choice"
                    disabled={busy}
                    onClick={async () => {
                      const value = await ask({
                        title: "変換するページを選択",
                        action: "決定",
                        pdf: file,
                        range,
                      });
                      if (value !== null && value !== range)
                        update(file, {
                          range: value,
                          output: undefined,
                          progress: undefined,
                          error: "",
                        });
                    }}
                  >
                    <Layers size={16} />
                    ページを選択
                    <span>
                      {range
                        ? range.split(",").length + "ページ選択中"
                        : "すべて"}
                    </span>
                    <ChevronDown size={16} />
                  </button>
                )}
                {error && (
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => run([jobs[i]])}
                  >
                    再試行
                  </button>
                )}
                {output?.map((f) => (
                  <div key={f.name} className="line output-line">
                    <button
                      className="grip"
                      aria-label={f.name + " をドラッグして開く"}
                      onPointerDown={(e) =>
                        api.drag(e, async () => [f], f.name)
                      }
                      onClick={(e) => {
                        if (!e.detail) api.add([f]);
                      }}
                    >
                      <GripVertical size={19} />
                    </button>
                    {output.length > 1 && <Thumbnail file={f} />}
                    <b title={f.name}>{f.name}</b>
                    <small>{formatBytes(f.size)}</small>
                    <button
                      className="tool"
                      aria-label={f.name + " を保存"}
                      onClick={() => downloadBlob(f, f.name)}
                    >
                      <Download size={17} />
                      保存
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
          <div className="inline-tools conversion-actions">
            {busy ? (
              <button className="tool" onClick={() => (stop.current = true)}>
                現在の処理後に中止
              </button>
            ) : (
              <button className="primary" onClick={() => run(jobs)}>
                {jobs.length}件を変換
              </button>
            )}
            {results.length > 1 && (
              <>
                <button className="tool" onClick={() => zipFiles(results)}>
                  ZIP保存
                </button>
                {results.every((f) =>
                  [
                    "png",
                    "jpg",
                    "pdf",
                    "bmp",
                    "webp",
                    "avif",
                    "gif",
                    "tiff",
                  ].includes(getExt(f.name)),
                ) && (
                  <button
                    className="tool"
                    onClick={() => api.send(async () => results, "pdf")}
                  >
                    PDF編集で結合
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

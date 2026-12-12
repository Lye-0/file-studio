"use client";
import Choice from "./Choice";
import { closeAccordion } from "./accordion";
import MorphX from "./MorphX";
import Intake from "./Intake";
import OutputActions from "./OutputActions";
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
  ChevronDown,
  Layers,
  CircleAlert,
  Plus,
} from "lucide-react";
import { Transfer, type Receiver } from "./Transfer";
import { getTargets, getExt, normalizeExt } from "@/lib/formats";
import { convertFile } from "@/lib/convert";
import { asFile, message, pdfImages, stem } from "@/lib/workspace";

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
  const [excluded, exclude] = useState<Set<File>>(new Set());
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
    exclude(new Set());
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
        notify(results.length + "件の変換が完了しました");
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
  const all = jobs.flatMap((j) => j.output ?? []);
  const results =
    all.length === 1 ? all : all.filter((file) => !excluded.has(file));
  function resultRow(file: File, thumb = false) {
    return (
      <label className="line output-line" key={file.name}>
        {all.length > 1 && (
          <input
            type="checkbox"
            aria-label={file.name + " を出力"}
            checked={!excluded.has(file)}
            onChange={() =>
              exclude((prev) => {
                const next = new Set(prev);
                if (next.has(file)) next.delete(file);
                else next.add(file);
                return next;
              })
            }
          />
        )}
        {thumb && <Thumbnail file={file} />}
        <b title={file.name}>{file.name}</b>
        <small>{formatBytes(file.size)}</small>
      </label>
    );
  }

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
        <Intake kind="convert" pick={() => picker.current?.click()} />
      ) : (
        <>
          {jobs.length > 1 && !!common.length && (
            <label>
              まとめて指定{" "}
              <Choice
                aria-label="まとめて指定"
                disabled={busy}
                value=""
                onValueChange={(choice) =>
                  set(
                    jobs.map((j) => ({
                      ...j,
                      target: choice,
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
              </Choice>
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
                    <MorphX size={17} />
                  </button>
                </div>
                <div className="flow">
                  <div className="source-preview">
                    <Thumbnail file={file} />
                    <span>{getExt(file.name).toUpperCase()}</span>
                  </div>
                  <div className="flow-control">
                    <label>
                      <Choice
                        aria-label={file.name + " 出力形式"}
                        disabled={busy}
                        value={target}
                        onValueChange={(choice) =>
                          update(file, {
                            target: choice,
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
                      </Choice>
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
                {output?.length ? (
                  <div className="job-results">
                    {output.length === 1 ? (
                      resultRow(output[0])
                    ) : (
                      <details>
                        <summary onClick={closeAccordion}>
                          {output.length}件の変換結果
                        </summary>
                        {output.map((f) => resultRow(f, true))}
                      </details>
                    )}
                  </div>
                ) : null}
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
          {!busy && all.length > 1 && (
            <div className="line">
              <small>
                {all.length}件中 {results.length}件を出力
              </small>
              <button
                className="link"
                onClick={() =>
                  exclude(
                    results.length === all.length ? new Set(all) : new Set(),
                  )
                }
              >
                {results.length === all.length ? "すべて解除" : "すべて選択"}
              </button>
            </div>
          )}
          {!busy && all.length > 0 && (
            <OutputActions
              source={async () => results}
              count={results.length}
              disabled={!results.length}
            />
          )}
        </>
      )}
    </section>
  );
}

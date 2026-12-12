import MorphX from "./MorphX";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { Check, Info } from "lucide-react";
import { getPdfjs } from "@/lib/utils/pdfjs";
import { renderThumbnail } from "@/lib/pagePreview";

type Question = {
  title: string;
  action: string;
  description?: string;
  destructive?: boolean;
  name?: string;
  extension?: string;
  pdf?: File;
  range?: string;
};
type Request = Question & { resolve: (answer: string | null) => void };
type Ask = (q: Question) => Promise<string | null>;
const Feedback = createContext<{
  ask: Ask;
  notify: (s: string) => void;
} | null>(null);
export function useFeedback() {
  return useContext(Feedback)!;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [question, set] = useState<Request | null>(null);
  const [toasts, show] = useState<{ message: string; id: number }[]>([]);
  const sequence = useRef(0);
  function dismiss(id: number) {
    show((items) => items.filter((item) => item.id !== id));
  }

  const ask: Ask = (q) => new Promise((resolve) => set({ ...q, resolve }));
  function finish(value: string | null) {
    question?.resolve(value);
    set(null);
  }

  return (
    <Feedback.Provider
      value={{
        ask,
        notify: (message) => {
          if (message) {
            const id = ++sequence.current;
            show((items) =>
              [
                { message, id },
                ...items.filter((t) => t.message !== message),
              ].slice(0, 3),
            );
          }
        },
      }}
    >
      {children}
      <div className="studio feedback">
        {toasts.map((t, i) => (
          <Toast
            key={t.id}
            message={t.message}
            layer={i}
            dismiss={() => dismiss(t.id)}
          />
        ))}
        {question && <Popup q={question} finish={finish} />}
      </div>
    </Feedback.Provider>
  );
}
function Toast({
  message,
  dismiss,
  layer,
}: {
  message: string;
  dismiss: () => void;
  layer: number;
}) {
  const current = useRef(dismiss);
  useLayoutEffect(() => {
    current.current = dismiss;
  });
  useEffect(() => {
    const timer = setTimeout(() => current.current(), 4500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      className="flash-note"
      role="status"
      inert={layer > 0}
      style={{
        zIndex: 120 - layer,
        translate: "0 " + layer * 6 + "px",
        scale: 1 - 0.05 * layer,
      }}
    >
      <Info size={17} />
      <span>{message}</span>
      <button aria-label="通知を閉じる" onClick={dismiss}>
        <MorphX size={17} />
      </button>
    </div>
  );
}
function Popup({
  q,
  finish,
}: {
  q: Request;
  finish: (s: string | null) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [name, rename] = useState(q.name ?? "");
  const [n, count] = useState(0);
  const [picked, pick] = useState<number[]>(
    q.range ? q.range.split(",").map(Number) : [],
  );
  const [previews, setPreviews] = useState<Record<number, string>>({});
  const [problem, fail] = useState("");
  const [start, offset] = useState(0);
  const pdf = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  useLayoutEffect(() => {
    const dialog = modal.current!;
    if (!dialog.querySelector("input")) dialog.setAttribute("autofocus", "");
    dialog.showModal();
    dialog.querySelector("input")?.select();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    if (!q.pdf) return;
    let disposed = false,
      task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    async function load(file: File) {
      const lib = await getPdfjs(),
        data = await file.arrayBuffer();
      if (disposed) return;
      task = lib.getDocument({ data });
      const doc = await task.promise;
      if (disposed) return;
      pdf.current = doc;
      if (!q.range) pick(Array.from({ length: doc.numPages }, (_, i) => i + 1));
      count(doc.numPages);
    }
    void load(q.pdf).catch(() => {
      if (!disposed)
        fail("PDFを開けませんでした。別のファイルを選んでください。");
    });
    return () => {
      disposed = true;
      void task?.destroy();
    };
  }, [q]);
  useEffect(() => {
    const doc = pdf.current;
    if (!doc || !n) return;
    let disposed = false;
    async function draw(doc: import("pdfjs-dist").PDFDocumentProxy) {
      for (let i = start; i < Math.min(start + 12, n) && !disposed; i++) {
        try {
          const src = await renderThumbnail(doc, i, 200);
          if (!disposed) setPreviews((old) => ({ ...old, [i]: src }));
        } catch {
          if (!disposed) setPreviews((old) => ({ ...old, [i]: "" }));
        }
      }
    }
    void draw(doc);
    return () => {
      disposed = true;
    };
  }, [start, n]);
  const invalid =
    q.name !== undefined && (!name.trim() || /[\\/:*?"<>|]/.test(name));
  const selected =
    picked.length === n ? "" : [...picked].sort((a, b) => a - b).join(",");
  return (
    <dialog
      ref={modal}
      className={"popup" + (q.pdf ? " page-picker" : "")}
      aria-labelledby="question-title"
      onCancel={(e) => {
        e.preventDefault();
        finish(null);
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid)
            finish(
              q.pdf ? selected : q.name !== undefined ? name.trim() : "yes",
            );
        }}
      >
        <div className="popup-head">
          <h2 id="question-title">{q.title}</h2>
          <button
            type="button"
            aria-label="閉じる"
            onClick={() => finish(null)}
          >
            <MorphX size={19} />
          </button>
        </div>
        {q.description && <p>{q.description}</p>}
        {q.name !== undefined && (
          <>
            <label className="rename-field">
              <input
                aria-label="ファイル名"
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
              <span>.{q.extension}</span>
            </label>
            {invalid && (
              <p>ファイル名を入力してください。記号の一部は使えません。</p>
            )}
          </>
        )}
        {q.pdf && (
          <>
            <p>{q.pdf.name}</p>
            {n ? (
              <>
                <div className="pick-tools">
                  <button
                    className="link"
                    type="button"
                    onClick={() =>
                      pick(
                        picked.length === n
                          ? []
                          : Array.from({ length: n }, (_, i) => i + 1),
                      )
                    }
                  >
                    {picked.length === n ? "すべて解除" : "すべて選択"}
                  </button>
                  <small>
                    {n}ページ中 {picked.length}ページを選択
                  </small>
                </div>
                <div className="pick-grid" key={start}>
                  {Array.from(
                    { length: Math.min(12, n - start) },
                    (_, i) => start + i,
                  ).map((i) => {
                    const on = picked.includes(i + 1);
                    return (
                      <button
                        type="button"
                        key={i}
                        aria-label={i + 1 + "ページ目"}
                        aria-pressed={on}
                        onClick={() =>
                          pick(
                            on
                              ? picked.filter((x) => x !== i + 1)
                              : [...picked, i + 1],
                          )
                        }
                      >
                        <span>
                          {previews[i] ? (
                            <img draggable={false} alt="" src={previews[i]} />
                          ) : previews[i] === "" ? (
                            "表示不可"
                          ) : (
                            "…"
                          )}
                        </span>
                        {i + 1}
                        {on && <Check size={17} />}
                      </button>
                    );
                  })}
                </div>
                {n > 12 && (
                  <div className="pick-tools">
                    <button
                      type="button"
                      disabled={!start}
                      onClick={() => offset(start - 12)}
                    >
                      前の12枚
                    </button>
                    <span>
                      {start + 1} – {Math.min(n, start + 12)}
                    </span>
                    <button
                      type="button"
                      disabled={start + 12 >= n}
                      onClick={() => offset(start + 12)}
                    >
                      次の12枚
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p role="status">{problem || "ページを読み込んでいます…"}</p>
            )}
          </>
        )}
        <div className="popup-actions">
          <button className="tool" type="button" onClick={() => finish(null)}>
            キャンセル
          </button>
          <button
            className={q.destructive ? "primary remove" : "primary"}
            disabled={invalid || (!!q.pdf && !picked.length)}
          >
            {q.action}
          </button>
        </div>
      </form>
    </dialog>
  );
}

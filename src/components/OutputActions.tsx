import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  LoaderCircle,
  Share,
  Archive,
} from "lucide-react";
import { Result, type Source } from "./Transfer";
import { downloadBlob } from "@/lib/utils/download";
import { isFileShareSupported } from "@/lib/utils/share";
import { zipFiles, message } from "@/lib/workspace";
import { useFeedback } from "./Feedback";

type Props = {
  source: Source;
  count?: number;
  current?: Source;
  disabled?: boolean;
  progress?: number;
};
type Phase = "idle" | "preparing" | "done";

// All labels occupy the same grid cell. Changing phase never resizes the controls.
export default function OutputActions({
  source,
  count = 1,
  current,
  disabled = false,
  progress,
}: Props) {
  const { notify, ask } = useFeedback();
  const [share] = useState(isFileShareSupported);
  const [phase, set] = useState<Phase>("idle");
  const timer = useRef<number | undefined>(undefined);
  const menu = useRef<HTMLDetailsElement>(null);
  const multiple = count > 1;
  const [sharing, setSharing] = useState(false);
  const pending = phase === "preparing" || sharing;
  useEffect(() => {
    return () => {
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    if (!multiple) return;
    const close = (e: Event) => {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [multiple]);
  async function run(mode: "all" | "zip" | "current" | "share") {
    if (disabled || pending) return;
    if (menu.current) menu.current.open = false;
    if (mode === "share") setSharing(true);
    else {
      clearTimeout(timer.current);
      set("preparing");
    }
    try {
      const files = await (mode === "current" && current ? current : source)();
      if (!files.length) throw Error("出力するファイルがありません");
      if (mode === "share") {
        if (!navigator.canShare?.({ files }))
          throw Error(
            "この形式またはファイル数では共有できません。ダウンロードしてお試しください。",
          );
        if (navigator.userActivation && !navigator.userActivation.isActive) {
          const ok = await ask({
            title: "共有の準備ができました",
            description: files.length + "件を共有します。",
            action: "共有する",
          });
          if (!ok) return;
        }
        await navigator.share({ files });
        return;
      }
      if (mode === "zip") await zipFiles(files);
      else for (const f of files) downloadBlob(f, f.name);
      set("done");
      timer.current = window.setTimeout(() => set("idle"), 1600);
    } catch (err) {
      if (mode !== "share") set("idle");
      if (err instanceof Error && err.name === "AbortError") return;
      notify(
        err instanceof DOMException
          ? "処理できませんでした。もう一度お試しください。"
          : message(err),
      );
    } finally {
      if (mode === "share") setSharing(false);
    }
  }
  return (
    <div className="output-actions" data-phase={phase} data-share={share}>
      <Result source={source} disabled={disabled || pending} />
      <div className="download-group">
        <button
          type="button"
          className="download-main"
          aria-disabled={disabled || pending}
          disabled={disabled || phase === "preparing"}
          onClick={() => run("all")}
          aria-live="polite"
        >
          {phase === "preparing" && progress !== undefined && (
            <i style={{ width: Math.min(100, progress * 100) + "%" }} />
          )}
          <span key={phase}>
            {phase === "preparing" ? (
              <>
                <LoaderCircle className="turn" />
                準備中…
              </>
            ) : phase === "done" ? (
              <>
                <Check />
                ダウンロード開始
              </>
            ) : (
              <>
                <Download />
                {multiple ? "一括ダウンロード" : "ダウンロード"}
              </>
            )}
          </span>
        </button>
        {multiple && (
          <details
            ref={menu}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary aria-label="保存方法を選択">
              <ChevronDown size={16} />
            </summary>
            <div>
              <button
                type="button"
                disabled={pending || disabled}
                onClick={() => run("zip")}
              >
                <Archive />
                ZIP保存
              </button>
              {current && (
                <button
                  type="button"
                  disabled={pending || disabled}
                  onClick={() => run("current")}
                >
                  <Download />
                  このページだけ保存
                </button>
              )}
            </div>
          </details>
        )}
      </div>
      {share && (
        <button
          type="button"
          className="share-output"
          disabled={disabled || pending}
          aria-label="共有"
          title="共有"
          onClick={() => run("share")}
        >
          {sharing ? <LoaderCircle className="turn" /> : <Share />}
        </button>
      )}
    </div>
  );
}

import { createContext, useContext } from "react";
import { GripVertical, FolderPlus } from "lucide-react";
export type Receiver = { open: (files: File[]) => void | Promise<void> };
export type Source = () => Promise<File[]>;
export const Transfer = createContext<{
  drag: (
    e: React.PointerEvent,
    source: Source,
    title: string,
    item?: File,
  ) => void;
  send: (source: Source, goal?: string) => void;
  add: (files: File[]) => void;
} | null>(null);
export function Result({
  source,
  label = "ファイルに追加",
}: {
  source: Source;
  label?: string;
}) {
  const api = useContext(Transfer)!;
  return (
    <div className="inline-tools">
      <button
        type="button"
        className="grip"
        aria-label="結果をドラッグ、または押してファイルに追加"
        onPointerDown={(e) => api.drag(e, source, "作成したファイル")}
        onClick={(e) => {
          if (!e.detail) api.send(source);
        }}
      >
        <GripVertical size={19} />
      </button>
      <button type="button" className="tool" onClick={() => api.send(source)}>
        <FolderPlus size={17} />
        {label}
      </button>
    </div>
  );
}

import { createContext, useContext } from "react";
import { GripVertical } from "lucide-react";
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
export function Result({ source }: { source: Source }) {
  const api = useContext(Transfer)!;
  return (
    <button
      type="button"
      className="grip result-grip"
      title="ファイル一覧やタブへドラッグ"
      aria-label="結果をドラッグ、Enterで一覧へ"
      onPointerDown={(e) => api.drag(e, source, "編集結果")}
      onClick={(e) => {
        if (!e.detail) api.send(source);
      }}
    >
      <GripVertical size={19} />
    </button>
  );
}

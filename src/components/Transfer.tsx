import { createContext, useContext } from "react";
import { FolderPlus, GripVertical } from "lucide-react";
export type Receiver = { open: (files: File[]) => void | Promise<void> };
export type Source = () => Promise<File[]>;
export const Transfer = createContext<{
  drag: (
    e: React.PointerEvent,
    source: Source,
    title: string,
    item?: File,
  ) => void;
  send: (source: Source, goal: string) => void;
} | null>(null);
export function Result({
  source,
  disabled,
}: {
  source: Source;
  disabled?: boolean;
}) {
  const api = useContext(Transfer)!;
  return (
    <button
      type="button"
      disabled={disabled}
      className="grip result-grip"
      title="タップで一覧に追加・ドラッグで一覧や別のタブへ"
      aria-label="ファイル一覧に追加、またはドラッグして別のタブへ"
      onPointerDown={(e) => api.drag(e, source, "編集結果")}
      onClick={(e) => {
        if (!e.detail) api.send(source, "shelf");
      }}
    >
      <GripVertical size={12} />
      <FolderPlus size={19} />
    </button>
  );
}

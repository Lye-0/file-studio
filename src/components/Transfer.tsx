import { createContext, useContext } from "react";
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
      <svg
        viewBox="0 0 30 24"
        width="30"
        height="24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2 8h.01M2 12h.01M2 16h.01" strokeWidth="2.4" opacity=".7" />
        <path
          d="M8 18V6a2 2 0 0 1 2-2h5l3 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2Zm6-5h7m-3.5-3.5v7"
          strokeWidth="1.8"
        />
      </svg>
    </button>
  );
}

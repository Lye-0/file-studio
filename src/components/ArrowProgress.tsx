export default function ArrowProgress({
  progress,
  active,
}: {
  progress: number;
  active: boolean;
}) {
  const percent = Math.max(0, Math.min(active ? 94 : 100, progress));
  return (
    <div
      className="flow-arrow"
      aria-label={
        active ? "変換中" : progress === 100 ? "変換完了" : "変換方向"
      }
      role="img"
      data-running={active}
    >
      <span style={{ width: percent + "%" }} />
      {active && <i />}
    </div>
  );
}

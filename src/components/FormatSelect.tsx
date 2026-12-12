"use client";
import Choice from "./Choice";

export default function FormatSelect({
  targets,
  value,
  onChange,
  disabled,
  disabledTarget,
}: {
  targets: string[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  disabledTarget?: string;
}) {
  return (
    <Choice
      aria-label="出力形式"
      value={value}
      disabled={disabled || targets.length === 0}
      onValueChange={(choice) => onChange(choice)}
      className="w-20"
    >
      {targets.length === 0 && <option>—</option>}

      {targets.map((t) => (
        <option key={t} value={t} disabled={t === disabledTarget}>
          {t.toUpperCase()}
          {t === disabledTarget ? "（元の形式）" : ""}
        </option>
      ))}
    </Choice>
  );
}

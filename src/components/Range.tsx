export default function Range({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="value-range">
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={value + "%"}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
        style={{
          backgroundSize:
            (100 * (value - min)) / (max - min) + "% 5px, 100% 5px",
        }}
      />
      <output>{value}%</output>
    </label>
  );
}

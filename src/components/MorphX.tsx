// Adaptation of the Morphing X interaction (https://saurabhbhayana.com/close-buttons).
// Keep the resting icon recognizable on touch screens.
export default function MorphX({ size = 18 }: { size?: number }) {
  return (
    <span
      className="morph-x"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

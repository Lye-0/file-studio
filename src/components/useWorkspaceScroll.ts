import { useLayoutEffect, useRef } from "react";

function clampScroll() {
  const root = document.documentElement;
  const bottom = Math.max(0, root.scrollHeight - root.clientHeight);
  if (window.scrollY > bottom) {
    window.scrollTo({ top: bottom, behavior: "instant" });
  }
}

// A shorter document can leave WebKit scrolled beyond its end until the
// next touch. Observe the actual layout, including async changes in any tab.
export function useWorkspaceScroll() {
  const desk = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = desk.current!;
    let height = node.getBoundingClientRect().height;
    let frame = 0;
    const observer = new ResizeObserver(([entry]) => {
      const next =
        entry.borderBoxSize?.[0]?.blockSize ??
        node.getBoundingClientRect().height;
      if (next < height) {
        clampScroll();
        cancelAnimationFrame(frame);
        // Recheck after the browser has updated its scroll limits.
        frame = requestAnimationFrame(clampScroll);
      }
      height = next;
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return desk;
}

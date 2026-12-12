import type { MouseEvent } from "react";

// Clamp while closing, before WebKit paints the shorter document.
export function closeAccordion(event: MouseEvent<HTMLElement>) {
  const details = event.currentTarget.closest("details");
  if (!details?.open || event.defaultPrevented) return;
  event.preventDefault();
  const top = window.scrollY;
  details.open = false;
  const root = document.documentElement;
  const bottom = () => Math.max(0, root.scrollHeight - root.clientHeight);
  if (top > bottom()) {
    window.scrollTo({ top: bottom(), behavior: "instant" });
    requestAnimationFrame(() => {
      if (!details.open && window.scrollY > bottom())
        window.scrollTo({ top: bottom(), behavior: "instant" });
    });
  }
}

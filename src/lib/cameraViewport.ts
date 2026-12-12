// iOS standalone apps may keep scrolling the root despite overflow:hidden.
// Freeze the document, and size the top-layer camera from the visible viewport.
export function lockCameraViewport(dialog: HTMLDialogElement) {
  const root = document.documentElement;
  const body = document.body;
  const savedX = window.scrollX,
    savedY = window.scrollY;
  const restore: Array<() => void> = [];
  const set = (node: HTMLElement, properties: Record<string, string>) => {
    for (const [name, value] of Object.entries(properties)) {
      const previous = node.style.getPropertyValue(name);
      const priority = node.style.getPropertyPriority(name);
      node.style.setProperty(name, value);
      restore.push(() =>
        previous
          ? node.style.setProperty(name, previous, priority)
          : node.style.removeProperty(name),
      );
    }
  };
  set(root, {
    height: "100%",
    overflow: "hidden",
    "overscroll-behavior": "none",
    "scroll-behavior": "auto",
  });
  set(body, {
    position: "fixed",
    top: -savedY + "px",
    left: -savedX + "px",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    "overscroll-behavior": "none",
  });
  const viewport = window.visualViewport;
  const sync = () => {
    const width = Math.floor(
      Math.min(
        viewport?.width || Infinity,
        window.innerWidth,
        root.clientWidth || Infinity,
      ),
    );
    const height = Math.floor(
      Math.min(
        viewport?.height || Infinity,
        window.innerHeight,
        root.clientHeight || Infinity,
      ),
    );
    dialog.style.setProperty(
      "--camera-left",
      (viewport?.offsetLeft || 0) + "px",
    );
    dialog.style.setProperty("--camera-top", (viewport?.offsetTop || 0) + "px");
    dialog.style.setProperty("--camera-width", width + "px");
    dialog.style.setProperty("--camera-height", height + "px");
  };
  const stopRootScroll = () => {
    if (window.scrollX || window.scrollY)
      window.scrollTo({ left: 0, top: 0, behavior: "instant" });
    sync();
  };
  const canScroll = (target: EventTarget | null, delta: number) => {
    const panel =
      target instanceof Element
        ? target.closest<HTMLElement>(".cam-options")
        : null;
    if (!panel || !dialog.contains(panel) || !delta) return false;
    const bottom = panel.scrollHeight - panel.clientHeight;
    return (
      bottom > 0 &&
      (delta < 0 ? panel.scrollTop > 0 : panel.scrollTop < bottom - 1)
    );
  };
  let touchY = 0;
  const start = (event: TouchEvent) => {
    touchY = event.touches[0]?.clientY ?? 0;
  };
  const move = (event: TouchEvent) => {
    const next = event.touches[0]?.clientY ?? touchY;
    const delta = touchY - next;
    touchY = next;
    if (event.touches.length !== 1 || !canScroll(event.target, delta)) {
      if (event.cancelable) event.preventDefault();
    }
  };
  const wheel = (event: WheelEvent) => {
    if (!canScroll(event.target, event.deltaY) && event.cancelable)
      event.preventDefault();
  };
  document.addEventListener("touchstart", start, { passive: true });
  document.addEventListener("touchmove", move, { passive: false });
  document.addEventListener("wheel", wheel, { passive: false });
  window.addEventListener("scroll", stopRootScroll);
  window.addEventListener("resize", sync);
  viewport?.addEventListener("resize", sync);
  viewport?.addEventListener("scroll", sync);
  stopRootScroll();
  // Recheck after showModal/focus and the browser's first layout.
  const frame = requestAnimationFrame(stopRootScroll);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("touchstart", start);
    document.removeEventListener("touchmove", move);
    document.removeEventListener("wheel", wheel);
    window.removeEventListener("scroll", stopRootScroll);
    window.removeEventListener("resize", sync);
    viewport?.removeEventListener("resize", sync);
    viewport?.removeEventListener("scroll", sync);
    for (const undo of restore.reverse()) undo();
    window.scrollTo({ left: savedX, top: savedY, behavior: "instant" });
  };
}

// Called by the drag's own animation loop, so release/cancel stops scrolling too.
function velocity(point: number, start: number, end: number, band: number) {
  const edge = Math.min(band, (end - start) / 3);
  if (edge <= 0) return 0;
  const distance = Math.min(point - start, end - point);
  if (distance >= edge) return 0;
  const strength = Math.min(1, 1 - distance / edge);
  return (point < (start + end) / 2 ? -1 : 1) * strength ** 1.5;
}

export function dragScroll(header: Element | null, list?: HTMLElement | null) {
  let last = performance.now();
  return (x: number, y: number, time: number) => {
    const seconds = Math.max(0, Math.min(time - last, 40)) / 1000;
    last = time;
    if (!seconds) return;
    const viewport = window.visualViewport;
    const bottom = viewport
      ? viewport.offsetTop + viewport.height
      : innerHeight;
    const top = Math.max(
      viewport?.offsetTop ?? 0,
      header?.getBoundingClientRect().bottom ?? 0,
    );
    const under = document.elementFromPoint(x, y);
    // Let the user hold a file over a fixed tab or the shelf shortcut.
    if (under?.closest("header [data-drop]")) return;

    if (list && list.contains(under)) {
      const box = list.getBoundingClientRect();
      const horizontal = list.scrollWidth > list.clientWidth;
      const speed = horizontal
        ? velocity(x, box.left, box.right, 46)
        : velocity(y, Math.max(top, box.top), Math.min(bottom, box.bottom), 46);
      if (speed) {
        const axis = horizontal ? "scrollLeft" : "scrollTop";
        const before = list[axis];
        list[axis] += speed * 680 * seconds;
        if (before !== list[axis]) return;
      }
    }
    const speed = velocity(y, top, bottom, 84);
    if (speed)
      window.scrollBy({ top: speed * 900 * seconds, behavior: "instant" });
  };
}

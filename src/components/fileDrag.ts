import type { Source } from "./Transfer";

// Use fixed hit boxes in list coordinates. Moving the siblings during a drag
// must not move the boundaries that decide the insertion position.
export function fileDrag(
  e: React.PointerEvent,
  source: Source,
  title: string,
  send: (s: Source, goal: string) => void,
  tab: string,
  reorder?: (from: number, to: number) => void,
) {
  if (!e.isPrimary || e.button !== 0) return;
  const el = e.currentTarget as HTMLElement,
    pointer = e.pointerId;
  const row = el.closest<HTMLElement>(".entry,[data-page]");
  const list = row?.parentElement;
  const entries = Array.from(
    list?.querySelectorAll<HTMLElement>(".entry,[data-page]") ?? [],
  );
  const from = row ? entries.indexOf(row) : -1;
  const rect = row?.getBoundingClientRect();
  const ghost = row
    ? (row.cloneNode(true) as HTMLElement)
    : document.createElement("span");
  ghost.classList.add("drag-copy");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  if (rect) {
    ghost.style.width = rect.width + "px";
    ghost.style.height = rect.height + "px";
  } else ghost.textContent = title;
  const horizontal = !!list && getComputedStyle(list).flexDirection === "row";
  const start = list?.getBoundingClientRect();
  const initialScroll = horizontal ? list?.scrollLeft : list?.scrollTop;
  const boxes = entries.map((n) => n.getBoundingClientRect());
  const step =
    boxes.length < 2
      ? 0
      : horizontal
        ? boxes[1].left - boxes[0].left
        : boxes[1].top - boxes[0].top;
  let x = e.clientX,
    y = e.clientY,
    goal = "",
    to = from,
    animation = 0;
  let hovered: HTMLElement | null = null;
  function draw() {
    const inside =
      start &&
      x >= start.left &&
      x <= start.right &&
      y >= start.top &&
      y <= start.bottom;
    if (list && start && inside) {
      const pos = horizontal ? x : y,
        lo = horizontal ? start.left : start.top,
        hi = horizontal ? start.right : start.bottom;
      const delta = pos < lo + 22 ? -6 : pos > hi - 22 ? 6 : 0;
      if (horizontal) list.scrollLeft += delta;
      else list.scrollTop += delta;
    }
    const distance = list
      ? (horizontal ? list.scrollLeft : list.scrollTop) - (initialScroll ?? 0)
      : 0;
    to = from;
    if (inside && rect && step) {
      const center = horizontal ? e.clientX : e.clientY;
      const pos = horizontal ? x : y;
      to = Math.max(
        0,
        Math.min(
          entries.length - 1,
          from + Math.round((pos + distance - center) / step),
        ),
      );
    }
    entries.forEach((n, i) => {
      const shift =
        from < i && i <= to ? -step : to <= i && i < from ? step : 0;
      n.style.translate = horizontal ? shift + "px 0" : "0 " + shift + "px";
    });
    const left = x - (rect ? e.clientX - rect.left : -8),
      top = y - (rect ? e.clientY - rect.top : -8);

    const target = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>("[data-drop]");
    const origin = row?.classList.contains("entry") ? "shelf" : tab;
    const hit = target?.dataset.drop === origin ? null : target;
    const nav = hit?.closest("nav");
    const dx = nav
      ? Math.max(
          8,
          Math.min(
            innerWidth - ghost.offsetWidth - 8,
            x - ghost.offsetWidth / 2,
          ),
        )
      : left;
    const dy = nav ? nav.getBoundingClientRect().bottom + 48 : top;
    ghost.style.transform = "translate3d(" + dx + "px," + dy + "px,0)";

    if (hovered !== hit) {
      hovered?.removeAttribute("data-receive");
      hovered = hit ?? null;
      if (hovered && (!row || hovered.dataset.drop !== "shelf"))
        hovered.dataset.receive = "true";
    }
    goal = inside ? "" : (hit?.dataset.drop ?? "");
    animation = requestAnimationFrame(draw);
  }
  function move(ev: PointerEvent) {
    if (ev.pointerId !== pointer) return;
    x = ev.clientX;
    y = ev.clientY;
    if (ghost.isConnected || Math.hypot(x - e.clientX, y - e.clientY) < 5)
      return;
    document.body.classList.add("dragging-file");
    if (row?.classList.contains("entry"))
      document.body.classList.add("dragging-entry");
    document.querySelector(".studio")!.append(ghost);
    if (row) row.style.visibility = "hidden";
    draw();
  }
  function end(ev?: PointerEvent) {
    if (ev && ev.pointerId !== pointer) return;
    const moved = ghost.isConnected;
    if (moved && ev) {
      cancelAnimationFrame(animation);
      x = ev.clientX;
      y = ev.clientY;
      draw();
    }
    cancelAnimationFrame(animation);
    hovered?.removeAttribute("data-receive");
    ghost.remove();
    document.body.classList.remove("dragging-file", "dragging-entry");
    if (row) row.style.visibility = "";
    entries.forEach((n) => (n.style.translate = ""));
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", end);
    el.removeEventListener("lostpointercapture", cancel);
    window.removeEventListener("blur", cancel);
    window.removeEventListener("keydown", escape);
    if (!ev) return;
    if (!moved) {
      if (
        !row &&
        Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5 &&
        el.contains(document.elementFromPoint(ev.clientX, ev.clientY))
      )
        send(source, "shelf");
    } else if (to !== from) reorder?.(from, to);
    else if (
      goal &&
      !(row && goal === (row.hasAttribute("data-page") ? "scan" : "shelf"))
    )
      send(source, goal);
  }
  function cancel() {
    end();
  }
  function escape(ev: KeyboardEvent) {
    if (ev.key === "Escape") cancel();
  }
  el.setPointerCapture(pointer);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", end);
  el.addEventListener("lostpointercapture", cancel);
  window.addEventListener("blur", cancel);
  window.addEventListener("keydown", escape);
}

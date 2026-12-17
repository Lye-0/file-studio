import { dragScroll } from "./dragScroll";
import type { Source } from "./Transfer";

// Keep selected files in shelf order, even if grabbed in the middle.
export function dragOrder(
  count: number,
  moving: Set<number>,
  from: number,
  to: number,
) {
  const order = Array.from({ length: count }, (_, i) => i);
  if (from === to) return order;
  const rest = order.filter((i) => !moving.has(i));
  const insert = rest.filter((i) => i < to || (to > from && i === to)).length;
  rest.splice(insert, 0, ...order.filter((i) => moving.has(i)));
  return rest;
}

function groupGhost(rows: HTMLElement[], grabbed: HTMLElement) {
  const card = document.createElement("div");
  card.className = "drag-stack";
  const stack = [grabbed, ...rows.filter((row) => row !== grabbed)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bounds = grabbed.parentElement!.getBoundingClientRect();
  const sources: { tile: HTMLElement; rect: DOMRect; extra: boolean }[] = [];
  stack.forEach((row, i) => {
    const thumb = row.querySelector<HTMLElement>(".thumb");
    if (!thumb) return;
    const rect = thumb.getBoundingClientRect();
    const visible =
      rect.right > bounds.left &&
      rect.left < bounds.right &&
      rect.top < bounds.bottom &&
      rect.bottom > bounds.top;
    if (i >= 3 && (!visible || reduced)) return;
    const tile = thumb.cloneNode(true) as HTMLElement;
    tile.style.zIndex = String(Math.max(0, 3 - i));
    tile.style.transform =
      [
        "rotate(5deg)",
        "translate(-7px,3px) rotate(-8deg)",
        "translate(6px,-3px) rotate(12deg)",
      ][i] ?? "none";
    card.append(tile);
    if (!reduced) sources.push({ tile, rect, extra: i >= 3 });
  });
  const count = document.createElement("strong");
  count.textContent = rows.length + "件";
  card.append(count);
  function gather() {
    if (reduced) return;
    const dest = card.getBoundingClientRect();
    for (const { tile, rect, extra } of sources) {
      const x = rect.left + rect.width / 2 - dest.left - dest.width / 2;
      const y = rect.top + rect.height / 2 - dest.top - dest.height / 2;
      const flight = tile.animate(
        [
          {
            transform:
              "translate(" +
              x +
              "px," +
              y +
              "px) scale(" +
              rect.width / dest.width +
              ")",
          },
          { transform: tile.style.transform, opacity: extra ? 0 : 1 },
        ],
        { duration: 230, easing: "cubic-bezier(.18,.82,.24,1)" },
      );
      if (extra) flight.onfinish = () => tile.remove();
    }
    count.animate(
      [
        { opacity: 0, transform: "scale(.65)" },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration: 140, delay: 75, fill: "backwards" },
    );
  }
  return { card, gather };
}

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
  const header = el.closest(".studio")?.querySelector("header");
  const group =
    row?.dataset.chosen === "true"
      ? entries.filter((n) => n.dataset.chosen === "true")
      : row
        ? [row]
        : [];
  const selectedRows = new Set(group);
  const moving = new Set(
    entries.flatMap((n, i) => (selectedRows.has(n) ? [i] : [])),
  );
  const bundle = group.length > 1 && row ? groupGhost(group, row) : null;
  const ghost = bundle
    ? bundle.card
    : row
      ? (row.cloneNode(true) as HTMLElement)
      : document.createElement("span");
  ghost.classList.add("drag-copy");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  if (bundle) {
    ghost.title = title;
  } else if (rect) {
    ghost.style.width = rect.width + "px";
    ghost.style.height = rect.height + "px";
  } else ghost.textContent = title;
  const horizontal = !!list && getComputedStyle(list).flexDirection === "row";
  const start = list?.getBoundingClientRect();
  const scroll = dragScroll(header ?? null, list);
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
  let lastTo = from;
  function draw(time?: number) {
    if (time !== undefined) scroll(x, y, time);
    // The shelf can scroll out of view, or stick to the header. Hit test
    // against its current position, including after wheel/trackpad scrolling.
    const under = document.elementFromPoint(x, y);
    const inside = list?.contains(under);
    const current = list?.getBoundingClientRect();
    const distance =
      list && current && start
        ? (horizontal
            ? list.scrollLeft + start.left - current.left
            : list.scrollTop + start.top - current.top) - (initialScroll ?? 0)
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
    if (lastTo !== to) {
      dragOrder(entries.length, moving, from, to).forEach((original, slot) => {
        const shift = (slot - original) * step;
        entries[original].style.translate = horizontal
          ? shift + "px 0"
          : "0 " + shift + "px";
      });
      lastTo = to;
    }
    const left = bundle
        ? x - ghost.offsetWidth / 2
        : x - (rect ? e.clientX - rect.left : -8),
      top = bundle
        ? y - ghost.offsetHeight - 14
        : y - (rect ? e.clientY - rect.top : -8);
    const target = under?.closest<HTMLElement>("[data-drop]");
    const origin = row?.classList.contains("entry") ? "shelf" : tab;
    const hit = target?.dataset.drop === origin ? null : target;
    const nav = hit?.closest("nav");
    const dx = nav
      ? Math.max(
          8,
          Math.min(
            innerWidth - ghost.offsetWidth - (bundle ? 24 : 8),
            x - ghost.offsetWidth / 2,
          ),
        )
      : bundle
        ? Math.max(16, Math.min(innerWidth - ghost.offsetWidth - 24, left))
        : left;
    // Keep the stack clear of the tab labels as the pointer moves up to them.
    const dy = bundle
      ? Math.max(
          (header?.getBoundingClientRect().bottom ?? 0) + 38,
          Math.min(innerHeight - ghost.offsetHeight - 16, top),
        )
      : nav
        ? nav.getBoundingClientRect().bottom + 48
        : top;
    ghost.style.transform = "translate3d(" + dx + "px," + dy + "px,0)";

    if (hovered !== hit) {
      hovered?.removeAttribute("data-receive");
      hovered = hit ?? null;
      if (hovered) hovered.dataset.receive = "true";
    }
    if (list)
      list.toggleAttribute("data-sorting", !!inside && entries.length > 1);
    goal = inside ? "" : (hit?.dataset.drop ?? "");
    ghost.toggleAttribute("data-can-drop", !!goal);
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
    group.forEach((n) => (n.style.visibility = "hidden"));
    draw();
    bundle?.gather();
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
    list?.removeAttribute("data-sorting");
    ghost.remove();
    document.body.classList.remove("dragging-file", "dragging-entry");
    group.forEach((n) => (n.style.visibility = ""));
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

type Move = (from: string, index: number, to: string, position: number) => void;

// Keep the grid in normal flow and move the page previews within their slots.
export function dragPdf(
  e: React.PointerEvent<HTMLButtonElement>,
  from: string,
  index: number,
  move: Move,
) {
  if (!e.isPrimary || e.button !== 0) return;
  const el = e.currentTarget,
    id = e.pointerId,
    card = el.closest<HTMLElement>(".pdf-tile")!,
    rect = card.getBoundingClientRect();
  const copy = card.cloneNode(true) as HTMLElement;
  copy.inert = true;
  copy.classList.add("floating-page");
  copy.style.width = rect.width + "px";
  copy.style.height = rect.height + "px";
  const grid = card.parentElement!;
  const items = Array.from(grid.querySelectorAll<HTMLElement>(".pdf-tile"));
  const boxes = items.map((n) => n.getBoundingClientRect());
  let x = e.clientX,
    y = e.clientY,
    raf = 0,
    target = "",
    position = index,
    marker: HTMLElement | null = null;
  let receiving: HTMLElement | null = null;
  function paint() {
    const top = document
      .querySelector("header")!
      .getBoundingClientRect().bottom;
    if (y > innerHeight - 45) window.scrollBy(0, 9);
    else if (y < top + 40) window.scrollBy(0, -9);
    copy.style.transform =
      "translate3d(" +
      (x - e.clientX + rect.x) +
      "px," +
      (y - e.clientY + rect.y) +
      "px,0) rotate(3deg)";
    const hit = document.elementFromPoint(x, y);
    const dest = hit?.closest<HTMLElement>("[data-pdf-grid]");
    if (receiving !== dest) {
      receiving?.removeAttribute("data-sorting");
      receiving = dest ?? null;
      receiving?.setAttribute("data-sorting", "");
    }
    target = dest?.dataset.pdfGrid ?? "";
    marker?.removeAttribute("data-insert");
    position = index;
    if (dest) {
      const cards = Array.from(dest.querySelectorAll<HTMLElement>(".pdf-tile"));
      let distance = Infinity;
      cards.forEach((node, i) => {
        const b = node.getBoundingClientRect();
        const d =
          (x - b.left - b.width / 2) ** 2 + (y - b.top - b.height / 2) ** 2;
        if (d < distance) {
          distance = d;
          position = i;
        }
      });
      if (target !== from) {
        marker = cards[position];
        const b = marker.getBoundingClientRect();
        const after = x > b.left + b.width / 2;
        marker.dataset.insert = after ? "after" : "before";
        if (after) position++;
      }
    }
    items.forEach((node, i) => {
      const j =
        target !== from
          ? i
          : index < i && i <= position
            ? i - 1
            : position <= i && i < index
              ? i + 1
              : i;
      node.style.setProperty("--shift-x", boxes[j].left - boxes[i].left + "px");
      node.style.setProperty("--shift-y", boxes[j].top - boxes[i].top + "px");
    });
    raf = requestAnimationFrame(paint);
  }
  function follow(ev: PointerEvent) {
    if (ev.pointerId !== id) return;
    x = ev.clientX;
    y = ev.clientY;
    if (copy.isConnected || Math.hypot(x - e.clientX, y - e.clientY) < 4)
      return;
    card.closest(".studio")!.append(copy);
    grid.classList.add("sorting");
    card.classList.add("lifted");
    paint();
  }
  function end(ev?: PointerEvent) {
    if (ev && ev.pointerId !== id) return;
    cancelAnimationFrame(raf);
    if (ev && copy.isConnected) {
      x = ev.clientX;
      y = ev.clientY;
      paint();
      cancelAnimationFrame(raf);
    }
    marker?.removeAttribute("data-insert");
    if (copy.isConnected) {
      const suppress = (e: MouseEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      el.addEventListener("click", suppress, { capture: true, once: true });
      setTimeout(() => el.removeEventListener("click", suppress, true), 0);
    }
    receiving?.removeAttribute("data-sorting");
    copy.remove();
    grid.classList.remove("sorting");
    card.classList.remove("lifted");
    items.forEach((n) => {
      n.style.removeProperty("--shift-x");
      n.style.removeProperty("--shift-y");
    });
    el.removeEventListener("pointermove", follow);
    el.removeEventListener("pointerup", end);
    el.removeEventListener("lostpointercapture", cancel);
    window.removeEventListener("keydown", escape);
    window.removeEventListener("blur", cancel);
    if (ev && target && (target !== from || position !== index))
      move(from, index, target, position);
  }
  function cancel() {
    end();
  }
  function escape(ev: KeyboardEvent) {
    if (ev.key === "Escape") cancel();
  }
  el.setPointerCapture(id);
  el.addEventListener("pointermove", follow);
  el.addEventListener("pointerup", end);
  el.addEventListener("lostpointercapture", cancel);
  window.addEventListener("keydown", escape);
  window.addEventListener("blur", cancel);
}

"use client";

import {
  Children,
  isValidElement,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

type Props = {
  "aria-label": string;
  value: string | number;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  onValueChange: (value: string) => void;
};

export default function Choice({
  value,
  disabled,
  className = "",
  children,
  onValueChange,
  "aria-label": label,
}: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [cursor, highlight] = useState<number | null>(null);
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  const search = useRef({ text: "", time: 0 });
  const options = Children.toArray(children).flatMap((child) => {
    if (
      !isValidElement<{
        children: ReactNode;
        value?: string | number;
        disabled?: boolean;
      }>(child)
    )
      return [];
    const text = Children.toArray(child.props.children).join("");
    return [
      {
        text,
        value: String(child.props.value ?? text),
        disabled: child.props.disabled,
      },
    ];
  });
  const selected = options.findIndex((o) => o.value === String(value));
  const open = cursor !== null;
  const enabled = options
    .map((o, i) => (o.disabled ? -1 : i))
    .filter((i) => i >= 0);
  function show(next: number) {
    const el = button.current!;
    setLayer(
      el.closest<HTMLElement>("[popover],dialog,.studio") ?? document.body,
    );
    highlight(next);
  }
  function choose(i: number) {
    const item = options[i];
    if (!item || item.disabled) return;
    highlight(null);
    button.current?.focus({ preventScroll: true });
    if (i !== selected) onValueChange(item.value);
  }
  useLayoutEffect(() => {
    if (!open || !layer) return;
    const el = button.current!,
      list = menu.current!;
    function position() {
      const r = el.getBoundingClientRect();
      if (
        el.matches(":disabled") ||
        !r.width ||
        r.bottom <= 0 ||
        r.top >= innerHeight
      ) {
        highlight(null);
        return;
      }
      const width = Math.min(innerWidth - 24, Math.max(176, r.width));
      const below = innerHeight - r.bottom - 18,
        above = r.top - 18;
      const up = below < Math.min(300, list.scrollHeight + 2) && above > below;
      Object.assign(list.style, {
        width: width + "px",
        left: Math.max(12, Math.min(innerWidth - width - 12, r.left)) + "px",
        maxHeight: Math.min(300, Math.max(60, up ? above : below)) + "px",
        top: up ? "auto" : r.bottom + 6 + "px",
        bottom: up ? innerHeight - r.top + 6 + "px" : "auto",
        transformOrigin: up ? "bottom" : "top",
      });
    }
    function outside(e: Event) {
      const node = e.target as Node;
      if (!el.contains(node) && !list.contains(node)) highlight(null);
    }
    function escape(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        highlight(null);
      }
    }
    function scroll(e: Event) {
      if (e.target !== list) position();
    }
    position();
    window.addEventListener("resize", position);
    document.addEventListener("scroll", scroll, true);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", scroll, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open, layer]);
  useLayoutEffect(() => {
    const list = menu.current;
    if (!list || cursor === null) return;
    const item = list.children[cursor] as HTMLElement | undefined;
    if (!item) return;
    const top = item.offsetTop - 5,
      bottom = item.offsetTop + item.offsetHeight + 5;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }, [cursor]);
  function key(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "Tab") {
      highlight(null);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
    const i = enabled.indexOf(cursor ?? selected);
    let next = enabled[0];
    switch (e.key) {
      case "Enter":
      case " ":
        e.preventDefault();
        if (cursor !== null) choose(cursor);
        else show(enabled.includes(selected) ? selected : enabled[0]);
        return;
      case "ArrowDown":
        next = enabled[Math.min(enabled.length - 1, i + 1)];
        break;
      case "ArrowUp":
        next = enabled[i < 0 ? enabled.length - 1 : Math.max(0, i - 1)];
        break;
      case "Home":
        break;
      case "End":
        next = enabled[enabled.length - 1];
        break;
      default: {
        if (e.key.length !== 1) return;
        const now = performance.now();
        const text =
          (now - search.current.time < 650 ? search.current.text : "") +
          e.key.toLowerCase();
        search.current = { text, time: now };
        const match = enabled.find((j) =>
          options[j].text.toLowerCase().startsWith(text),
        );
        if (match === undefined) return;
        next = match;
      }
    }
    e.preventDefault();
    show(next);
  }
  return (
    <>
      <button
        type="button"
        ref={button}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + "-" + cursor : undefined}
        className={"choice " + className}
        disabled={disabled || !enabled.length}
        onKeyDown={key}
        onClick={() =>
          open
            ? highlight(null)
            : show(enabled.includes(selected) ? selected : enabled[0])
        }
      >
        <span>{options[selected]?.text ?? options[0]?.text}</span>
        <ChevronDown size={15} aria-hidden />
      </button>
      {open &&
        layer &&
        createPortal(
          <div
            className="choice-list"
            ref={menu}
            role="listbox"
            aria-label={label}
            id={id}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
          >
            {options.map((o, i) => (
              <div
                role="option"
                key={o.value}
                id={id + "-" + i}
                aria-selected={selected === i}
                aria-disabled={o.disabled}
                data-current={cursor === i}
                onClick={() => choose(i)}
              >
                <span>{o.text}</span>
                {selected === i && <Check size={16} aria-hidden />}
              </div>
            ))}
          </div>,
          layer,
        )}
    </>
  );
}

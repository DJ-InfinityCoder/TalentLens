"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

type Option = string | { value: string; label: string };

export function SelectField({
  options, label, value, defaultValue = "", onValueChange, name, disabled,
}: {
  options: readonly Option[];
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  disabled?: boolean;
}) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const selected = value ?? uncontrolledValue;
  const items = options.map((option) => typeof option === "string" ? { value: option, label: option } : option);
  const selectedLabel = items.find((item) => item.value === selected)?.label;

  useEffect(() => {
    if (!open) return;
    const choice = menu.current?.querySelector<HTMLButtonElement>('button[aria-checked="true"]')
      ?? menu.current?.querySelector<HTMLButtonElement>("button");
    choice?.focus({ preventScroll: true });
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function choose(next: string) {
    if (value === undefined) setUncontrolledValue(next);
    onValueChange?.(next);
    setOpen(false);
    trigger.current?.focus();
  }

  function handleMenuKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const choices = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    if (!choices.length) return;
    const active = choices.findIndex((item) => item === document.activeElement);
    const index = event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1
      : event.key === "ArrowDown" ? (active + 1) % choices.length
      : active <= 0 ? choices.length - 1 : active - 1;
    choices[index].focus();
  }

  return (
    <div className="workspace-select-field" ref={container} onKeyDown={handleMenuKeys}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      {name && <input type="hidden" name={name} value={selected} disabled={disabled} />}
      <button type="button" ref={trigger} className="secondary workspace-select" aria-label={label}
        aria-expanded={open} aria-haspopup="menu" aria-controls={open ? menuId : undefined}
        disabled={disabled} onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(true);
          }
        }}>
        <span className="workspace-select-value">{selectedLabel ?? "Choose an option"}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="workspace-select-menu" id={menuId} ref={menu} role="menu" aria-label={label}>
          {items.map((item) => (
            <button type="button" className="secondary workspace-select-option" role="menuitemradio" key={item.value}
              aria-checked={item.value === selected} onClick={() => choose(item.value)}>
              <span>{item.label}</span>
              {item.value === selected && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

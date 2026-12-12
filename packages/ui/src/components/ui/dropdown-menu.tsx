import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type {
  ButtonHTMLAttributes,
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
} from "react";

import { Icon } from "../../Icon.js";
import { cn } from "../../lib/utils.js";

export interface DropdownMenuOption {
  value: string;
  label: string;
  /** Secondary line under the label (role, email, property). */
  description?: string;
  disabled?: boolean;
  /** Optional leading glyph/avatar. */
  leading?: ReactNode;
}

export interface DropdownMenuGroup {
  /** Optional uppercase group caption. */
  label?: string;
  items: ReadonlyArray<DropdownMenuOption>;
}

export interface DropdownMenuProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value" | "onChange" | "children" | "type"> {
  /** Selected option value (controlled). */
  value: string;
  onValueChange: (value: string) => void;
  groups: ReadonlyArray<DropdownMenuGroup>;
  placeholder?: string;
  /** Panel alignment against the trigger. */
  align?: "start" | "end";
  panelClassName?: string;
}

/**
 * Keyboard stepping for the listbox. Exported for tests; not part of the
 * package index. Disabled options are skipped and next/prev wrap.
 */
export function stepOption(
  options: ReadonlyArray<DropdownMenuOption>,
  currentValue: string | null,
  step: "next" | "prev" | "first" | "last",
): string | null {
  const enabled = options.filter((option) => !option.disabled);
  if (enabled.length === 0) return null;
  if (step === "first") return enabled[0]?.value ?? null;
  if (step === "last") return enabled[enabled.length - 1]?.value ?? null;
  const currentIndex = enabled.findIndex((option) => option.value === currentValue);
  if (currentIndex < 0) {
    return step === "next" ? (enabled[0]?.value ?? null) : (enabled[enabled.length - 1]?.value ?? null);
  }
  const delta = step === "next" ? 1 : -1;
  const nextIndex = (currentIndex + delta + enabled.length) % enabled.length;
  return enabled[nextIndex]?.value ?? null;
}

interface PanelPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

/** `useLayoutEffect` warns during SSR; measurement only matters in a DOM. */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * shadcn-style custom listbox: button trigger, portalled panel, grouped options,
 * selected check, full keyboard support (Up/Down/Home/End/Enter/Escape),
 * click-outside dismissal and a panel that scrolls inside itself.
 *
 * Rendered inline (trigger) plus a portal (panel) so a card's `transform` can
 * never clip the overlay. Falls back to inline rendering without a DOM.
 */
export function DropdownMenu({
  value,
  onValueChange,
  groups,
  placeholder = "Select",
  align = "start",
  panelClassName,
  className,
  disabled,
  id,
  onKeyDown,
  ...triggerProps
}: DropdownMenuProps) {
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<string | null>(null);
  const [panelPosition, setPanelPosition] = useState<PanelPosition | null>(null);

  const options = useMemo(
    () => groups.flatMap((group) => group.items),
    [groups],
  );

  const idByValue = useMemo(() => {
    const map = new Map<string, string>();
    let index = 0;
    for (const group of groups) {
      for (const item of group.items) {
        map.set(item.value, `${listboxId}-option-${index}`);
        index += 1;
      }
    }
    return map;
  }, [groups, listboxId]);

  const selected = options.find((option) => option.value === value);

  const closeMenu = useCallback((returnFocus = true) => {
    setOpen(false);
    setActiveValue(null);
    setPanelPosition(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openMenu = useCallback(
    (prefer: "selected" | "first" | "last") => {
      if (disabled) return;
      const next =
        prefer === "selected"
          ? (options.find((option) => option.value === value && !option.disabled)?.value ??
            stepOption(options, value, "first"))
          : stepOption(options, value, prefer);
      setActiveValue(next);
      setOpen(true);
    },
    [disabled, options, value],
  );

  const updatePosition = useCallback(() => {
    if (typeof window === "undefined") return;
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;

    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = 8;
    const gap = 6;
    const width = Math.min(
      Math.max(rect.width, 220),
      Math.min(380, viewportWidth - margin * 2),
    );
    const spaceBelow = viewportHeight - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(320, openUp ? spaceAbove : spaceBelow));
    const height = Math.min(panel.scrollHeight + 2, maxHeight);
    let left = align === "end" ? rect.right - width : rect.left;
    left = Math.max(margin, Math.min(left, viewportWidth - width - margin));
    const top = openUp ? Math.max(margin, rect.top - gap - height) : rect.bottom + gap;

    setPanelPosition({ left, top, width, maxHeight });
  }, [align]);

  // Focus the panel once it is measured and visible so arrow keys land on the
  // listbox, not the page.
  useEffect(() => {
    if (open && panelPosition) panelRef.current?.focus();
  }, [open, panelPosition]);

  useIsomorphicLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = (): void => updatePosition();
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      closeMenu(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, closeMenu]);

  const choose = useCallback(
    (next: string) => {
      onValueChange(next);
      closeMenu(true);
    },
    [onValueChange, closeMenu],
  );

  const scrollOptionIntoView = useCallback(
    (optionValue: string | null) => {
      if (!optionValue) return;
      const optionId = idByValue.get(optionValue);
      if (!optionId) return;
      const node = document.getElementById(optionId);
      if (node && typeof node.scrollIntoView === "function") {
        node.scrollIntoView({ block: "nearest" });
      }
    },
    [idByValue],
  );

  const moveActive = useCallback(
    (step: "next" | "prev" | "first" | "last") => {
      const next = stepOption(options, activeValue, step);
      setActiveValue(next);
      scrollOptionIntoView(next);
    },
    [options, activeValue, scrollOptionIntoView],
  );

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive("next");
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive("prev");
        break;
      case "Home":
        event.preventDefault();
        moveActive("first");
        break;
      case "End":
        event.preventDefault();
        moveActive("last");
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (activeValue) choose(activeValue);
        break;
      case "Escape":
        event.preventDefault();
        closeMenu(true);
        break;
      case "Tab":
        event.preventDefault();
        closeMenu(true);
        break;
      default:
        break;
    }
  };

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (open) moveActive("next");
      else openMenu("selected");
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (open) moveActive("prev");
      else openMenu("last");
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      closeMenu(true);
    }
  };

  const panelStyle: CSSProperties = panelPosition
    ? {
        left: panelPosition.left,
        top: panelPosition.top,
        width: panelPosition.width,
        maxHeight: panelPosition.maxHeight,
      }
    : { visibility: "hidden" };

  const panel = (
    <div
      ref={panelRef}
      id={listboxId}
      role="listbox"
      tabIndex={-1}
      aria-label={triggerProps["aria-label"] ?? placeholder}
      aria-labelledby={triggerProps["aria-labelledby"]}
      aria-activedescendant={activeValue ? idByValue.get(activeValue) : undefined}
      className={cn("hd-ui-dropdown-panel", panelClassName)}
      style={panelStyle}
      onKeyDown={onPanelKeyDown}
    >
      {groups.map((group, groupIndex) => (
        <div
          key={group.label ?? `group-${groupIndex}`}
          role="group"
          aria-label={group.label}
          className="hd-ui-dropdown-group"
        >
          {group.label ? (
            <div className="hd-ui-dropdown-label" role="presentation">
              {group.label}
            </div>
          ) : null}
          {group.items.map((item) => {
            const active = item.value === activeValue;
            const isSelected = item.value === value;
            return (
              <button
                key={item.value}
                id={idByValue.get(item.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                aria-disabled={item.disabled || undefined}
                disabled={item.disabled}
                data-active={active}
                className="hd-ui-dropdown-item"
                onPointerEnter={() => {
                  if (!item.disabled) setActiveValue(item.value);
                }}
                onClick={() => choose(item.value)}
              >
                {item.leading ? (
                  <span style={{ display: "inline-flex", flexShrink: 0 }}>{item.leading}</span>
                ) : null}
                <span className="hd-ui-dropdown-item-text">
                  <span className="hd-ui-dropdown-item-label">{item.label}</span>
                  {item.description ? (
                    <span className="hd-ui-dropdown-item-desc">{item.description}</span>
                  ) : null}
                </span>
                {isSelected ? (
                  <span className="hd-ui-dropdown-check">
                    <Icon name="check" size={16} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <>
      <button
        {...triggerProps}
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        data-open={open}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        className={cn("hd-ui-dropdown-trigger", className)}
        onClick={(event) => {
          triggerProps.onClick?.(event);
          if (event.defaultPrevented) return;
          if (open) closeMenu(false);
          else openMenu("selected");
        }}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="hd-ui-dropdown-body">
          <span className="hd-ui-dropdown-value">
            {selected ? selected.label : <span className="hd-ui-dropdown-placeholder">{placeholder}</span>}
          </span>
          {selected?.description ? (
            <span className="hd-ui-dropdown-trigger-desc">{selected.description}</span>
          ) : null}
        </span>
        <span className="hd-ui-dropdown-chevron">
          <Icon name="chevron" size={16} />
        </span>
      </button>
      {open
        ? typeof document === "undefined"
          ? panel
          : createPortal(panel, document.body)
        : null}
    </>
  );
}

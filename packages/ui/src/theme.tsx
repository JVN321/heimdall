import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { color, themeCss, type ThemeMode } from "./tokens.js";
import { Icon } from "./Icon.js";

export const THEME_STORAGE_KEY = "heimdall.theme";
const THEME_EVENT = "heimdall:theme";

export function readStoredTheme(): ThemeMode | null {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

/** The theme that should be active: explicit choice, then dark obsidian. */
export function resolveTheme(): ThemeMode {
  return readStoredTheme() ?? "dark";
}

function applyTheme(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", mode === "dark" ? "#120F17" : "#FAF8F5");
}

/** Apply the resolved theme before React paints (call from main.tsx). */
export function bootstrapTheme(): ThemeMode {
  const mode = resolveTheme();
  applyTheme(mode);
  return mode;
}

export function setTheme(mode: ThemeMode): void {
  applyTheme(mode);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // A blocked storage must not break the toggle; the DOM still switches.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: mode }));
  }
}

export function useTheme(): {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
} {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    if (typeof document !== "undefined") {
      const current = document.documentElement.dataset.theme;
      if (current === "light" || current === "dark") return current;
    }
    return resolveTheme();
  });

  useEffect(() => {
    const onChange = (event: Event): void => {
      const next = (event as CustomEvent<ThemeMode>).detail;
      if (next === "light" || next === "dark") setModeState(next);
    };
    window.addEventListener(THEME_EVENT, onChange);
    return () => window.removeEventListener(THEME_EVENT, onChange);
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setTheme(next);
    setModeState(next);
  }, []);

  const toggle = useCallback(() => {
    setMode(mode === "light" ? "dark" : "light");
  }, [mode, setMode]);

  return { mode, setMode, toggle };
}

/** Injects the token CSS. Safe to render many times; the rules are idempotent. */
export function DesignStyles(): ReactNode {
  return <style data-heimdall-tokens="">{themeCss}</style>;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { mode, toggle } = useTheme();
  const next = mode === "light" ? "dark" : "light";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={next === "dark" ? "Dark" : "Light"}
      title={next === "dark" ? "Dark" : "Light"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: compact ? 44 : 48,
        height: compact ? 44 : 48,
        padding: 0,
        border: `1px solid ${color.lineSoft}`,
        borderRadius: 12,
        background: "var(--hd-glass)",
        backdropFilter: "blur(28px) saturate(145%)",
        WebkitBackdropFilter: "blur(28px) saturate(145%)",
        color: color.ink900,
        cursor: "pointer",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08)",
      }}
    >
      <Icon name={mode === "light" ? "moon" : "sun"} size={20} />
    </button>
  );
}

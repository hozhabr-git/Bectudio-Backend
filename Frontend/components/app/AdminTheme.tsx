"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
  type CSSProperties,
} from "react";
import { MoonIcon, SunIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "bextudio-admin-theme";
const THEME_EVENT = "bextudio-admin-theme";

type AdminTheme = "light" | "dark";

const AdminThemeContext = createContext<{
  theme: AdminTheme;
  toggleTheme: () => void;
} | null>(null);

function readTheme(): AdminTheme {
  return window.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_EVENT, onStoreChange);
  };
}

function applyDocumentTheme(theme: AdminTheme) {
  const root = document.documentElement;
  const dark = theme === "dark";
  root.classList.toggle("dark", dark);
  root.classList.toggle("scheme-dark", dark);
  root.classList.toggle("scheme-light", !dark);
}

function clearDocumentTheme() {
  document.documentElement.classList.remove("dark", "scheme-dark", "scheme-light");
}

export function AdminThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as const);

  useLayoutEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  useLayoutEffect(() => clearDocumentTheme, []);

  function toggleTheme() {
    const next = readTheme() === "dark" ? "light" : "dark";
    window.localStorage.setItem(STORAGE_KEY, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <AdminThemeContext.Provider value={{ theme, toggleTheme }}>
      <div
        style={{
          "--bv-bg": "var(--background)",
          "--bv-card": "var(--card)",
          "--bv-card-soft": "var(--muted)",
          "--bv-panel": "var(--muted)",
          "--bv-panel-edge": "var(--border)",
          "--bv-line": "var(--border)",
          "--bv-line-2": "var(--border)",
          "--bv-line-dashed": "var(--border)",
          "--bv-ink": "var(--foreground)",
          "--bv-ink-2": "var(--foreground)",
          "--bv-ink-3": "var(--muted-foreground)",
          "--bv-ink-4": "var(--muted-foreground)",
        } as CSSProperties}
        className={cn(
          "min-h-svh bg-background text-foreground",
          theme === "dark" ? "dark scheme-dark" : "scheme-light",
        )}
      >
        {children}
      </div>
    </AdminThemeContext.Provider>
  );
}

export function AdminThemeToggle() {
  const context = useContext(AdminThemeContext);
  if (!context) return null;
  const { theme, toggleTheme } = context;
  const dark = theme === "dark";

  return (
    <Button
      aria-label={dark ? "Switch admin panel to light mode" : "Switch admin panel to dark mode"}
      aria-pressed={dark}
      onClick={toggleTheme}
      size="sm"
      type="button"
      variant="outline"
    >
      {dark ? <MoonIcon /> : <SunIcon />}
      {dark ? "Dark" : "Light"}
    </Button>
  );
}

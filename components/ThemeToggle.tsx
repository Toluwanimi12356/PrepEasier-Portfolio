"use client";

import { useEffect, useState } from "react";

import { useTheme } from "@/context/ThemeContext";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? theme === "dark" : true;
  const label = isDark ? "Dark mode" : "Light mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      className="group inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-slate-100/70 px-1.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault focus-visible:ring-offset-2 dark:border-white/10 dark:bg-white/[0.035] dark:text-slate-300 dark:hover:border-white/20 dark:hover:bg-white/10 dark:focus-visible:ring-vaultLight dark:focus-visible:ring-offset-slate-950"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <span className="relative flex h-7 w-14 items-center rounded-full bg-white shadow-inner ring-1 ring-slate-200 transition dark:bg-slate-950 dark:ring-white/10">
        <span
          className={[
            "absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full shadow-sm transition-transform duration-300",
            isDark
              ? "translate-x-7 bg-slate-900 text-white dark:bg-cyan-300 dark:text-slate-950"
              : "translate-x-0 bg-[#0071e3] text-white",
          ].join(" ")}
        >
          {isDark ? (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3 6.5 6.5 0 0 0 21 12.8Z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          )}
        </span>
      </span>
      <span className="hidden pr-1 sm:inline">{isDark ? "Dark" : "Light"}</span>
    </button>
  );
}

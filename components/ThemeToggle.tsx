"use client";

import { haptic } from "@/lib/tg-webapp";
import { toggleTheme } from "@/lib/theme";

// Луна ↔ солнце. Вид иконки задаёт data-theme на <html> (стили .theme-*), поэтому
// кнопка верная сразу, до загрузки скриптов.
export default function ThemeToggle() {
  return (
    <button
      type="button"
      aria-label="Сменить тему: светлая или тёмная"
      title="Светлая / тёмная тема"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        haptic("select");
        toggleTheme(r.left + r.width / 2, r.top + r.height / 2);
      }}
      className="flex items-center justify-center w-10 h-10 shrink-0 rounded-full border border-line/80 text-white/80 hover:text-white hover:border-white/40 active:scale-90 transition-[color,border-color,transform]"
    >
      <svg viewBox="0 0 24 24" className="theme-icon w-[22px] h-[22px]" aria-hidden>
        <mask id="theme-moon">
          <rect width="24" height="24" fill="#fff" />
          <circle className="theme-bite" cx="16.5" cy="7.5" r="6.8" fill="#000" />
        </mask>
        <circle className="theme-core" cx="12" cy="12" r="9" fill="currentColor" mask="url(#theme-moon)" />
        <g className="theme-rays" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
        </g>
      </svg>
    </button>
  );
}

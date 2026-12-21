// Светлая/тёмная тема. Выбор хранится в браузере; по умолчанию — тёмная.
export type Theme = "dark" | "light";

const KEY = "yenway:theme";
export const THEME_EVENT = "yenway:theme-change";
export const THEME_BG: Record<Theme, string> = { dark: "#0a0a0b", light: "#ffffff" };

// Ставит тему до первой отрисовки, чтобы страница не мигала. Админка всегда тёмная.
export const THEME_SCRIPT = `try{document.documentElement.dataset.theme=localStorage.getItem("${KEY}")==="light"&&!location.pathname.startsWith("/admin")?"light":"dark"}catch(e){}`;

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function savedTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_BG[theme]);
  window.dispatchEvent(new Event(THEME_EVENT));
}

type ViewTransitionDocument = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };

// Переключает тему: новая расходится кругом из точки (x, y). Где браузер так
// не умеет или включено «уменьшить движение» — меняется сразу.
export function toggleTheme(x: number, y: number) {
  const next: Theme = currentTheme() === "light" ? "dark" : "light";
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // без сохранения — только до перезагрузки
  }
  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    applyTheme(next);
    return;
  }
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  doc
    .startViewTransition(() => applyTheme(next))
    .ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" }
      );
    })
    // Переход прервали (например, быстрым повторным нажатием) — тема уже сменилась.
    .catch(() => {});
}

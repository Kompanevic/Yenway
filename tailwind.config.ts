import type { Config } from "tailwindcss";

// Цвета — CSS-переменные из globals.css: у светлой и тёмной темы свои значения.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: v("ink"),
        panel: v("panel"),
        line: v("line"),
        accent: v("accent"),
        accent2: v("accent2"),
        // white — цвет текста и линий: в светлой теме он тёмный.
        white: v("fg"),
        // night — чёрный в любой теме (надписи на цветных бейджах).
        night: "#0a0a0b",
        emerald: { 200: v("ok2"), 300: v("ok") },
        amber: { 100: v("warn3"), 200: v("warn2"), 300: v("warn") },
        red: { 300: v("bad2"), 400: v("bad") },
        sky: { 200: v("info2"), 300: v("info") },
        violet: { 200: v("vio2"), 300: v("vio") }
      },
      fontFamily: {
        sans: ["-apple-system", "BlinkMacSystemFont", "'Segoe UI'", "Roboto", "'Helvetica Neue'", "Arial", "sans-serif"],
        display: ["'Unbounded Variable'", "system-ui", "sans-serif"]
      }
    }
  },
  plugins: []
};

export default config;

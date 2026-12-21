"use client";

import { useEffect, useRef, useState } from "react";
import DotScene, { type DotTint } from "./DotScene";
import { currentTheme, THEME_EVENT, type Theme } from "@/lib/theme";

const RULES: {
  title: string;
  text: string;
  swatches: string[];
  sizes?: string[];
  // Какой цвет достаётся верху, низу и обуви (номера из swatches).
  fit: [number, number, number];
}[] = [
  {
    title: "Нейтральная база",
    fit: [1, 0, 3],
    text: "Чёрный, белый, серый, бежевый, тёмно-синий — сочетаются вообще со всем.",
    swatches: ["#161617", "#e7e5e1", "#8a8a86", "#c2b8a3"]
  },
  {
    title: "Монохром",
    fit: [0, 1, 2],
    text: "Один цвет — от светлого к тёмному. Беспроигрышно и дорого смотрится.",
    swatches: ["#cfe0f5", "#7fa8d9", "#2f4d7a"]
  },
  {
    title: "Комплементарные",
    fit: [1, 0, 1],
    text: "Противоположные на цветовом круге цвета — контраст, который работает.",
    swatches: ["#3060c8", "#e08a3c"]
  },
  {
    title: "Аналоговые",
    fit: [0, 1, 2],
    text: "Соседние на круге оттенки — мягкое, гармоничное сочетание без спора.",
    swatches: ["#3060c8", "#6b5fc0", "#9c5fc0"]
  },
  {
    title: "Правило 60/30/10",
    fit: [0, 1, 2],
    text: "60% базовый цвет, 30% дополнительный, 10% яркий акцент — деталь, а не всё сразу.",
    swatches: ["#161617", "#8a8a86", "#c02020"],
    sizes: ["w-7 h-7", "w-5 h-5", "w-3 h-3"]
  },
  {
    title: "Максимум 3 цвета",
    fit: [1, 0, 2],
    text: "Больше трёх в одном образе — и он начинает выглядеть случайным.",
    swatches: ["#161617", "#e7e5e1", "#c2b8a3"]
  }
];

// Слишком близкий к фону цвет подтягиваем, чтобы вещь не пропала на фоне темы.
function visible(hex: string, theme: Theme): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
  const k = theme === "dark" ? Math.max(0, 0.42 - light) : -Math.max(0, light - 0.72);
  return c.map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k * 1.3))).join(" ");
}

const LOOK = ["верх", "низ", "обувь"];

// Образ из точек перекрашивается по выбранному правилу — волной сверху вниз.
export default function OutfitRules() {
  const [active, setActive] = useState(0);
  const [prev, setPrev] = useState(0);
  const [picked, setPicked] = useState(false);
  const [theme, setTheme] = useState<Theme>("dark");
  const changed = useRef(-1e6);

  const choose = (i: number) => {
    if (i === active) return;
    changed.current = performance.now();
    setPrev(active);
    setActive(i);
  };

  useEffect(() => {
    const read = () => setTheme(currentTheme());
    read();
    window.addEventListener(THEME_EVENT, read);
    return () => window.removeEventListener(THEME_EVENT, read);
  }, []);

  // Пока ничего не выбрали — правила сменяются сами.
  useEffect(() => {
    if (picked) return;
    const t = setTimeout(() => choose((active + 1) % RULES.length), 4200);
    return () => clearTimeout(t);
  });

  const colors = (i: number) => RULES[i].fit.map((k) => visible(RULES[i].swatches[k], theme));
  const tint: DotTint = (out, _x, y, _z, group, now) => {
    const front = 1.05 - ((now - changed.current) / 1000) * 2.4;
    out.color = 1 + group + (y > front ? 3 : 0);
    out.gain = Math.abs(y - front) < 0.09 ? 2.6 : 1.55;
  };

  return (
    <section className="mt-8 grid lg:grid-cols-[0.9fr,1.1fr] items-center gap-6 lg:gap-12">
      <div className="relative">
        <DotScene shape="outfit" yaw={0.2} spin={0} tilt={0.1} fit={0.43} palette={[...colors(prev), ...colors(active)]} tint={tint} className="w-full max-w-[300px] sm:max-w-[520px] mx-auto" />
        <div className="mt-1 flex justify-center gap-4 text-xs text-white/50">
          {RULES[active].fit.map((k, i) => (
            <span key={i} className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border border-white/20 transition-colors duration-700" style={{ backgroundColor: RULES[active].swatches[k] }} />
              {LOOK[i]}
            </span>
          ))}
        </div>
      </div>

      <div>
        <h2 className="font-display text-xs uppercase tracking-wide text-white/40 mb-4">Как сочетать цвета</h2>
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          {RULES.map((rule, i) => {
            const pick = () => {
              setPicked(true);
              choose(i);
            };
            return (
              <button
                key={rule.title}
                type="button"
                aria-pressed={i === active}
                onClick={pick}
                onPointerEnter={(e) => e.pointerType === "mouse" && pick()}
                className={`flex flex-col items-start text-left rounded-2xl border p-3 sm:p-4 transition-[border-color,background-color] duration-300 ${
                  i === active ? "border-accent bg-white/[0.06]" : "border-line bg-panel hover:border-white/30"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-3 h-7">
                  {rule.swatches.map((c, k) => (
                    <span key={c + k} className={`rounded-full border border-white/10 ${rule.sizes?.[k] ?? "w-5 h-5"}`} style={{ backgroundColor: c }} />
                  ))}
                </div>
                <div className="font-display font-semibold text-xs sm:text-sm">{rule.title}</div>
                <p className="mt-1 text-xs text-white/50">{rule.text}</p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

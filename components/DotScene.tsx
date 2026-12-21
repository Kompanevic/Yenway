"use client";

import { useEffect, useRef } from "react";
import { dotShape, type DotShape, type DotShapeName } from "@/lib/dot-shapes";
import { THEME_EVENT } from "@/lib/theme";

// Раскраска точки: меняет out.color (0 — цвет текста, дальше — palette) и out.gain (яркость).
export interface DotPaint {
  color: number;
  gain: number;
}
export type DotTint = (out: DotPaint, x: number, y: number, z: number, group: number, now: number) => void;

interface Props {
  shape: DotShapeName;
  className?: string;
  // Начальный поворот, рад; скорость вращения, рад/с (0 — покачивается на месте).
  yaw?: number;
  spin?: number;
  tilt?: number;
  // Размер фигуры относительно холста.
  fit?: number;
  // Дополнительные цвета: "r g b" или имя CSS-переменной ("--ok").
  palette?: string[];
  tint?: DotTint;
  // Рисует поверх фигуры (луч сканера и т. п.).
  overlay?: (ctx: CanvasRenderingContext2D, size: number, now: number) => void;
}

const LEVELS = 12;
const MORPH = 1.15;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Фигура из точек: крутится, поворачивается за курсором и пальцем, точки
// разбегаются от мыши, а при смене shape перелетают в новую фигуру.
export default function DotScene({ shape, className = "", yaw = 0, spin = 0.45, tilt = 0.18, fit = 0.4, palette = [], tint, overlay }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ tint, overlay, palette, spin, tilt, fit });
  live.current = { tint, overlay, palette, spin, tilt, fit };
  const go = useRef<((s: DotShapeName) => void) | null>(null);
  const want = useRef(shape);
  const recolor = useRef<(() => void) | null>(null);
  const colorKey = palette.join();
  useEffect(() => recolor.current?.(), [colorKey]);

  useEffect(() => {
    want.current = shape;
    go.current?.(shape);
  }, [shape]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let n = 0;
    let target: DotShape | null = null;
    // Откуда летит точка, где она сейчас (в координатах фигуры) и её случайности.
    let from = new Float32Array(0);
    let cur = new Float32Array(0);
    let fade = new Float32Array(0);
    let seed = new Float32Array(0);
    let morphAt = 0;
    let size = 0;
    let raf = 0;
    let visible = false;
    let last = 0;
    let angle = yaw;
    let colors: string[] = [];
    const lean = { x: 0, y: 0, tx: 0, ty: 0 };
    const mouse = { x: -1e4, y: -1e4, power: 0, on: false };
    let drag: { x: number; angle: number } | null = null;
    const paint: DotPaint = { color: 0, gain: 1 };
    let buckets: number[][] = [];

    const grow = (count: number) => {
      if (count <= n) return;
      const [f, c, a, s] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count), new Float32Array(count * 4)];
      f.set(from);
      c.set(cur);
      a.set(fade);
      s.set(seed);
      for (let i = n; i < count; i++) {
        const u = Math.random() * 2 - 1;
        const t = Math.random() * Math.PI * 2;
        const q = Math.sqrt(1 - u * u);
        s.set([q * Math.cos(t), u, q * Math.sin(t), Math.random()], i * 4);
        // Новые точки прилетают издалека (или отделяются от уже собранных).
        const k = n ? (i % n) * 3 : -1;
        for (let j = 0; j < 3; j++) c[i * 3 + j] = k < 0 ? s[i * 4 + j] * (1.5 + Math.random()) : c[k + j];
      }
      [from, cur, fade, seed, n] = [f, c, a, s, count];
    };

    go.current = (name) => {
      const next = dotShape(name);
      if (next === target) return;
      grow(next.count);
      from.set(cur);
      target = next;
      morphAt = performance.now();
      if (still) {
        morphAt -= 1e5;
        draw(performance.now(), 0);
      }
    };

    const draw = (now: number, dt: number) => {
      if (!target || !size) return;
      const { tint, overlay, tilt, fit } = live.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const need = colors.length * LEVELS;
      if (buckets.length !== need) buckets = Array.from({ length: need }, () => []);
      else for (const b of buckets) b.length = 0;

      const R = size * fit;
      const c = size / 2;
      const [cy, sy] = [Math.cos(angle + lean.x * 0.5), Math.sin(angle + lean.x * 0.5)];
      const pitch = tilt + lean.y * 0.3;
      const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
      const dot = Math.max(0.85, size * 0.0036);
      const reach = size * 0.17;
      const time = (now - morphAt) / 1000;
      const { pos, nor, group, glow, count } = target;

      for (let i = 0; i < n; i++) {
        const used = i < count;
        const k = (used ? i : i % count) * 3;
        const delay = seed[i * 4 + 3] * 0.45;
        const t = clamp01((time - delay) / (MORPH - 0.45));
        const e = t * t * (3 - 2 * t);
        const burst = Math.sin(Math.PI * e) * 0.32;
        const x = (cur[i * 3] = from[i * 3] + (pos[k] - from[i * 3]) * e + seed[i * 4] * burst);
        const y = (cur[i * 3 + 1] = from[i * 3 + 1] + (pos[k + 1] - from[i * 3 + 1]) * e + seed[i * 4 + 1] * burst);
        const z = (cur[i * 3 + 2] = from[i * 3 + 2] + (pos[k + 2] - from[i * 3 + 2]) * e + seed[i * 4 + 2] * burst);
        fade[i] += ((used ? 1 : 1 - e) - fade[i]) * (still ? 1 : Math.min(1, dt * 5));
        if (fade[i] < 0.03) continue;

        // Поворот вокруг y, затем наклон; у нормали нужна только «к зрителю».
        const z1 = z * cy - x * sy;
        const nz = (nor[k + 2] * cy - nor[k] * sy) * cp + nor[k + 1] * sp;
        const facing = nz <= -0.08 ? 0 : clamp01((nz + 0.08) / 0.95);
        const shown = Math.max(facing, (1 - e) * 0.55);
        if (shown <= 0.02) continue;
        const depth = z1 * cp + y * sp;
        const persp = 1 / (1 - depth * 0.16);
        let px = c + (x * cy + z * sy) * R * persp;
        let py = c - (y * cp - z1 * sp) * R * persp;
        if (mouse.power > 0.01) {
          const dx = px - mouse.x;
          const dy = py - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < reach && d > 0.01) {
            const push = ((1 - d / reach) ** 2 * size * 0.055 * mouse.power) / d;
            px += dx * push;
            py += dy * push;
          }
        }
        paint.color = 0;
        paint.gain = 1;
        if (tint) tint(paint, x, y, z, group[k / 3], now);
        const alpha = clamp01((0.1 + shown * 0.52) * glow[k / 3] * paint.gain) * fade[i];
        const level = Math.min(LEVELS - 1, Math.floor(alpha * LEVELS));
        buckets[Math.min(colors.length - 1, paint.color) * LEVELS + level].push(px, py, dot * (0.62 + shown * 0.5) * persp * (glow[k / 3] > 1.4 ? 1.18 : 1));
      }

      buckets.forEach((b, id) => {
        if (!b.length) return;
        ctx.fillStyle = `rgb(${colors[Math.floor(id / LEVELS)]} / ${((id % LEVELS) + 1) / LEVELS})`;
        ctx.beginPath();
        for (let j = 0; j < b.length; j += 3) {
          ctx.moveTo(b[j] + b[j + 2], b[j + 1]);
          ctx.arc(b[j], b[j + 1], b[j + 2], 0, 6.3);
        }
        ctx.fill();
      });
      overlay?.(ctx, size, now);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!drag) angle += live.current.spin ? live.current.spin * dt : (yaw + Math.sin(now / 1700) * 0.32 - angle) * Math.min(1, dt * 2.5);
      lean.x += (lean.tx - lean.x) * Math.min(1, dt * 4);
      lean.y += (lean.ty - lean.y) * Math.min(1, dt * 4);
      mouse.power += ((mouse.on ? 1 : 0) - mouse.power) * Math.min(1, dt * 6);
      draw(now, dt);
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    const start = () => {
      if (still || raf || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };

    const resize = () => {
      size = canvas.clientWidth;
      canvas.width = canvas.height = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
      draw(performance.now(), 0);
    };
    const readColors = () => {
      // У самого холста: он может стоять в блоке с другой темой (.flip).
      const css = getComputedStyle(canvas);
      colors = ["--fg", ...live.current.palette].map((v) => (v.startsWith("--") ? css.getPropertyValue(v).trim() : v));
      draw(performance.now(), 0);
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, angle };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse.on = e.pointerType === "mouse" && !drag;
      if (drag) angle = drag.angle + ((e.clientX - drag.x) / size) * 4;
      if (still) draw(performance.now(), 0);
    };
    const up = () => {
      drag = null;
    };
    const leave = () => {
      mouse.on = false;
    };
    // Фигура слегка поворачивается вслед за курсором по всему окну.
    const look = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      lean.tx = (e.clientX / innerWidth) * 2 - 1;
      lean.ty = (e.clientY / innerHeight) * 2 - 1;
    };

    readColors();
    recolor.current = readColors;
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    let alive = true;
    // Собираем фигуру при первом появлении на экране; символам валют нужен шрифт.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !target) {
        document.fonts.load('800 100px "Unbounded Variable"', "₽¥$€₩").catch(() => {}).then(() => alive && go.current?.(want.current));
      }
      start();
    });
    io.observe(canvas);
    window.addEventListener(THEME_EVENT, readColors);
    window.addEventListener("pointermove", look, { passive: true });
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", leave);
    return () => {
      alive = false;
      visible = false;
      cancelAnimationFrame(raf);
      go.current = null;
      recolor.current = null;
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(THEME_EVENT, readColors);
      window.removeEventListener("pointermove", look);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
    };
    // Сцену создаём один раз; свежие пропсы читаем из live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={ref} aria-hidden className={`aspect-square cursor-grab active:cursor-grabbing touch-pan-y ${className}`} />;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { dotShape, type DotShapeName } from "@/lib/dot-shapes";
import { THEME_EVENT } from "@/lib/theme";

const ITEMS: { shape: DotShapeName; yaw: number }[] = [
  { shape: "sneaker", yaw: -0.45 },
  { shape: "bag", yaw: 0.35 },
  { shape: "cap", yaw: -0.6 }
];
const PLACES = ["Mercari", "Yahoo! Auctions", "Grailed", "Rakuten", "Taobao"];
// Секунды: лупа ищет, затем вещь собирается и стоит целиком.
const SEEK = 5;
const SHOW = 3;
// Точек по длинной стороне загруженного фото.
const PHOTO_GRID = 64;

interface Photo {
  count: number;
  x: Float32Array;
  y: Float32Array;
  color: string[];
}

async function photoDots(url: string): Promise<Photo> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const k = PHOTO_GRID / Math.max(img.naturalWidth, img.naturalHeight);
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  // Цвета слегка округляем и сортируем: рисовать подряд одним цветом быстрее.
  const dots = Array.from({ length: w * h }, (_, i) => {
    const [r, g, b] = [0, 1, 2].map((c) => Math.min(255, Math.round((px[i * 4 + c] * 0.94 + 14) / 8) * 8));
    return { x: ((i % w) - (w - 1) / 2) / (PHOTO_GRID / 2), y: ((h - 1) / 2 - Math.floor(i / w)) / (PHOTO_GRID / 2), color: `rgb(${r} ${g} ${b})` };
  }).sort((a, b) => (a.color < b.color ? -1 : 1));
  return { count: dots.length, x: Float32Array.from(dots, (d) => d.x), y: Float32Array.from(dots, (d) => d.y), color: dots.map((d) => d.color) };
}

// Поиск вещи: в хаосе точек ходит лупа, под стеклом проступает спрятанная вещь,
// потом собирается целиком. Прикрепили фото — на точки разбирается уже оно.
// Лупу можно водить мышью или пальцем.
export default function SearchLens({ photo, sent, className = "" }: { photo: string | null; sent: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [found, setFound] = useState(false);
  const [place, setPlace] = useState(0);
  const load = useRef<((url: string | null) => void) | null>(null);

  useEffect(() => load.current?.(photo), [photo]);

  useEffect(() => {
    if (found || photo) return;
    const t = setInterval(() => setPlace((p) => (p + 1) % PLACES.length), 1000);
    return () => clearInterval(t);
  }, [found, photo]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let alive = true;
    let visible = false;
    let raf = 0;
    let last = 0;
    let size = 0;
    let fg = "255 255 255";
    let item = 0;
    let clock = 0;
    let shownFound = false;
    let picture: Photo | null = null;
    // Для каждой точки: где она «потеряна» (x, y, фаза) и насколько собрана.
    let lost = new Float32Array(0);
    let got = new Float32Array(0);
    const lens = { x: 0.4, y: 0.3, size: 1 };
    const hand = { x: 0, y: 0, until: 0 };

    const ensure = (n: number) => {
      if (n * 3 <= lost.length) return;
      const [l, g] = [new Float32Array(n * 3), new Float32Array(n)];
      l.set(lost);
      g.set(got);
      for (let i = lost.length; i < l.length; i += 3) {
        // Равномерно по кругу чуть шире кадра.
        const r = Math.sqrt(Math.random()) * 1.12;
        const a = Math.random() * Math.PI * 2;
        l.set([Math.cos(a) * r, Math.sin(a) * r, Math.random() * 6.3], i);
      }
      lost = l;
      got = g;
    };

    const announce = (v: boolean) => {
      if (v === shownFound) return;
      shownFound = v;
      setFound(v);
    };

    const draw = (now: number, dt: number) => {
      if (!size) return;
      const time = now / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const c = size / 2;
      const R = size * 0.42;
      const seeking = !still && clock < SEEK;
      const glass = 0.34 * lens.size;

      const { shape, yaw } = ITEMS[item];
      const s = picture ? null : dotShape(shape);
      const count = picture ? picture.count : s!.count;
      ensure(count);
      const angle = yaw + Math.sin(time * 0.7) * 0.3;
      const [cy, sy, cp, sp] = [Math.cos(angle), Math.sin(angle), Math.cos(0.24), Math.sin(0.24)];
      const base = Math.max(0.8, size * 0.0036);
      const tile = (R / (PHOTO_GRID / 2)) * 0.44;
      const flash = seeking || still ? 0 : Math.max(0, 1 - (clock - SEEK) / 0.7);
      let color = "";

      for (let i = 0; i < count; i++) {
        let tx: number, ty: number, alpha: number, r: number;
        if (picture) {
          tx = picture.x[i];
          ty = picture.y[i];
          alpha = 1;
          r = tile;
          if (picture.color[i] !== color) ctx.fillStyle = color = picture.color[i];
        } else {
          const [x, y, z] = [s!.pos[i * 3], s!.pos[i * 3 + 1], s!.pos[i * 3 + 2]];
          const z1 = z * cy - x * sy;
          const facing = Math.max(0, Math.min(1, ((s!.nor[i * 3 + 2] * cy - s!.nor[i * 3] * sy) * cp + s!.nor[i * 3 + 1] * sp + 0.08) / 0.95));
          const near = 1 / (1 - (z1 * cp + y * sp) * 0.16);
          tx = (x * cy + z * sy) * near * 0.94;
          ty = (y * cp - z1 * sp) * near * 0.94;
          alpha = facing <= 0 ? 0 : Math.min(1, (0.14 + facing * 0.6) * s!.glow[i] * (1 + flash));
          r = base * (0.65 + facing * 0.55);
        }
        // Под стеклом точка быстро встаёт на место, без него — медленно теряется.
        const inside = Math.hypot(tx - lens.x, ty - lens.y) < glass;
        const want = !seeking || inside ? 1 : 0;
        got[i] += (want - got[i]) * Math.min(1, dt * (want ? (inside ? 11 : 4.5) : 1.5));
        const g = still ? 1 : got[i];
        const e = g * g * (3 - 2 * g);
        const lx = lost[i * 3] + Math.sin(time * 0.5 + lost[i * 3 + 2]) * 0.035;
        const ly = lost[i * 3 + 1] + Math.cos(time * 0.43 + lost[i * 3 + 2]) * 0.035;
        let x = lx + (tx - lx) * e;
        let y = ly + (ty - ly) * e;
        const d = Math.hypot(x - lens.x, y - lens.y);
        let zoom = 1;
        if (d < glass && lens.size > 0.05) {
          // Стекло увеличивает; «потерянные» точки из-под него уходят.
          zoom = 1 + 0.22 * lens.size;
          x = lens.x + (x - lens.x) * zoom;
          y = lens.y + (y - lens.y) * zoom;
          if (Math.hypot(x - lens.x, y - lens.y) > glass) continue;
        }
        const faint = d < glass ? 0.06 : picture ? 0.34 : 0.26;
        const a = faint + (alpha - faint) * e;
        if (a < 0.03) continue;
        const rad = (base * 0.75 + (r - base * 0.75) * e) * zoom;
        if (picture) ctx.globalAlpha = a;
        else ctx.fillStyle = `rgb(${fg} / ${a.toFixed(2)})`;
        const [px, py] = [c + x * R, c - y * R];
        if (rad < 1.05) ctx.fillRect(px - rad * 0.9, py - rad * 0.9, rad * 1.8, rad * 1.8);
        else {
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, 6.3);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Сама лупа: оправа и ручка — тоже из точек.
      if (lens.size > 0.03) {
        const [lx, ly, lr] = [c + lens.x * R, c - lens.y * R, glass * R];
        ctx.globalAlpha = Math.min(1, lens.size * 1.4);
        const shine = ctx.createRadialGradient(lx - lr * 0.35, ly - lr * 0.4, 0, lx, ly, lr);
        shine.addColorStop(0, `rgb(${fg} / 0.1)`);
        shine.addColorStop(1, `rgb(${fg} / 0.015)`);
        ctx.fillStyle = shine;
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = `rgb(${fg})`;
        const bead = Math.max(1, size * 0.0042);
        const ring = Math.round((6.283 * lr) / (bead * 3.1));
        ctx.beginPath();
        for (const [k, grow] of [[0, 1], [0.5, 1.055]]) for (let i = 0; i < ring; i++) {
          const a = ((i + k) / ring) * 6.283;
          const [x, y] = [lx + Math.cos(a) * lr * grow, ly + Math.sin(a) * lr * grow];
          ctx.moveTo(x + bead, y);
          ctx.arc(x, y, bead, 0, 6.3);
        }
        for (let i = 0; i < 13; i++) for (const o of [-1, 0, 1]) {
          const t = lr * 1.12 + i * bead * 3;
          const [x, y] = [lx + (t - o * bead * 2.7) * 0.7071, ly + (t + o * bead * 2.7) * 0.7071];
          const b = bead * (i < 2 ? 0.8 : 1.15);
          ctx.moveTo(x + b, y);
          ctx.arc(x, y, b, 0, 6.3);
        }
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      const time = now / 1000;
      const mine = time < hand.until;
      // Пока водят лупой сами — не прерываем.
      if (mine && clock < SEEK) clock = Math.min(clock, SEEK - 1);
      if (clock > SEEK + (picture ? SHOW * 1.6 : SHOW)) {
        clock = 0;
        if (!picture) item = (item + 1) % ITEMS.length;
      }
      announce(clock >= SEEK);
      const gx = mine ? hand.x : Math.sin(clock * 1.25 + item) * 0.52;
      const gy = mine ? hand.y : Math.sin(clock * 1.9 + 1.1) * 0.46;
      const k = Math.min(1, dt * (mine ? 12 : 3.2));
      lens.x += (gx - lens.x) * k;
      lens.y += (gy - lens.y) * k;
      lens.size += ((clock < SEEK ? 1 : 0) - lens.size) * Math.min(1, dt * 6);
      draw(now, dt);
      raf = visible ? requestAnimationFrame(tick) : 0;
    };

    load.current = (url) => {
      const reset = (p: Photo | null) => {
        picture = p;
        clock = 0;
        got.fill(0);
        if (still) draw(performance.now(), 1);
      };
      if (!url) return picture ? reset(null) : undefined;
      photoDots(url)
        .then((p) => alive && reset(p))
        // Редкий формат, который браузер не показывает, — остаёмся с примерами.
        .catch(() => {});
    };

    const resize = () => {
      size = canvas.clientWidth;
      canvas.width = canvas.height = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
      draw(performance.now(), still ? 1 : 0);
    };
    const theme = () => {
      fg = getComputedStyle(canvas).getPropertyValue("--fg").trim() || fg;
      draw(performance.now(), 0);
    };
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      hand.x = ((e.clientX - r.left) / r.width - 0.5) / 0.42;
      hand.y = (0.5 - (e.clientY - r.top) / r.height) / 0.42;
      hand.until = performance.now() / 1000 + 1.2;
    };

    theme();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible || still || raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    });
    io.observe(canvas);
    window.addEventListener(THEME_EVENT, theme);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerdown", move);
    return () => {
      alive = false;
      visible = false;
      cancelAnimationFrame(raf);
      load.current = null;
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(THEME_EVENT, theme);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerdown", move);
    };
  }, []);

  const label = sent ? "Заявка у нас — начинаем искать" : photo ? (found ? "Фото готово к поиску" : "Рассматриваем фото…") : found ? "Нашли" : `Ищем на ${PLACES[place]}…`;
  const done = sent || found;
  return (
    <div className={className}>
      <canvas ref={ref} aria-hidden className={`block w-full aspect-square touch-pan-y ${found ? "" : "cursor-none"}`} />
      <div className="mt-2 h-10 flex justify-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className={`flex items-center gap-2.5 h-10 rounded-full border px-5 text-sm ${done ? "border-emerald-300/50 text-emerald-300 font-semibold" : "border-line bg-panel/80 text-white/70"}`}
          >
            {done ? <span>✓</span> : <span className="w-2 h-2 rounded-full bg-white animate-pulse" />}
            {label}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

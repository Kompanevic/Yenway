"use client";

import { useEffect, useRef } from "react";
import { landPoints, toVec, type Vec3 } from "@/lib/globe-land";
import type { RegionKey } from "@/lib/regions";
import { THEME_EVENT } from "@/lib/theme";

const MOSCOW: [number, number] = [37.6, 55.75];
// Откуда летит посылка: [долгота, широта].
const FROM: Record<RegionKey, [number, number]> = {
  japan: [139.7, 35.7],
  korea: [127, 37.5],
  china: [121.5, 31.2],
  europe: [9.2, 45.5],
  usa: [-74, 40.7]
};

const RAD = Math.PI / 180;
const SEGMENTS = 64;

// Дуга по кратчайшему пути, приподнятая над поверхностью.
function arc(a: Vec3, b: Vec3): Vec3[] {
  const w = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return Array.from({ length: SEGMENTS + 1 }, (_, i) => {
    const t = i / SEGMENTS;
    const p = Math.sin((1 - t) * w) / Math.sin(w);
    const q = Math.sin(t * w) / Math.sin(w);
    const h = 1 + Math.sin(Math.PI * t) * (0.06 + w * 0.16);
    return [0, 1, 2].map((k) => (a[k] * p + b[k] * q) * h) as Vec3;
  });
}

// Глобус из точек: поворачивается к выбранной стране, по дуге в Москву летит
// посылка. Можно крутить пальцем или мышью. Вне экрана не рисуется.
export default function DeliveryGlobe({ region, className = "" }: { region: RegionKey; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const active = useRef(region);
  // Ставим новую цель, не пересоздавая сцену.
  const retarget = useRef<(() => void) | null>(null);

  useEffect(() => {
    active.current = region;
    retarget.current?.();
  }, [region]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const land = landPoints();
    const home = toVec(...MOSCOW);
    const arcs = Object.fromEntries(Object.entries(FROM).map(([k, ll]) => [k, arc(toVec(...ll), home)])) as Record<RegionKey, Vec3[]>;

    let size = 0;
    let fg = "255 255 255";
    let raf = 0;
    let visible = false;
    let last = 0;
    let lon = 60;
    let tilt = 30;
    let goal = { lon, tilt };
    let drag: { x: number; lon: number } | null = null;
    // Время с начала полёта по текущей дуге, сек.
    let flight = 0;

    const aim = () => {
      // Центр кадра — середина маршрута; крутим по короткой стороне.
      const [x, y, z] = arcs[active.current][SEGMENTS / 2];
      const midLon = Math.atan2(x, z) / RAD;
      const midLat = Math.asin(y / Math.hypot(x, y, z)) / RAD;
      goal = { lon: lon + ((((midLon - lon) % 360) + 540) % 360) - 180, tilt: Math.min(46, midLat * 0.75) };
      flight = 0;
    };

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const R = size * 0.39;
      const c = size / 2;
      const [cl, sl, ct, st] = [Math.cos(lon * RAD), Math.sin(lon * RAD), Math.cos(tilt * RAD), Math.sin(tilt * RAD)];
      const project = ([x, y, z]: Vec3) => {
        const x1 = x * cl - z * sl;
        const z1 = x * sl + z * cl;
        return [c + x1 * R, c - (y * ct - z1 * st) * R, y * st + z1 * ct] as const;
      };

      const halo = ctx.createRadialGradient(c, c, R * 0.6, c, c, R * 1.25);
      halo.addColorStop(0, `rgb(${fg} / 0)`);
      halo.addColorStop(0.62, `rgb(${fg} / ${fg.startsWith("255") ? 0.07 : 0.035})`);
      halo.addColorStop(1, `rgb(${fg} / 0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      const dot = Math.max(0.8, size / 420);
      for (const p of land) {
        const [px, py, depth] = project(p);
        if (depth <= 0) continue;
        ctx.fillStyle = `rgb(${fg} / ${0.12 + depth * 0.5})`;
        ctx.beginPath();
        ctx.arc(px, py, dot * (0.55 + depth * 0.6), 0, 7);
        ctx.fill();
      }

      // Точка дуги видна, если она перед шаром или выступает за его край.
      const seen = (q: readonly [number, number, number]) => q[2] > 0 || Math.hypot(q[0] - c, q[1] - c) > R;
      const line = (pts: Vec3[], from: number, to: number, alpha: (t: number) => number, width: number) => {
        ctx.lineWidth = width;
        for (let i = Math.max(0, Math.floor(from * SEGMENTS)); i < Math.min(SEGMENTS, to * SEGMENTS); i++) {
          const a = project(pts[i]);
          const b = project(pts[i + 1]);
          if (!seen(a) || !seen(b)) continue;
          ctx.strokeStyle = `rgb(${fg} / ${alpha(i / SEGMENTS)})`;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
      };
      ctx.lineCap = "round";
      for (const key of Object.keys(arcs) as RegionKey[]) if (key !== active.current) line(arcs[key], 0, 1, () => 0.12, 1);

      // Дуга прочерчивается, затем по ней раз за разом летит посылка с хвостом.
      const path = arcs[active.current];
      const grown = still ? 1 : Math.min(1, flight / 1.1);
      line(path, 0, 1 - (1 - grown) ** 3, () => 0.45, 1.4);
      const lap = still ? 0.5 : ((Math.max(0, flight - 0.5) / 2.4) % 1.25);
      if (lap < 1) {
        const head = lap * lap * (3 - 2 * lap);
        line(path, head - 0.22, head, (t) => Math.max(0, 1 - (head - t) / 0.22), 2.6);
        const q = project(path[Math.round(head * SEGMENTS)]);
        if (seen(q)) {
          ctx.fillStyle = `rgb(${fg})`;
          ctx.beginPath();
          ctx.arc(q[0], q[1], dot * 2.6, 0, 7);
          ctx.fill();
        }
      }

      const pin = (p: Vec3, phase: number) => {
        const [px, py, depth] = project(p);
        if (depth <= 0) return;
        const pulse = still ? 0.4 : (flight * 0.6 + phase) % 1;
        ctx.strokeStyle = `rgb(${fg} / ${0.55 * (1 - pulse)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, dot * (3 + pulse * 9), 0, 7);
        ctx.stroke();
        ctx.fillStyle = `rgb(${fg})`;
        ctx.beginPath();
        ctx.arc(px, py, dot * 2.4, 0, 7);
        ctx.fill();
      };
      pin(toVec(...FROM[active.current]), 0);
      pin(home, 0.5);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      flight += dt;
      if (!drag) {
        // Плавно догоняем цель, с лёгким покачиванием вокруг неё.
        const k = 1 - Math.exp(-dt * 2.6);
        lon += (goal.lon + Math.sin(now / 2600) * 5 - lon) * k;
        tilt += (goal.tilt - tilt) * k;
      }
      draw();
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    const start = () => {
      if (still || raf || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    // Без анимации (reduced motion) — один кадр сразу в нужном положении.
    const jump = () => {
      lon = goal.lon;
      tilt = goal.tilt;
      draw();
    };

    const resize = () => {
      size = canvas.clientWidth;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = canvas.height = Math.round(size * dpr);
      draw();
    };
    const readColor = () => {
      fg = getComputedStyle(document.documentElement).getPropertyValue("--fg").trim() || fg;
      draw();
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, lon };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      lon = drag.lon - ((e.clientX - drag.x) / size) * 150;
      if (still) draw();
    };
    const up = () => {
      drag = null;
    };

    aim();
    lon = goal.lon - 70;
    aim();
    readColor();
    resize();
    if (still) jump();
    retarget.current = () => {
      aim();
      if (still) jump();
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      start();
    });
    io.observe(canvas);
    window.addEventListener(THEME_EVENT, readColor);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      visible = false;
      cancelAnimationFrame(raf);
      retarget.current = null;
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(THEME_EVENT, readColor);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={`aspect-square cursor-grab active:cursor-grabbing touch-pan-y ${className}`} />;
}

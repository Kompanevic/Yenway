"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DOT_PITCH, portraits } from "@/lib/portraits";
import type { RegionKey } from "@/lib/regions";
import { haptic } from "@/lib/tg-webapp";
import { THEME_EVENT } from "@/lib/theme";

// Разговор: кто начинает (0 — слева, 1 — справа), какой флаг кидает, что ответят.
const TALK: { from: 0 | 1; flag: RegionKey; say: string; reply: string; laugh?: boolean }[] = [
  { from: 0, flag: "japan", say: "Лови, из Японии!", reply: "Беру!", laugh: true },
  { from: 1, flag: "usa", say: "А это из Штатов", reply: "Выкупаем" },
  { from: 0, flag: "korea", say: "Корея подъехала", reply: "Огонь", laugh: true },
  { from: 1, flag: "china", say: "Держи Китай", reply: "Уже оформляю" },
  { from: 0, flag: "europe", say: "И Европа", reply: "Ну всё, грузим!", laugh: true }
];
// Секунды от начала реплики: говорит первый, летит флаг, отвечает второй, смеются.
const T = { fly: 0.9, land: 2.5, laugh: 3.9, end: 5.8 };

// Точек ~15 тысяч, поэтому рисует видеокарта: каждая точка — ровный кружок.
const VERTEX = `
attribute vec4 dot;
attribute vec3 tint;
uniform vec2 size;
uniform float dpr;
varying vec4 paint;
varying float radius;
void main(){
  gl_Position = vec4(dot.x / size.x * 2.0 - 1.0, 1.0 - dot.y / size.y * 2.0, 0.0, 1.0);
  radius = dot.z * dpr;
  gl_PointSize = radius * 2.0 + 2.0;
  paint = vec4(tint * dot.w, dot.w);
}`;
const FRAGMENT = `
precision mediump float;
varying vec4 paint;
varying float radius;
void main(){
  float d = length(gl_PointCoord - 0.5) * (radius * 2.0 + 2.0);
  gl_FragColor = paint * clamp(radius + 0.5 - d, 0.0, 1.0);
}`;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Насколько раскрыт рот на расстоянии dx от середины: к уголкам сходит на нет.
const lips = (dx: number) => Math.max(0, 1 - (dx / 1.08) ** 2) ** 0.7;

const RED = "214 40 57";
const BLUE = "38 72 176";
const GOLD = "255 205 40";
// Цвет точки флага: x — от -1 до 1, y — от -1 (верх) до 1; paper — «белый», видимый и на белом фоне.
function flagColor(flag: RegionKey, x: number, y: number, paper: string): string {
  const r = Math.hypot(x * 1.5, y);
  switch (flag) {
    case "japan":
      return r < 0.6 ? RED : paper;
    case "korea":
      return r < 0.55 ? (y < Math.sin(x * 4.5) * 0.22 ? RED : BLUE) : Math.abs(Math.abs(x) - 0.72) < 0.1 && Math.abs(Math.abs(y) - 0.62) < 0.16 ? "70 70 76" : paper;
    case "china":
      return Math.hypot((x + 0.6) * 1.5, y + 0.4) < 0.34 || (Math.abs(Math.hypot((x + 0.6) * 1.5, y + 0.4) - 0.72) < 0.1 && x > -0.4) ? GOLD : RED;
    case "usa":
      return x < -0.15 && y < 0.1 ? (Math.round((x + 1) * 11) % 2 && Math.round((y + 1) * 7) % 2 ? paper : BLUE) : Math.floor((y + 1) * 3.5) % 2 ? paper : RED;
    default:
      return Math.abs(r - 0.58) < 0.09 && Math.floor((Math.atan2(y, x * 1.5) / Math.PI + 1) * 12) % 2 === 0 ? GOLD : BLUE;
  }
}

// Двое основателей из точек: говорят, моргают, смеются и перекидывают друг
// другу флаги стран. Поворачивают головы за курсором; нажать — рассмеются.
export default function TeamTalk({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [bubble, setBubble] = useState<{ who: 0 | 1; text: string } | null>(null);
  const tickle = useRef(0);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { premultipliedAlpha: true, antialias: false });
    if (!canvas || !gl) return;
    const program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    // Точка: x, y, радиус, прозрачность, цвет (3).
    for (const [name, size, offset] of [["dot", 4, 0], ["tint", 3, 16]] as const) {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, offset);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const uniform = { size: gl.getUniformLocation(program, "size"), dpr: gl.getUniformLocation(program, "dpr") };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const people = portraits().map((p, k) => ({
      ...p,
      // Откуда прилетает точка при первом появлении.
      seed: Float32Array.from({ length: p.u.length * 3 }, () => Math.random() * 2 - 1),
      open: 0,
      smile: 0,
      yaw: 0,
      pitch: 0,
      blinkAt: 1.5 + k * 1.7
    }));
    // Точки внутри открытого рта: верхний ряд — зубы.
    const inside: [number, number][] = [];
    for (let j = 0; j < 10; j++) for (let i = -10; i <= 10; i++) if ((i / 10.5) ** 2 + ((j - 4.5) / 6.1) ** 2 < 1) inside.push([i / 10.5, j / 9]);

    let W = 0;
    let H = 0;
    let raf = 0;
    let visible = false;
    let last = 0;
    let born = 0;
    let clock = 0;
    let turn = 0;
    let said = "";
    let light = false;
    let fg = [255, 255, 255];
    const look = { x: 0, y: 0 };
    // Лица, рты (до 300 точек на двоих) и флаг 24×15.
    const dots = new Float32Array((people.reduce((n, p) => n + p.u.length, 0) + inside.length * 2 + 400) * 7);
    let used = 0;
    const dot = (x: number, y: number, r: number, alpha: number, c: number[]) => {
      dots[used++] = x;
      dots[used++] = y;
      dots[used++] = r;
      dots[used++] = alpha;
      dots[used++] = c[0] / 255;
      dots[used++] = c[1] / 255;
      dots[used++] = c[2] / 255;
    };

    const say = (who: 0 | 1, text: string | null) => {
      const key = text ? `${who}${text}` : "";
      if (key === said) return;
      said = key;
      setBubble(text ? { who, text } : null);
    };

    const put = (x: number, y: number, l: number, pitch: number, fade: number) => {
      // На чёрном тени поднимаем: иначе половина лица проваливается.
      const a = 0.1 + 0.9 * (light ? (1 - l) ** 1.15 : l ** 0.72);
      const alpha = Math.min(1, (0.16 + a * 0.84) * fade);
      if (alpha < 0.04) return;
      dot(x, y, pitch * (0.17 + 0.33 * a), alpha, fg);
    };
    const draw = (now: number, dt: number) => {
      used = 0;
      const time = now / 1000;
      const scene = TALK[turn];
      const wide = W > 640;
      // Половина высоты портрета в пикселях и центры лиц.
      const S = Math.min(H * 0.44, W * (wide ? 0.27 : 0.285));
      const cy = H - S * 0.98;
      const cx = wide ? [W * 0.24, W * 0.76] : [S * 0.8, W - S * 0.8];
      const pitchPx = S * DOT_PITCH;
      const tickled = time < tickle.current;
      const intro = still ? 1 : Math.min(1, (now - born) / 1500);

      people.forEach((p, k) => {
        const speaks = !tickled && (scene.from === k ? clock < T.fly + 0.2 : clock > T.land && clock < T.laugh);
        const laughs = tickled || (!!scene.laugh && clock > T.laugh && clock < T.end - 0.3);
        const beat = Math.abs(Math.sin(time * 12.5 + k));
        const wantOpen = laughs ? 0.3 + beat * 0.2 : speaks ? Math.max(0, Math.sin(time * 15 + k) * 0.5 + Math.sin(time * 9.3) * 0.45) * 0.75 : 0;
        const wantSmile = laughs ? 1 : clock > T.land - 0.3 && scene.from !== k ? 0.58 : 0.45;
        const toward = k ? -1 : 1;
        p.open += (wantOpen - p.open) * Math.min(1, dt * 22);
        p.smile += (wantSmile - p.smile) * Math.min(1, dt * 7);
        p.yaw += (toward * (speaks || laughs ? 0.34 : 0.22) + look.x * 0.22 + Math.sin(time * 0.9 + k * 2) * 0.05 - p.yaw) * Math.min(1, dt * 4);
        p.pitch += ((laughs ? 0.16 : speaks ? Math.sin(time * 5) * 0.06 : 0) - look.y * 0.14 - p.pitch) * Math.min(1, dt * 6);
        const since = time - p.blinkAt;
        if (since > 0.2) p.blinkAt = time + 2 + Math.random() * 3;
        const lid = Math.max(since > 0 ? Math.sin((since / 0.2) * Math.PI) : 0, p.smile > 0.6 ? 0.62 : 0);
        const hop = laughs ? beat * 0.022 : 0;
        const breath = Math.sin(time * 1.6 + k) * 0.006;
        const [mx, my] = p.mouth;
        const [sinY, sinP] = [Math.sin(p.yaw), Math.sin(p.pitch)];

        // Точка портрета → экран: голова — выпуклая, поворачивается отдельно от плеч.
        // Сдвигаются черты лица, а контур остаётся на месте — голова не сужается.
        const place = (u: number, v: number, l: number, fade: number, i: number) => {
          const head = smooth(p.chin - 0.24, p.chin + 0.02, v);
          const z = 0.55 * Math.sqrt(Math.max(0, 1 - (u / 0.62) ** 2 - ((v - 0.12) / 0.92) ** 2)) * head;
          const roll = head * p.yaw * 0.1;
          let x = u + z * sinY * 0.5 + roll * v * 0.5;
          let y = v + z * sinP * 0.7 + hop * (0.3 + head) + breath;
          if (intro < 1 && i >= 0) {
            const e = smooth(0, 1, intro * 1.5 - Math.abs(p.seed[i * 3 + 2]) * 0.5);
            x += p.seed[i * 3] * (1 - e) * 1.4;
            y += p.seed[i * 3 + 1] * (1 - e) * 1.2;
            fade *= e;
          }
          put(cx[k] + x * S, cy - y * S, l, pitchPx, fade);
        };

        for (let i = 0; i < p.u.length; i++) {
          let u = p.u[i];
          let v = p.v[i];
          let l = p.light[i];
          // Низ и края плеч растворяются.
          const fade = smooth(-1.0, -0.72, v) * (1 - smooth(0.6, 0.78, Math.abs(u)) * smooth(-0.3, -0.5, v));
          for (const [ex, ey] of p.eyes) {
            const q = ((u - ex) / 0.12) ** 2 + ((v - ey) / 0.062) ** 2;
            if (q < 1) l += ((v < ey - 0.012 && v > ey - 0.042 ? 0.12 : 0.6) - l) * lid * smooth(1, 0.6, q);
          }
          const dx = (u - mx) / 0.17;
          const near = Math.exp(-((dx * 0.62) ** 2));
          const corner = Math.exp(-(((Math.abs(dx) - 1) / 0.55) ** 2) - ((v - my) / 0.12) ** 2);
          const cheek = Math.exp(-(((Math.abs(dx) - 1.35) / 0.6) ** 2) - ((v - my - 0.2) / 0.12) ** 2);
          u += Math.sign(dx) * corner * p.smile * 0.03;
          v += (corner * 0.045 + cheek * 0.022) * p.smile;
          if (p.v[i] < my) {
            // У губ раскрывается только сам рот, ниже — плавно опускается вся челюсть.
            const jaw = smooth(my, my - 0.24, p.v[i]);
            v -= p.open * 0.11 * (lips(dx) * (1 - jaw) + near * jaw) * smooth(p.chin - 0.2, p.chin + 0.05, p.v[i]);
          } else if (p.v[i] < my + 0.1) v += p.open * 0.02 * lips(dx) * smooth(my + 0.1, my, p.v[i]);
          place(u, v, l, fade, i);
        }
        if (p.open > 0.12 && intro === 1) {
          for (const [ix, iy] of inside) {
            const gap = p.open * 0.125 * lips(ix);
            place(mx + ix * 0.17 * (1 + p.smile * 0.22), my + 0.012 + (1 - ix * ix) * 0.004 + ix * ix * p.smile * 0.045 - iy * gap, iy < 0.34 && p.smile > 0.3 ? 1 : 0, Math.min(1, p.open * 3), -1);
          }
        }
      });

      // Флаг: собирается у говорящего, летит дугой, рассыпается у друга.
      const f = (clock - T.fly) / (T.land - T.fly);
      if (f > 0 && f < 1 && !still) {
        const e = f * f * (3 - 2 * f);
        const a = cx[scene.from] + (scene.from ? -1 : 1) * S * 0.42;
        const b = cx[1 - scene.from] + (scene.from ? 1 : -1) * S * 0.42;
        const x0 = a + (b - a) * e;
        const y0 = cy + S * 0.3 - Math.sin(Math.PI * e) * S * (wide ? 0.75 : 1.02);
        const half = S * (wide ? 0.3 : 0.34);
        const loose = Math.max(1 - smooth(0, 0.28, f), smooth(0.84, 1, f));
        const spin = Math.cos((e - 0.5) * 2.4);
        const r = (half / 24) * (0.82 - loose * 0.35);
        const paper = light ? "188 188 196" : "255 255 255";
        const [nx, ny] = [24, 15];
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const fx = (i / (nx - 1)) * 2 - 1;
          const fy = (j / (ny - 1)) * 2 - 1;
          const wave = Math.sin(fx * 3.2 - time * 9) * 0.09 * (fx + 1.2);
          const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
          const n1 = (h - Math.floor(h)) * 2 - 1;
          const n2 = ((h * 7.13) % 1) * 2;
          const px = x0 + (fx * spin + n1 * loose * 1.1) * half;
          const py = y0 + (fy * 0.64 + wave + n2 * loose * 0.6) * half;
          dot(px, py, r, 1 - loose * 0.75, flagColor(scene.flag, fx, fy, paper).split(" ").map(Number));
        }
      }

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, dots.subarray(0, used), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, used / 7);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // Разговор начинается, когда портреты собрались.
      if (now - born > 1400) clock += dt;
      if (clock > T.end) {
        clock = 0;
        turn = (turn + 1) % TALK.length;
      }
      const s = TALK[turn];
      const other = (1 - s.from) as 0 | 1;
      if (now / 1000 < tickle.current) say(0, null);
      else if (clock > 0.05 && clock < T.land - 0.3) say(s.from, s.say);
      else if (clock >= T.land && clock < T.laugh + 0.5) say(other, s.reply);
      else say(0, null);
      draw(now, dt);
      raf = visible ? requestAnimationFrame(tick) : 0;
    };

    const resize = () => {
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniform.size, W, H);
      gl.uniform1f(uniform.dpr, dpr);
      draw(performance.now(), still ? 1 : 0);
    };
    const theme = () => {
      fg = (getComputedStyle(canvas).getPropertyValue("--fg").trim() || "255 255 255").split(/\s+/).map(Number);
      light = fg[0] < 128;
      draw(performance.now(), 0);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      look.x = (e.clientX / innerWidth) * 2 - 1;
      look.y = (e.clientY / innerHeight) * 2 - 1;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    theme();
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible || still || raf) return;
        last = performance.now();
        born ||= last;
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.15 }
    );
    io.observe(canvas);
    window.addEventListener(THEME_EVENT, theme);
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      visible = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener(THEME_EVENT, theme);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <div className={`relative ${className}`}>
      <canvas
        ref={ref}
        role="img"
        aria-label="Команда YenWay: два портрета из точек"
        onClick={() => {
          haptic("tap");
          tickle.current = performance.now() / 1000 + 1.8;
        }}
        className="block w-full h-full cursor-pointer"
      />
      <AnimatePresence>
        {bubble && (
          <motion.div
            key={bubble.who + bubble.text}
            aria-hidden
            initial={{ opacity: 0, y: 12, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className={`pointer-events-none absolute top-4 rounded-2xl bg-accent text-ink px-4 py-2.5 font-display text-xs sm:text-base font-semibold whitespace-nowrap ${
              bubble.who ? "right-[3%] sm:right-[12%] origin-bottom-right rounded-br-md" : "left-[3%] sm:left-[12%] origin-bottom-left rounded-bl-md"
            }`}
          >
            {bubble.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

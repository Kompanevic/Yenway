"use client";

import { useEffect, useRef } from "react";
import { THEME_EVENT } from "@/lib/theme";

// Конец каждой сцены в ролике, секунды: на стыках точки рассыпаются и собираются.
const CUTS = [4.083, 7.167, 10.125, 12.5, 15.292, 18.292, 21.25, 23.958, 26.458];

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
// Каждый кадр — сетка точек в шахматном порядке. Размер и яркость точки берутся
// из ролика: верхняя половина кадра — светлота, нижняя — маска (где человек).
const FRAGMENT = `
precision highp float;
uniform sampler2D tex;
uniform vec2 res, mouse;
uniform vec4 rect;
uniform vec3 fg;
uniform float pitch, light, intro, cut, push;

float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main(){
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  // Точки расступаются под курсором.
  vec2 d = p - mouse;
  p -= d * push * 0.42 * exp(-dot(d, d) / (pitch * pitch * 150.0));
  float rowH = pitch * 0.866;
  float row0 = floor(p.y / rowH - 0.5);
  float ink = 0.0;
  for (int k = 0; k < 2; k++) {
    float row = row0 + float(k);
    float shift = mod(row, 2.0) * 0.5;
    float col = floor(p.x / pitch - shift);
    vec2 c = vec2((col + shift + 0.5) * pitch, (row + 0.5) * rowH);
    vec2 uv = (c - rect.xy) / rect.zw;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
    vec2 q = vec2(uv.x, clamp(uv.y, 0.003, 0.997) * 0.5);
    float l = texture2D(tex, q).r;
    float m = smoothstep(0.35, 0.65, texture2D(tex, q + vec2(0.0, 0.5)).r);
    float a = light > 0.5 ? 1.0 - l : l;
    // Человек: даже тёмная одежда остаётся видна мелкими точками.
    float body = 0.16 + 0.84 * pow(a, 0.85);
    // Сад и снег — еле заметно, к краям растворяются.
    float side = smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.7, uv.x) * smoothstep(0.0, 0.18, uv.y);
    float back = (light > 0.5 ? 0.35 * a : 0.3 * a * a) * side;
    float edge = smoothstep(0.0, 0.05, uv.x) * smoothstep(1.0, 0.95, uv.x);
    edge *= smoothstep(1.0, 0.94, uv.y);
    float n = rnd(vec2(col, row));
    float show = smoothstep(n * 0.7, n * 0.7 + 0.3, intro) * smoothstep(n * 0.6, n * 0.6 + 0.4, cut);
    float rad = pitch * mix(0.1 + 0.2 * back, 0.17 + 0.32 * body, m) * show;
    float alpha = mix(back, (0.2 + 0.8 * body) * edge, m) * show;
    ink = max(ink, alpha * smoothstep(rad + 0.6, rad - 0.6, distance(p, c)));
  }
  gl_FragColor = vec4(fg * ink, ink);
}`;

// Показ на первом экране, собранный из точек: люди вырезаны из фона заранее,
// точки рисует видеокарта — чётко на любом экране.
export default function RunwayDots({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { premultipliedAlpha: true, antialias: false });
    if (!canvas || !gl) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const attr = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) {
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    const u = (name: string) => gl.getUniformLocation(program, name);
    const at = Object.fromEntries(["res", "mouse", "rect", "fg", "pitch", "light", "intro", "cut", "push"].map((n) => [n, u(n)]));

    let raf = 0;
    let alive = true;
    let ready = false;
    let born = 0;
    let shownAt = -1;
    let dpr = 1;
    let push = 0;
    let hover = false;
    const mouse = { x: 0, y: 0 };

    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";

    const upload = (src: TexImageSource) => {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      ready = true;
    };

    const draw = (now: number) => {
      if (!ready) return;
      born ||= now;
      const intro = still ? 1 : Math.min(1, (now - born) / 1700);
      // Рядом со стыком сцен cut падает до нуля и возвращается.
      const t = video.currentTime;
      const near = still || shownAt < 0 ? 1 : Math.min(...[0, ...CUTS].map((c) => Math.abs(t - c)));
      push += ((hover ? 1 : 0) - push) * 0.12;
      gl.uniform2f(at.mouse, mouse.x * dpr, mouse.y * dpr);
      gl.uniform1f(at.push, push);
      gl.uniform1f(at.intro, intro);
      gl.uniform1f(at.cut, Math.min(1, near / 0.32));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const tick = (now: number) => {
      if (video.readyState >= 2 && video.currentTime !== shownAt) {
        shownAt = video.currentTime;
        upload(video);
      }
      draw(now);
      raf = alive && !still && window.scrollY <= window.innerHeight ? requestAnimationFrame(tick) : 0;
    };
    const play = () => {
      if (!still && window.scrollY <= window.innerHeight) video.play().catch(() => {});
    };
    // Под наехавшей панелью ничего не видно — не тратим батарею.
    const scroll = () => {
      if (still) return;
      if (window.scrollY > window.innerHeight) video.pause();
      else if (!raf) {
        play();
        raf = requestAnimationFrame(tick);
      }
    };

    const resize = () => {
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      // Компьютер — фигура справа во весь рост; телефон — по центру над текстом.
      const wide = W > H * 1.05;
      const h = wide ? H : H * 0.8;
      const w = h * 0.8;
      gl.uniform2f(at.res, canvas.width, canvas.height);
      gl.uniform4f(at.rect, ((wide ? W * 0.76 : W / 2) - w / 2) * dpr, 0, w * dpr, h * dpr);
      gl.uniform1f(at.pitch, Math.max(3.1, h / 185) * dpr);
      draw(performance.now());
    };
    const theme = () => {
      const fg = (getComputedStyle(canvas).getPropertyValue("--fg").trim() || "255 255 255").split(/\s+/).map(Number);
      gl.uniform3f(at.fg, fg[0] / 255, fg[1] / 255, fg[2] / 255);
      gl.uniform1f(at.light, fg[0] < 128 ? 1 : 0);
      draw(performance.now());
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * canvas.clientWidth;
      mouse.y = ((e.clientY - r.top) / r.height) * canvas.clientHeight;
      hover = e.clientY < r.bottom;
    };

    theme();
    resize();
    // Первый кадр — картинкой: видно сразу и там, где автозапуск видео запрещён.
    const poster = new Image();
    poster.onload = () => {
      if (!alive || shownAt >= 0) return;
      upload(poster);
      draw(performance.now());
    };
    poster.src = "/runway-dots.jpg";
    if (!still) {
      video.src = "/runway-dots.mp4";
      play();
      raf = requestAnimationFrame(tick);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener(THEME_EVENT, theme);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", play, { passive: true });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      video.pause();
      video.removeAttribute("src");
      video.load();
      ro.disconnect();
      window.removeEventListener(THEME_EVENT, theme);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", play);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={`block w-full h-full ${className}`} />;
}

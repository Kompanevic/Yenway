// 3D-фигуры из точек для DotScene. Все считаются формулами — без файлов моделей.
// Координаты примерно в шаре радиуса 1, ось y — вверх. У каждой точки есть
// нормаль (точки с обратной стороны не рисуются — фигура выглядит плотной),
// группа (часть фигуры — для раскраски) и яркость.
export interface DotShape {
  count: number;
  pos: Float32Array;
  nor: Float32Array;
  group: Uint8Array;
  glow: Float32Array;
}

type V2 = [number, number];
type V3 = [number, number, number];

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

class Builder {
  private p: number[] = [];
  private n: number[] = [];
  private g: number[] = [];
  private w: number[] = [];

  add(p: V3, n: V3, group = 0, glow = 1) {
    const l = Math.hypot(...n) || 1;
    this.p.push(...p);
    this.n.push(n[0] / l, n[1] / l, n[2] / l);
    this.g.push(group);
    this.w.push(glow);
  }

  // Сдвиг в центр и масштаб; поворот на месте — функцией map.
  build(center: V3 = [0, 0, 0], scale = 1): DotShape {
    const pos = new Float32Array(this.p);
    for (let i = 0; i < pos.length; i++) pos[i] = (pos[i] - center[i % 3]) * scale;
    return { count: this.g.length, pos, nor: new Float32Array(this.n), group: new Uint8Array(this.g), glow: new Float32Array(this.w) };
  }
}

// Точки замкнутого контура через равные расстояния: [точка, наружная нормаль].
function evenly(contour: (t: number) => V2, step: number): [V2, V2][] {
  const M = 360;
  const pts = Array.from({ length: M + 1 }, (_, i) => contour(i / M));
  const len = [0];
  for (let i = 1; i <= M; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const n = Math.max(3, Math.round(len[M] / step));
  const out: [V2, V2][] = [];
  for (let k = 0, i = 1; k < n; k++) {
    const target = (len[M] * k) / n;
    while (len[i] < target) i++;
    const f = (target - len[i - 1]) / (len[i] - len[i - 1] || 1);
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    const l = Math.hypot(dx, dy) || 1;
    // Контуры обходим против часовой — наружу смотрит (dy, -dx).
    out.push([[mix(pts[i - 1][0], pts[i][0], f), mix(pts[i - 1][1], pts[i][1], f)], [dy / l, -dx / l]]);
  }
  return out;
}

const oval = (a: number, b: number, e = 2, cx = 0, cz = 0) => (t: number): V2 => {
  const c = Math.cos(t * TAU);
  const s = Math.sin(t * TAU);
  return [cx + a * Math.sign(c) * Math.abs(c) ** (2 / e), cz + b * Math.sign(s) * Math.abs(s) ** (2 / e)];
};

// Кусочно-линейная функция по опорным точкам [x, y].
function curve(points: V2[]) {
  return (x: number) => {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      if (x <= points[i][0]) return mix(points[i - 1][1], points[i][1], smooth(points[i - 1][0], points[i][0], x) * 0.35 + ((x - points[i - 1][0]) / (points[i][0] - points[i - 1][0])) * 0.65);
    }
    return points[points.length - 1][1];
  };
}

/* ---------- Высокий кроссовок: толстая подошва, большой язык, шнуровка ---------- */

// Группы: 0 — верх, 1 — подошва, 2 — шнурки и язык.
function sneaker(): DotShape {
  const b = new Builder();
  const D = 0.047;
  const SOLE = 0.27;
  // Подошва: шире в носке, уже в середине.
  const widen = (x: number) => 0.31 + 0.075 * Math.exp(-(((x - 0.42) / 0.38) ** 2)) - 0.025 * Math.exp(-(((x + 0.15) / 0.25) ** 2));
  const last = (grow: number) => (t: number): V2 => {
    const [x, z] = oval(1.02 + grow, 1, 2.7)(t);
    return [x, z * (widen(x) + grow)];
  };
  const layers = Math.round(SOLE / D);
  for (let k = 0; k <= layers; k++) {
    const y = (SOLE * k) / layers;
    const tread = k < 2;
    for (const [[x, z], [nx, nz]] of evenly(last(k === layers ? 0.0 : 0.035), D)) {
      // Протектор — зубцы по нижнему краю.
      if (tread && Math.sin(x * 26) > 0.35) continue;
      b.add([x, y, z], [nx, k === layers ? 0.9 : 0, nz], 1, k === layers - 1 ? 1.5 : 1.05);
    }
  }

  // Силуэт спереди: носок → подъём → голенище. По нему идём ровными шагами.
  const front: V2[] = [
    [0.95, SOLE], [0.985, 0.36], [0.95, 0.46], [0.85, 0.545], [0.7, 0.6], [0.52, 0.665], [0.36, 0.76],
    [0.22, 0.88], [0.11, 1.02], [0.05, 1.18], [0.04, 1.36], [0.08, 1.56]
  ];
  const back = curve([[SOLE, -0.96], [0.5, -0.99], [0.85, -0.9], [1.15, -0.87], [1.56, -0.93]]);
  const steps: { x: number; y: number; nx: number; ny: number }[] = [];
  let rest = 0;
  for (let i = 1; i < front.length; i++) {
    const [ax, ay] = front[i - 1];
    const [cx, cy] = front[i];
    const l = Math.hypot(cx - ax, cy - ay);
    for (let s = rest; s < l; s += D) steps.push({ x: mix(ax, cx, s / l), y: mix(ay, cy, s / l), nx: (cy - ay) / l, ny: (ax - cx) / l });
    rest = (rest - l) % D;
    if (rest < 0) rest += D;
  }
  let lastFull = -1;
  for (const s of steps) {
    // На пологом подъёме уровни идут часто: целиком рисуем только каждый
    // отстоящий на D, у остальных — лишь переднюю часть.
    const full = s.y - lastFull >= D * 0.92;
    if (full) lastFull = s.y;
    const xb = back(s.y);
    const half = (s.x - xb) / 2;
    const w = mix(0.335, 0.255, smooth(0.5, 1.1, s.y));
    const ring = (t: number): V2 => {
      const [x, z] = oval(half, 1, 2.35, (s.x + xb) / 2)(t);
      return [x, z * Math.min(w, widen(x) - 0.012)];
    };
    for (const [[x, z], [nx, nz]] of evenly(ring, D)) {
      if (!full && x < s.x - 0.2) continue;
      const lead = smooth(s.x - 0.35, s.x, x);
      // Панели: носок и пятка светлее, на боку — косая вставка.
      const toe = x > 0.6;
      const heel = x < -0.62 && s.y < 1.02;
      const stripe = Math.abs(z) > 0.12 && x > -0.62 && x < 0.34 && Math.abs(s.y - (0.62 - (x + 0.1) * 0.62)) < 0.085;
      b.add([x, s.y, z], [nx + s.nx * lead * 0.5, s.ny * lead * 1.5, nz], 0, stripe ? 1.9 : toe || heel ? 1.2 : 0.72);
    }
  }

  // Верхний кант.
  const top = front[front.length - 1];
  for (const [[x, z], [nx, nz]] of evenly(oval((top[0] - back(1.56)) / 2 + 0.012, 0.27, 2.35, (top[0] + back(1.56)) / 2), D * 0.7)) b.add([x, 1.585, z], [nx, 0.8, nz], 0, 1.5);

  // Язык — над голенищем, чуть наклонён вперёд.
  for (let y = 1.6; y < 1.86; y += D) {
    const w = 0.19 - Math.max(0, y - 1.76) * 0.7;
    for (let z = -w; z <= w + 0.001; z += D) {
      const x = 0.09 + (y - 1.56) * 0.32 - z * z * 1.2;
      b.add([x, y, z], [1, 0.1, z * 1.5], 2, 1.25);
      b.add([x - 0.04, y, z], [-1, 0, 0], 2, 0.9);
    }
  }

  // Шнуровка — светлые перекладины поперёк подъёма.
  const lace = steps.filter((s) => s.y > 0.68 && s.y < 1.52);
  for (let k = 0; k < lace.length; k += 3) {
    const s = lace[k];
    for (let z = -0.15; z <= 0.151; z += 0.025) b.add([s.x + s.nx * 0.035 - z * z * 1.3, s.y + s.ny * 0.035, z], [s.nx, s.ny + 0.15, z * 2.2], 2, 2);
  }
  return b.build([0.02, 0.9, 0], 0.84);
}

/* ---------- Образ: футболка, брюки, ботинки ---------- */

// Группы: 0 — верх, 1 — низ, 2 — обувь.
function outfit(): DotShape {
  const b = new Builder();
  const D = 0.043;
  const tube = (from: V3, to: V3, r0: number, r1: number, group: number, skip?: (p: V3) => boolean, edge = true) => {
    const ax: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const len = Math.hypot(...ax);
    const a = ax.map((v) => v / len) as V3;
    // Базис поперёк оси: u — в плоскости xy, v — вперёд.
    const u: V3 = [a[1], -a[0], 0];
    const ul = Math.hypot(...u);
    const n = Math.round(len / D);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      for (const [[x, z], [nx, nz]] of evenly(oval(mix(r0, r1, t), mix(r0, r1, t) * 0.92), D)) {
        const p: V3 = [from[0] + ax[0] * t + (u[0] / ul) * x, from[1] + ax[1] * t + (u[1] / ul) * x, from[2] + ax[2] * t + z];
        if (!skip?.(p)) b.add(p, [(u[0] / ul) * nx, (u[1] / ul) * nx, nz], group, edge && i === n ? 1.6 : 1);
      }
    }
  };

  // Футболка: оверсайз, плечи покатые.
  const w = curve([[0.02, 0.37], [0.45, 0.375], [0.72, 0.37], [0.8, 0.31], [0.87, 0.16]]);
  const d = curve([[0.02, 0.215], [0.5, 0.23], [0.72, 0.2], [0.87, 0.12]]);
  for (let y = 0.02; y <= 0.87; y += y > 0.7 ? D * 0.62 : D) {
    const slope = y > 0.7 ? 0.9 : 0;
    for (const [[x, z], [nx, nz]] of evenly(oval(w(y), d(y), 2.3), D)) b.add([x, y, z], [nx, slope, nz], 0, y < 0.03 ? 1.6 : y > 0.85 ? 1.7 : 1);
  }
  for (const s of [-1, 1]) tube([s * 0.3, 0.68, 0], [s * 0.57, 0.3, 0.02], 0.145, 0.15, 0, (p) => Math.abs(p[0]) < 0.34 && p[1] < 0.72);

  // Брюки: пояс и широкие штанины.
  for (let y = -0.02; y > -0.17; y -= D) for (const [[x, z], [nx, nz]] of evenly(oval(0.32, 0.19, 2.3), D)) b.add([x, y, z], [nx, 0, nz], 1, y === -0.02 ? 1.5 : 1);
  for (const s of [-1, 1]) tube([s * 0.165, -0.17, 0], [s * 0.19, -0.83, 0], 0.165, 0.15, 1);

  // Ботинки.
  for (const s of [-1, 1]) {
    for (let y = -1; y <= -0.84; y += D * 0.9) {
      const h = (y + 1) / 0.17;
      const reach = mix(0.29, 0.15, smooth(0.35, 1, h));
      for (const [[x, z], [nx, nz]] of evenly(oval(0.115, (reach + 0.13) / 2, 2.5, 0, (reach - 0.13) / 2), D * 0.85)) b.add([s * 0.2 + x, y, z], [nx, h * 0.6, nz], 2, y === -1 ? 1.5 : 1.1);
    }
  }
  return b.build([0, -0.065, 0], 1);
}

/* ---------- Плоские фигуры с объёмом: звезда, сердце, облачко ---------- */

function puff(poly: V2[], depth: number, group: (x: number, y: number) => number = () => 0, glow: (x: number, y: number) => number = () => 1): DotShape {
  const b = new Builder();
  const D = 0.052;
  const edge = (x: number, y: number) => {
    let best = Infinity;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j];
      const [cx, cy] = poly[i];
      const t = clamp(((x - ax) * (cx - ax) + (y - ay) * (cy - ay)) / ((cx - ax) ** 2 + (cy - ay) ** 2 || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - mix(ax, cx, t), y - mix(ay, cy, t)));
      if (ay > y !== cy > y && x < ((cx - ax) * (y - ay)) / (cy - ay) + ax) inside = !inside;
    }
    return inside ? best : -best;
  };
  const height = (x: number, y: number) => {
    const e = edge(x, y);
    return e <= 0 ? 0 : depth * Math.sqrt(1 - (1 - Math.min(1, e / 0.34)) ** 2);
  };
  for (let row = 0, y = -1.1; y <= 1.1; y += D * 0.87, row++) {
    for (let x = -1.2 + (row % 2) * D * 0.5; x <= 1.2; x += D) {
      if (edge(x, y) < 0.012) continue;
      const h = height(x, y);
      const n: V3 = [(height(x - 0.01, y) - height(x + 0.01, y)) / 0.02, (height(x, y - 0.01) - height(x, y + 0.01)) / 0.02, 1];
      for (const s of [1, -1]) b.add([x, y, s * h], [n[0], n[1], s], group(x, y), glow(x, y));
    }
  }
  return b.build();
}

// Группа — номер луча по часовой стрелке от верхнего (для оценки 1–5).
function star(): DotShape {
  const poly = Array.from({ length: 10 }, (_, i): V2 => {
    const a = Math.PI / 2 - (i * Math.PI) / 5;
    const r = i % 2 ? 0.47 : 1.04;
    return [Math.cos(a) * r, Math.sin(a) * r - 0.06];
  });
  return puff(poly, 0.27, (x, y) => ((Math.round((Math.PI / 2 - Math.atan2(y + 0.06, x)) / (TAU / 5)) % 5) + 5) % 5);
}

function heart(): DotShape {
  return puff(
    Array.from({ length: 80 }, (_, i): V2 => {
      const t = -(i / 80) * TAU;
      return [(16 * Math.sin(t) ** 3) / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.12];
    }),
    0.36
  );
}

function bubble(): DotShape {
  const poly: V2[] = [];
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 8; i++) poly.push([cx + 0.32 * Math.cos(from + (i / 8) * (Math.PI / 2)), cy + 0.32 * Math.sin(from + (i / 8) * (Math.PI / 2))]);
  };
  corner(0.68, 0.42, 0);
  corner(-0.68, 0.42, Math.PI / 2);
  corner(-0.68, -0.22, Math.PI);
  poly.push([-0.5, -0.54], [-0.62, -0.95], [-0.12, -0.54]);
  corner(0.68, -0.22, -Math.PI / 2);
  // Три точки «печатает…» — светлее.
  return puff(poly, 0.2, undefined, (x, y) => ([-0.42, 0, 0.42].some((c) => Math.hypot(x - c, y - 0.1) < 0.13) ? 2.6 : 0.6));
}

/* ---------- Посылка, цепочка-ссылка, самолётик, монета ---------- */

function parcel(): DotShape {
  const b = new Builder();
  const [X, Y, Z] = [0.72, 0.52, 0.6];
  const N = 25;
  const face = (o: (u: number, v: number) => V3, n: V3, glow: (u: number, v: number) => number, nu: number, nv: number) => {
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = (i / nu) * 2 - 1;
      const v = (j / nv) * 2 - 1;
      const rim = i === 0 || j === 0 || i === nu || j === nv;
      b.add(o(u, v), n, 0, rim ? 1.5 : glow(u, v));
    }
  };
  const nx = Math.round(N * X * 1.35), ny = Math.round(N * Y * 1.35), nz = Math.round(N * Z * 1.35);
  // Скотч — светлая полоса через верх и на бока.
  const tape = (v: number) => (Math.abs(v) < 0.17 ? 2.1 : 0.62);
  face((u, v) => [u * X, Y, v * Z], [0, 1, 0], (_, v) => tape(v), nx, nz);
  face((u, v) => [u * X, -Y, v * Z], [0, -1, 0], () => 0.6, nx, nz);
  for (const s of [1, -1]) {
    face((u, v) => [s * X, v * Y, u * Z], [s, 0, 0], (u, v) => (v > 0.45 ? tape(u) : 0.62), nz, ny);
    // Наклейка с адресом на передней стороне.
    face((u, v) => [u * X, v * Y, s * Z], [0, 0, s], (u, v) => (u > 0.12 && u < 0.8 && v > -0.62 && v < 0.12 ? (Math.abs(v + 0.05) < 0.07 || Math.abs(v + 0.4) < 0.07 ? 2.2 : 1.15) : 0.62), nx, ny);
  }
  return b.build([0, 0, 0], 1.02);
}

function chain(): DotShape {
  const b = new Builder();
  const R = 0.3, L = 0.3, r = 0.125, D = 0.047;
  for (const [cx, flat] of [[-0.36, 1], [0.36, 0]] as const) {
    const path = (t: number): V2 => {
      const [c, s] = [Math.cos(t * TAU), Math.sin(t * TAU)];
      return [R * c + Math.sign(c) * L * smooth(0, 0.12, Math.abs(c)), R * s];
    };
    for (const [[x, y], [nx, ny]] of evenly(path, D * 0.95)) {
      const n = Math.round((TAU * r) / D);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const p: V3 = [x + nx * ca * r, y + ny * ca * r, sa * r];
        const q: V3 = [nx * ca, ny * ca, sa];
        // Второе звено повёрнуто на 90° и продето в первое.
        b.add(flat ? [p[0] + cx, p[1], p[2]] : [p[0] + cx, -p[2], p[1]], flat ? q : [q[0], -q[2], q[1]], flat ? 0 : 1, flat ? 1.1 : 0.85);
      }
    }
  }
  return b.build();
}

// Бумажный самолётик (Telegram).
function plane(): DotShape {
  const b = new Builder();
  const nose: V3 = [1.05, 0.12, 0];
  const tri = (a: V3, c: V3, d: V3, glow: number) => {
    const u: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const v: V3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const rows = Math.round(Math.max(Math.hypot(...u), Math.hypot(...v)) / 0.05);
    const wide = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
    for (let i = 1; i <= rows; i++) {
      const cols = Math.max(1, Math.round((wide * i) / rows / 0.05));
      for (let j = 0; j <= cols; j++) {
        const [s, t] = [(i / rows) * (1 - j / cols), (i / rows) * (j / cols)];
        const p: V3 = [a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t, a[2] + u[2] * s + v[2] * t];
        const rim = i === rows || j === 0 || j === cols ? 1.6 : 1;
        for (const k of [1, -1]) b.add(p, [n[0] * k, n[1] * k, n[2] * k], 0, glow * rim);
      }
    }
  };
  for (const s of [1, -1]) {
    tri(nose, [-0.95, 0.42, s * 0.92], [-0.72, 0.14, s * 0.1], 1);
    tri(nose, [-0.72, 0.14, s * 0.1], [-0.62, -0.42, 0], 0.7);
  }
  return b.build([0, 0, 0], 1);
}

/* ---------- Кепка и сумка (поиск вещи) ---------- */

function cap(): DotShape {
  const b = new Builder();
  const D = 0.05;
  const [A, C, H] = [0.76, 0.64, 0.68];
  for (let a = 0; a < 1.5; a += D / 0.72) {
    const r = Math.cos(a) ** 0.8;
    for (const [[x, z], [nx, nz]] of evenly(oval(A * r, C * r), D)) {
      // Швы шести клиньев и нашивка спереди — светлее.
      const turn = Math.atan2(z / C, x / A);
      const seam = Math.abs(Math.sin(turn * 3 + Math.PI / 2)) < 0.085 / Math.max(0.25, r);
      const patch = x > 0.3 && Math.abs(z) < 0.2 && a > 0.32 && a < 0.72;
      b.add([x, H * Math.sin(a), z], [nx, Math.tan(a) * 0.9, nz], 0, patch ? 2 : a < 0.05 || seam ? 1.5 : 0.85);
    }
  }
  for (const [[x, z]] of evenly(oval(0.05, 0.05), 0.045)) b.add([x, H + 0.03, z], [x, 1, z], 0, 1.8);
  // Козырёк: выгнут дугой, чуть опущен вперёд.
  for (let s = 0.03; s <= 0.62; s += D) {
    const reach = 1.12 - Math.max(0, s - 0.3) * 0.75;
    const n = Math.round((2 * reach * (C + s * 0.3)) / D);
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1;
      const ang = t * reach;
      const z = (C + s * 0.16) * Math.sin(ang);
      const x = A * Math.cos(ang) + s * Math.cos(ang * 0.55);
      const rim = s > 0.57 || i === 0 || i === n;
      for (const k of [1, -1]) b.add([x, -s * 0.16 - z * z * 0.24 + k * 0.012, z], [0.25 * k, k, z * 0.7 * k], 1, rim ? 1.6 : 1);
    }
  }
  return b.build([0.22, 0.2, 0], 0.98);
}

function bag(): DotShape {
  const b = new Builder();
  const D = 0.052;
  const TOP = 0.34;
  const BOTTOM = -0.82;
  for (let y = BOTTOM; y <= TOP + 0.001; y += D) {
    const t = (y - BOTTOM) / (TOP - BOTTOM);
    const w = mix(0.84, 0.7, t);
    const d = mix(0.33, 0.13, t);
    for (const [[x, z], [nx, nz]] of evenly(oval(w, d, 3.4), D)) {
      const strap = Math.abs(Math.abs(x) - 0.4) < 0.045;
      const zip = y > TOP - D * 1.5;
      b.add([x, y, z], [nx, 0.18, nz], 0, zip || strap || t < 0.03 ? 1.6 : 0.85);
    }
  }
  // Две ручки — дуги из тонкой трубки.
  for (const side of [1, -1]) {
    for (let k = 0; k <= 30; k++) {
      const a = (k / 30) * Math.PI;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      for (let j = 0; j < 5; j++) {
        const q = (j / 5) * TAU;
        const r = 0.035 * Math.cos(q);
        b.add([cx * (0.4 + r), TOP + cy * (0.56 + r), side * (0.11 + 0.05 * cy) + 0.035 * Math.sin(q)], [cx * Math.cos(q), cy * Math.cos(q), Math.sin(q)], 1, 1.3);
      }
    }
  }
  return b.build([0, 0.04, 0], 1.02);
}

// Монета с символом валюты: символ берём из фирменного шрифта.
function coin(symbol: string): DotShape {
  const b = new Builder();
  const D = 0.05;
  const T = 0.1;
  for (let r = 0.98; r > 0.86; r -= D * 1.05) for (const [[x, y]] of evenly(oval(r, r), D)) for (const s of [1, -1]) b.add([x, y, s * T], [0, 0, s], 0, 1.1);
  for (let z = -T; z <= T + 0.001; z += T / 2) for (const [[x, y], [nx, ny]] of evenly(oval(1.02, 1.02), D)) b.add([x, y, z], [nx, ny, 0], 0, 1);

  const S = 200;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return b.build();
  ctx.font = `800 ${S * 0.62}px "Unbounded Variable", system-ui, sans-serif`;
  ctx.textAlign = "center";
  const m = ctx.measureText(symbol);
  ctx.fillText(symbol, S / 2, S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  const px = ctx.getImageData(0, 0, S, S).data;
  const step = 5;
  for (let j = 0, row = 0; j < S; j += step, row++) for (let i = (row % 2) * 2; i < S; i += step) {
    if (px[(j * S + i) * 4 + 3] < 128) continue;
    const x = (i / S - 0.5) * 1.75;
    const y = (0.5 - j / S) * 1.75;
    for (const s of [1, -1]) b.add([s * x, y, s * (T + 0.05)], [0, 0, s], 1, 1.9);
  }
  return b.build([0, 0, 0], 0.96);
}

const MAKERS = {
  sneaker,
  outfit,
  star,
  heart,
  bubble,
  parcel,
  chain,
  plane,
  cap,
  bag,
  rub: () => coin("₽"),
  jpy: () => coin("¥"),
  usd: () => coin("$"),
  eur: () => coin("€"),
  krw: () => coin("₩")
};
export type DotShapeName = keyof typeof MAKERS;

const cache = new Map<DotShapeName, DotShape>();

export function dotShape(name: DotShapeName): DotShape {
  let s = cache.get(name);
  if (!s) cache.set(name, (s = MAKERS[name]()));
  return s;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import DotScene, { type DotTint } from "./DotScene";
import { LEGIT_ANGLES, VERDICT_LABEL, type VerdictKind } from "@/lib/legit";

const SCAN = 3.6;
const HOLD = 4.2;
const TILT = 0.22;
const FIT = 0.42;
// Нижний и верхний край кроссовка в координатах фигуры.
const LOW = -0.8;
const HIGH = 0.86;
const ORDER: VerdictKind[] = ["legit", "fake"];

// Пример проверки: сканер проходит по паре снизу вверх, затем вердикт заливает
// её зелёным или красным.
export default function LegitScanner({ className = "" }: { className?: string }) {
  const started = useRef(0);
  const verdict = useRef<VerdictKind>("legit");
  const [phase, setPhase] = useState<"scan" | VerdictKind>("scan");
  const [step, setStep] = useState(0);

  useEffect(() => {
    let round = 0;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const run = () => {
      const v = ORDER[round++ % ORDER.length];
      verdict.current = v;
      started.current = performance.now();
      setPhase("scan");
      timers = LEGIT_ANGLES.map((_, i) => setTimeout(() => setStep(i), (i / LEGIT_ANGLES.length) * SCAN * 1000));
      timers.push(setTimeout(() => setPhase(v), SCAN * 1000), setTimeout(run, (SCAN + HOLD) * 1000));
    };
    run();
    return () => timers.forEach(clearTimeout);
  }, []);

  const beam = (now: number) => {
    const t = Math.min(1, (now - started.current) / 1000 / SCAN);
    return LOW + (HIGH - LOW) * (t * t * (3 - 2 * t));
  };

  const tint: DotTint = (out, _x, y, _z, _g, now) => {
    const t = (now - started.current) / 1000;
    if (t < SCAN) {
      const d = beam(now) - y;
      out.gain = Math.abs(d) < 0.045 ? 3 : d > 0 ? 1.1 : 0.5;
      return;
    }
    // Вердикт поднимается волной; перед новым сканом так же гаснет.
    const h = (y - LOW) / (HIGH - LOW);
    const rise = (t - SCAN) / 0.7;
    const fall = (t - SCAN - HOLD + 0.7) / 0.7;
    if (h < fall) out.gain = 0.5;
    else if (h < rise) {
      out.color = verdict.current === "legit" ? 1 : 2;
      out.gain = rise - h < 0.18 ? 2.6 : 1.45;
    }
  };

  const overlay = (ctx: CanvasRenderingContext2D, size: number, now: number) => {
    const t = (now - started.current) / 1000;
    if (t >= SCAN) return;
    const y = size / 2 - beam(now) * Math.cos(TILT) * size * FIT;
    const rgb = getComputedStyle(ctx.canvas).getPropertyValue("--fg");
    const line = ctx.createLinearGradient(size * 0.06, 0, size * 0.94, 0);
    line.addColorStop(0, `rgb(${rgb} / 0)`);
    line.addColorStop(0.5, `rgb(${rgb} / 0.9)`);
    line.addColorStop(1, `rgb(${rgb} / 0)`);
    ctx.globalAlpha = Math.min(1, t * 4, (SCAN - t) * 4);
    ctx.fillStyle = line;
    ctx.fillRect(size * 0.06, y - 0.75, size * 0.88, 1.5);
    // Мягкий свет под лучом — по уже проверенной части.
    ctx.globalAlpha *= 0.1;
    for (let i = 0; i < 9; i++) ctx.fillRect(size * 0.06, y + i * size * 0.008, size * 0.88, size * 0.008 * (1 - i / 9));
    ctx.globalAlpha = 1;
  };

  const legit = phase === "legit";
  return (
    <div className={`relative ${className}`}>
      <DotScene shape="sneaker" yaw={-0.6} spin={0.5} tilt={TILT} fit={FIT} palette={["--legit", "--fake"]} tint={tint} overlay={overlay} className="w-full" />
      <div className="pointer-events-none absolute inset-x-0 -bottom-3 sm:bottom-0 flex justify-center h-12">
        <AnimatePresence mode="wait" initial={false}>
          {phase === "scan" ? (
            <motion.div
              key="scan"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2.5 h-10 rounded-full border border-line bg-panel/80 backdrop-blur px-4 text-sm text-white/70"
            >
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              {LEGIT_ANGLES[step]}
            </motion.div>
          ) : (
            <motion.div
              key={phase}
              initial={{ opacity: 0, scale: 1.7, rotate: -10 }}
              animate={{ opacity: 1, scale: 1, rotate: -3 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className={`h-12 flex items-center rounded-xl bg-ink/90 backdrop-blur border-2 px-6 font-display text-xl font-bold tracking-widest ${
                legit ? "border-emerald-300 text-emerald-300" : "border-red-400 text-red-400"
              }`}
            >
              {legit ? "✓" : "✕"} {VERDICT_LABEL[phase]}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

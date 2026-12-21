"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "framer-motion";
import DotScene from "./DotScene";
import type { DotShapeName } from "@/lib/dot-shapes";

const STEPS: { shape: DotShapeName; title: string; text: string }[] = [
  { shape: "chain", title: "Вставляете ссылку", text: "На любую вещь с площадок Японии, Кореи, Китая, Европы и США." },
  { shape: "rub", title: "Считаем стоимость", text: "Курс, комиссия и страховка — сразу, без ожидания менеджера." },
  { shape: "plane", title: "Пишем в Telegram", text: "Уточняем размер и детали, отвечаем на вопросы, оформляем заказ." },
  { shape: "parcel", title: "Выкупаем и везём", text: "Застрахованная посылка едет к вам, статус видно в профиле." }
];

// Экран закреплён, пока листают: точки перелетают из одной фигуры в другую,
// вместе с ними сменяется шаг.
export default function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [step, setStep] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => setStep(Math.min(STEPS.length - 1, Math.max(0, Math.floor(v * STEPS.length)))));

  return (
    <section ref={ref} className="relative" style={{ height: `${STEPS.length * 85 + 40}svh` }}>
      <div className="sticky top-0 h-[100svh] flex items-center overflow-hidden">
        <div className="w-full max-w-7xl mx-auto px-6 pt-16 grid lg:grid-cols-2 items-center gap-2 lg:gap-10">
          <DotScene shape={STEPS[step].shape} yaw={0.45} spin={0} tilt={0.3} fit={0.39} className="w-[min(78vw,46svh)] lg:w-full lg:max-w-[620px] mx-auto lg:order-2" />
          <div className="lg:order-1">
            <div className="flex gap-1.5 mb-6 max-w-[220px]">
              {STEPS.map((s, i) => (
                <span key={s.shape} className="h-1 flex-1 rounded-full bg-white/15 overflow-hidden">
                  <span className={`block h-full bg-white origin-left transition-transform duration-500 ${i <= step ? "scale-x-100" : "scale-x-0"}`} />
                </span>
              ))}
            </div>
            <div className="grid min-h-[190px] sm:min-h-[260px]">
              <AnimatePresence initial={false}>
                <motion.div
                  key={step}
                  className="[grid-area:1/1]"
                  initial={{ opacity: 0, y: 36, filter: "blur(10px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -36, filter: "blur(10px)" }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="font-display text-sm text-white/40 tabular-nums">
                    {step + 1} / {STEPS.length}
                  </div>
                  <h2 className="mt-3 font-display text-4xl sm:text-6xl font-bold leading-[1.02] tracking-tight">{STEPS[step].title}</h2>
                  <p className="mt-4 sm:mt-6 text-white/60 text-lg sm:text-xl max-w-md">{STEPS[step].text}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

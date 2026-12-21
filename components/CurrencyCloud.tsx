"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import DotScene from "./DotScene";
import type { DotShapeName } from "@/lib/dot-shapes";
import { REGIONS, type RegionKey } from "@/lib/regions";

export const REGION_EVENT = "yenway:calc-region";
export const PRICED_EVENT = "yenway:calc-priced";

const COIN: Record<RegionKey, DotShapeName> = { japan: "jpy", china: "jpy", korea: "krw", usa: "usd", europe: "eur" };
const STEPS = ["Цена на площадке", "Считаем в рублях", "Выкупаем и отправляем"];

// Монета страны → рубль → посылка. Слушает калькулятор: сменили регион —
// меняется монета, посчитали — собирается рубль.
export default function CurrencyCloud({ className = "" }: { className?: string }) {
  const [region, setRegion] = useState<RegionKey>("japan");
  const [step, setStep] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStep((s) => (s + 1) % 3), 3600);
    return () => clearTimeout(timer.current);
  }, [step, region]);

  useEffect(() => {
    const change = (e: Event) => {
      setRegion((e as CustomEvent<RegionKey>).detail);
      setStep(0);
    };
    const priced = () => setStep(1);
    window.addEventListener(REGION_EVENT, change);
    window.addEventListener(PRICED_EVENT, priced);
    return () => {
      window.removeEventListener(REGION_EVENT, change);
      window.removeEventListener(PRICED_EVENT, priced);
    };
  }, []);

  const shape: DotShapeName = step === 0 ? COIN[region] : step === 1 ? "rub" : "parcel";
  return (
    <div className={className}>
      <DotScene shape={shape} yaw={0.45} spin={0} tilt={0.24} fit={0.38} className="w-full" />
      <div className="h-6 flex justify-center text-sm text-white/50">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={`${step}-${region}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            {step === 0 ? `${REGIONS[region].name} · ${REGIONS[region].currency}` : STEPS[step]}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}

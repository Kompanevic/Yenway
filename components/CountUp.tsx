"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";

// Число плавно «набегает» до нового значения: сначала от нуля, когда появилось
// на экране, потом — от предыдущего.
export default function CountUp({ to, duration = 1.6, className = "" }: { to: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const shown = useRef(0);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const set = (v: number) => {
      shown.current = v;
      setN(Math.round(v));
    };
    if (reduce) return set(to);
    const c = animate(shown.current, to, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: set });
    return () => c.stop();
  }, [inView, to, duration, reduce]);
  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {n.toLocaleString("ru-RU")}
    </span>
  );
}

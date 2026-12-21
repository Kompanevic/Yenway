"use client";

import { useEffect, useRef, useState } from "react";
import DotScene, { type DotTint } from "./DotScene";
import type { DotShapeName } from "@/lib/dot-shapes";

export const RATING_EVENT = "yenway:rating";
const SHAPES: DotShapeName[] = ["star", "heart", "bubble"];

// Звезда → сердце → сообщение. Ставят оценку в форме — собирается звезда, и
// загорается столько лучей, сколько поставили.
export default function ReviewsCloud({ className }: { className?: string }) {
  const [shape, setShape] = useState<DotShapeName>("star");
  const rating = useRef(0);

  useEffect(() => {
    let i = 0;
    const t = setInterval(() => !rating.current && setShape(SHAPES[++i % SHAPES.length]), 5200);
    const rate = (e: Event) => {
      rating.current = (e as CustomEvent<number>).detail;
      if (rating.current) setShape("star");
    };
    window.addEventListener(RATING_EVENT, rate);
    return () => {
      clearInterval(t);
      window.removeEventListener(RATING_EVENT, rate);
    };
  }, []);

  const tint: DotTint = (out, _x, _y, _z, group) => {
    if (!rating.current) return;
    const lit = group < rating.current;
    out.color = lit ? 1 : 0;
    out.gain = lit ? 1.7 : 0.3;
  };
  return <DotScene shape={shape} yaw={-0.15} spin={0} tilt={0.05} fit={0.38} palette={["--gold"]} tint={tint} className={className} />;
}

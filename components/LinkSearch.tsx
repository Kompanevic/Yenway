"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { haptic } from "@/lib/tg-webapp";

const EXAMPLES = ["jp.mercari.com/item/…", "grailed.com/listings/…", "item.taobao.com/…", "musinsa.com/products/…"];

// Подсказка в поле «печатается» и стирается, по очереди для разных площадок.
function useTyping(paused: boolean): string {
  const [text, setText] = useState(EXAMPLES[0]);
  useEffect(() => {
    if (paused) return;
    let i = 0;
    let n = EXAMPLES[0].length;
    let step = -1;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      n += step;
      setText(EXAMPLES[i].slice(0, n));
      let wait = step > 0 ? 55 : 24;
      if (n === 0) {
        i = (i + 1) % EXAMPLES.length;
        step = 1;
      } else if (n === EXAMPLES[i].length) {
        step = -1;
        wait = 2200;
      }
      t = setTimeout(tick, wait);
    };
    t = setTimeout(tick, 2600);
    return () => clearTimeout(t);
  }, [paused]);
  return text;
}

// «Вставьте ссылку → Рассчитать»: открывает калькулятор, где цена подставится сама.
export default function LinkSearch({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [focus, setFocus] = useState(false);
  const still = useReducedMotion();
  const hint = useTyping(focus || !!link || !!still);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        haptic("tap");
        const url = link.trim();
        // Из приложений ссылку часто копируют вместе с текстом — берём только её.
        const found = url.match(/https?:\/\/\S+/)?.[0] ?? (/^\S+\.\S+\/\S*$/.test(url) ? `https://${url}` : "");
        router.push(found ? `/order?link=${encodeURIComponent(found)}` : "/order");
      }}
      className={`flex items-center gap-2 rounded-full border border-white/20 bg-ink/60 backdrop-blur-xl p-1.5 pl-5 sm:pl-6 transition-colors focus-within:border-white/60 ${className}`}
    >
      <input
        value={link}
        onChange={(e) => setLink(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        inputMode="url"
        aria-label="Ссылка на вещь"
        placeholder={focus ? "Вставьте ссылку на вещь" : hint}
        className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none placeholder:text-white/50"
      />
      <button type="submit" className="shrink-0 font-display rounded-full btn-fx bg-accent text-ink px-4 sm:px-8 py-3 sm:py-3.5 text-sm sm:text-base font-semibold">
        Рассчитать
      </button>
    </form>
  );
}

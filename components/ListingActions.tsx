"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BagIcon, BookmarkIcon, EyeIcon, HeartIcon } from "./Icons";
import { haptic, tgInitHeaders, useList, useMiniApp } from "@/lib/tg-webapp";

// Мини-фото вещи «летит» из кнопки в иконку корзины внизу (в мини-аппе).
function flyToCart(from: HTMLElement, src: string) {
  const target = document.querySelector("[data-cart-target]");
  if (!target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.className = "fixed z-[95] w-12 h-12 rounded-xl object-cover pointer-events-none ring-1 ring-white/30 shadow-2xl";
  img.style.left = `${a.left + a.width / 2 - 24}px`;
  img.style.top = `${a.top + a.height / 2 - 24}px`;
  document.body.appendChild(img);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  img
    .animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(0.8)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.2 }
      ],
      { duration: 750, easing: "cubic-bezier(0.5, 0, 0.3, 1)" }
    )
    .finished.finally(() => img.remove());
}

// Под ценой вещи: просмотры, лайк, избранное и корзина.
export default function ListingActions({ id, canBuy }: { id: string; canBuy: boolean }) {
  const miniApp = useMiniApp();
  const fav = useList("favorites");
  const cart = useList("cart");
  const [stats, setStats] = useState({ views: 0, likes: 0, liked: false });
  const [hint, setHint] = useState<string | null>(null);
  // Всплеск частиц при лайке: меняем ключ — анимация запускается заново.
  const [burst, setBurst] = useState(0);
  const reduce = useReducedMotion();
  const cartBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Просмотр — один раз за сессию на вещь.
    try {
      const key = `yenway:viewed:${id}`;
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        fetch(`/api/listings/${id}/view`, { method: "POST" }).catch(() => {});
      }
    } catch {
      // без учёта
    }
  }, [id]);

  useEffect(() => {
    fetch(`/api/listings/${id}/stats`, { headers: tgInitHeaders() })
      .then((r) => r.json())
      .then((d) => setStats({ views: d.views ?? 0, likes: d.likes ?? 0, liked: !!d.liked }))
      .catch(() => {});
  }, [id, miniApp]);

  async function like() {
    if (!miniApp) {
      setHint("Лайки — в приложении YenWay в Telegram");
      return;
    }
    haptic(stats.liked ? "tap" : "success");
    if (!stats.liked) setBurst((b) => b + 1);
    setStats((s) => ({ ...s, liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) }));
    const r = await fetch(`/api/listings/${id}/like`, { method: "POST", headers: tgInitHeaders() });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setStats((s) => ({ ...s, liked: d.liked, likes: d.likes }));
  }

  const chip = "flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-colors";
  const off = "border-line text-white/70 hover:text-white hover:border-white/30";
  const on = "border-white/60 text-white bg-white/10";

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-2">
        <motion.button
          type="button"
          onClick={like}
          whileTap={reduce ? undefined : { scale: 0.9 }}
          className={`relative ${chip} ${stats.liked ? on : off}`}
          aria-pressed={stats.liked}
        >
          <motion.span
            key={stats.liked ? "on" : "off"}
            initial={reduce || !stats.liked ? false : { scale: 0.4 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 12 }}
            className="relative flex"
          >
            <HeartIcon className={`w-4 h-4 ${stats.liked ? "text-rose-400" : ""}`} filled={stats.liked} />
            <AnimatePresence>
              {burst > 0 && !reduce && (
                <span key={burst} aria-hidden className="pointer-events-none absolute inset-0">
                  {Array.from({ length: 8 }, (_, i) => {
                    const angle = (i / 8) * Math.PI * 2;
                    return (
                      <motion.span
                        key={i}
                        className="absolute left-1/2 top-1/2 -ml-[3px] -mt-[3px] w-1.5 h-1.5 rounded-full bg-rose-400"
                        initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                        animate={{ x: Math.cos(angle) * 18, y: Math.sin(angle) * 18, opacity: 0, scale: 0.4 }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                      />
                    );
                  })}
                </span>
              )}
            </AnimatePresence>
          </motion.span>
          {stats.likes}
        </motion.button>
        <button
          type="button"
          onClick={() => {
            haptic(fav.has(id) ? "tap" : "success");
            fav.toggle(id);
          }}
          className={`${chip} ${fav.has(id) ? on : off} active:scale-95`}
          aria-pressed={fav.has(id)}
        >
          <BookmarkIcon className="w-4 h-4" filled={fav.has(id)} />
          {fav.has(id) ? "В избранном" : "В избранное"}
        </button>
        {canBuy && (
          <button
            ref={cartBtn}
            type="button"
            onClick={() => {
              if (!cart.has(id) && cartBtn.current) flyToCart(cartBtn.current, `/api/stock-photo/${id}/0`);
              haptic(cart.has(id) ? "tap" : "success");
              cart.toggle(id);
            }}
            className={`${chip} ${cart.has(id) ? on : off} active:scale-95`}
            aria-pressed={cart.has(id)}
          >
            <BagIcon className="w-4 h-4" filled={cart.has(id)} />
            {cart.has(id) ? "В корзине" : "В корзину"}
          </button>
        )}
        <span className="ml-auto flex items-center gap-1.5 text-sm text-white/40">
          <EyeIcon className="w-4 h-4" />
          {stats.views}
        </span>
      </div>
      {hint && <p className="mt-2 text-xs text-white/40">{hint}</p>}
    </div>
  );
}

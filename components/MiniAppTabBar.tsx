"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BagIcon, CalcIcon, GridIcon, ShieldIcon, UserIcon } from "./Icons";
import { haptic, useList, useMiniApp } from "@/lib/tg-webapp";

const TABS = [
  { href: "/preorder", label: "Лента", Icon: GridIcon, match: ["/preorder", "/stock", "/bought"] },
  { href: "/order", label: "Расчёт", Icon: CalcIcon, match: ["/order"] },
  { href: "/legit", label: "Легит", Icon: ShieldIcon, match: ["/legit"] },
  { href: "/cart", label: "Корзина", Icon: BagIcon, match: ["/cart"] },
  { href: "/profile", label: "Профиль", Icon: UserIcon, match: ["/profile", "/favorites"] }
];

// Нижняя панель — только в мини-аппе Telegram; на сайте её нет.
// Активная вкладка подсвечивается «плашкой», которая плавно переезжает между пунктами.
export default function MiniAppTabBar() {
  const miniApp = useMiniApp();
  const pathname = usePathname();
  const cart = useList("cart");
  const reduce = useReducedMotion();
  if (!miniApp) return null;
  const active = (m: string[]) => m.some((p) => pathname === p || pathname.startsWith(p + "/"));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink/80 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-lg grid grid-cols-5 px-1.5 py-1.5">
        {TABS.map(({ href, label, Icon, match }) => {
          const on = active(match);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => !on && haptic("select")}
              className={`relative flex flex-col items-center gap-1 rounded-2xl py-2 transition-colors duration-300 ${on ? "text-white" : "text-white/40"}`}
            >
              {on && (
                <motion.span
                  layoutId="tab-pill"
                  className="absolute inset-0 rounded-2xl bg-white/[0.08] ring-1 ring-white/10"
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <motion.span
                className="relative"
                {...(href === "/cart" ? { "data-cart-target": "" } : {})}
                animate={on && !reduce ? { y: [0, -3, 0] } : { y: 0 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                whileTap={reduce ? undefined : { scale: 0.85 }}
              >
                <Icon className="w-[22px] h-[22px]" />
                <AnimatePresence>
                  {href === "/cart" && cart.ids.length > 0 && (
                    <motion.span
                      key={cart.ids.length}
                      data-cart-badge
                      initial={reduce ? false : { scale: 0.4 }}
                      animate={{ scale: 1 }}
                      exit={{ scale: 0 }}
                      transition={{ type: "spring", stiffness: 600, damping: 18 }}
                      className="absolute -top-1.5 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-accent text-ink text-[10px] font-bold leading-4 text-center"
                    >
                      {cart.ids.length}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.span>
              <span className="relative font-display text-[10px] tracking-wide">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

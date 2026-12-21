"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig, motion } from "framer-motion";

// Порядок разделов — как в меню: переход «вперёд» въезжает справа, «назад» — слева.
const ORDER = ["", "order", "search", "stock", "preorder", "bought", "legit", "reviews", "wardrobe", "cart", "favorites", "profile", "sell"];
let last = -1;

function direction(pathname: string): number {
  // На сервере и при первом открытии — без сдвига.
  if (typeof window === "undefined") return 0;
  const now = ORDER.indexOf(pathname.split("/")[1]);
  const dir = last < 0 || now < 0 ? 0 : Math.sign(now - last);
  last = now;
  return dir;
}

// Переход между страницами. После анимации framer снимает transform (x, y: 0 →
// «none»), так что position: fixed и sticky внутри страниц работают как обычно.
export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [dir] = useState(() => direction(pathname));
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        data-page
        initial={{ opacity: 0, x: dir * 56, y: dir ? 0 : 10 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}

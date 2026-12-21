"use client";

import { MotionConfig, motion } from "framer-motion";

// Плавное появление при переходе между страницами: лёгкий подъём и проявление.
// После анимации framer снимает transform (y: 0 → «none»), так что position: fixed
// внутри страниц работает как обычно.
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div data-page initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
        {children}
      </motion.div>
    </MotionConfig>
  );
}

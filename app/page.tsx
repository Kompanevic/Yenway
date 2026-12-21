"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { REGION_LIST, REGIONS } from "@/lib/regions";
import { MANAGER_TELEGRAM } from "@/lib/pricing";
import Flag from "@/components/Flag";
import BoughtStrip from "@/components/BoughtStrip";
import DeliveryGlobe from "@/components/DeliveryGlobe";
import DotScene from "@/components/DotScene";
import HowItWorks from "@/components/HowItWorks";
import LinkSearch from "@/components/LinkSearch";
import ScrollWords from "@/components/ScrollWords";
import TeamTalk from "@/components/TeamTalk";
import { rememberPhoto } from "@/lib/photo-flight";
import { plural } from "@/lib/plural";
import type { RegionKey } from "@/lib/regions";

interface LatestItem {
  id: string;
  title: string;
  size: string;
  price: number;
  region?: RegionKey;
}

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] as const } }
};

// Заголовок проявляется по словам: из размытия и снизу.
const words = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
const word = {
  hidden: { opacity: 0, y: 30, filter: "blur(12px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease: [0.16, 1, 0.3, 1] as const } }
};
const Words = ({ text }: { text: string }) => (
  <>
    {text.split(" ").map((w, i) => (
      <span key={i}>
        {i > 0 && " "}
        <motion.span variants={word} className="inline-block">
          {w}
        </motion.span>
      </span>
    ))}
  </>
);

// Бегущая строка: бренды, которые чаще всего заказывают.
const BRANDS = [
  "Rick Owens",
  "Yohji Yamamoto",
  "Comme des Garçons",
  "Undercover",
  "Julius",
  "Number (N)ine",
  "Maison Margiela",
  "Raf Simons",
  "Issey Miyake",
  "Kapital",
  "Chrome Hearts",
  "Visvim"
];

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12 } }
};

export default function Home() {
  const reduceMotion = useReducedMotion();
  // Первый экран закреплён: пока на него наезжает следующая панель, он
  // отодвигается вглубь, скругляется и темнеет.
  const video = useRef<HTMLVideoElement>(null);
  const { scrollY } = useScroll();
  const heroScale = useTransform(scrollY, [0, 800], [1, 0.9]);
  const heroRadius = useTransform(scrollY, [0, 300], [0, 40]);
  const heroShade = useTransform(scrollY, [0, 800], [0, 0.75]);
  const textY = useTransform(scrollY, [0, 800], [0, -90]);
  // Видео под панелью не видно — не тратим батарею.
  useMotionValueEvent(scrollY, "change", (y) => {
    const v = video.current;
    if (!v) return;
    if (y > window.innerHeight && !v.paused) v.pause();
    else if (y <= window.innerHeight && v.paused) v.play().catch(() => {});
  });
  const [reviews, setReviews] = useState<{ average: number; count: number }>({ average: 0, count: 0 });

  // Последние 6 вещей «под заказ» — обновляются вместе с лентой.
  const [latest, setLatest] = useState<LatestItem[]>([]);
  useEffect(() => {
    fetch("/api/preorder")
      .then((res) => res.json())
      .then((data) => setLatest(data.items ?? []))
      .catch(() => {});
  }, []);

  // Маршрут на глобусе: сам сменяется раз в 5 секунд, пока страну не выбрали.
  const [route, setRoute] = useState<RegionKey>("japan");
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (picked || reduceMotion) return;
    const t = setInterval(
      () => setRoute((r) => REGION_LIST[(REGION_LIST.findIndex((x) => x.key === r) + 1) % REGION_LIST.length].key),
      5000
    );
    return () => clearInterval(t);
  }, [picked, reduceMotion]);
  const pick = (key: RegionKey) => {
    setPicked(true);
    setRoute(key);
  };

  useEffect(() => {
    fetch("/api/reviews")
      .then((res) => res.json())
      .then((data) => setReviews({ average: data.average ?? 0, count: data.count ?? 0 }))
      .catch(() => {});
  }, []);

  return (
    <main>
      <div className="h-[calc(200svh-8rem)]">
        <section className="sticky top-16 h-[calc(100svh-4rem)]">
          <motion.div
            className="relative isolate h-full overflow-hidden"
            style={reduceMotion ? undefined : { scale: heroScale, borderRadius: heroRadius }}
          >
            <motion.video
              ref={video}
              className="absolute inset-0 -z-10 w-full h-full object-cover opacity-75"
              initial={{ scale: 1.15 }}
              animate={{ scale: 1 }}
              transition={{ duration: 6, ease: "easeOut" }}
              autoPlay
              muted
              loop
              playsInline
              poster="/hero-poster.jpg"
            >
              <source src="/hero-bg-v2.mp4" type="video/mp4" />
            </motion.video>
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/55 to-ink/10" />

            <motion.div className="h-full max-w-7xl mx-auto px-5 sm:px-6 pb-8 sm:pb-14 flex flex-col justify-end" style={reduceMotion ? undefined : { y: textY }}>
              <motion.div initial="hidden" animate="show" variants={stagger}>
                <motion.h1
                  variants={words}
                  className="font-display text-[clamp(2rem,9.2vw,3.2rem)] sm:text-7xl lg:text-[6.6rem] font-bold leading-[0.95] tracking-tight"
                >
                  <Words text="Оригинальные бренды" />{" "}
                  <span className="text-white/50">
                    <Words text="со всего мира" />
                  </span>
                </motion.h1>
                <div className="mt-7 sm:mt-10 grid lg:grid-cols-[1.15fr,1fr] items-end gap-5 lg:gap-12 [&>*]:min-w-0">
                  <motion.div variants={fadeUp}>
                    <LinkSearch />
                    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-white/70 pl-1">
                      <Link href="/bought" className="hover:text-white transition-colors">
                        <span className="text-emerald-300">✓</span> Уже выкупленные вещи
                      </Link>
                      <a href={`https://t.me/${MANAGER_TELEGRAM}`} target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                        Написать менеджеру ↗
                      </a>
                      {reviews.count > 0 && (
                        <Link href="/reviews" className="hover:text-white transition-colors">
                          ★ {reviews.average.toFixed(1)} · {reviews.count} {plural(reviews.count, ["отзыв", "отзыва", "отзывов"])}
                        </Link>
                      )}
                    </div>
                  </motion.div>
                  <motion.p variants={fadeUp} className="hidden sm:block text-lg text-white/60 max-w-md">
                    Вставьте ссылку на вещь из Японии, Европы, США, Китая или Кореи — покажем фото и посчитаем стоимость.
                  </motion.p>
                </div>
              </motion.div>
            </motion.div>
            <motion.div aria-hidden className="pointer-events-none absolute inset-0 bg-ink" style={{ opacity: reduceMotion ? 0 : heroShade }} />
          </motion.div>
        </section>
      </div>

      {/* Панель наезжает на первый экран */}
      <div className="relative z-10 -mt-[calc(100svh-4rem)] rounded-t-[2rem] sm:rounded-t-[3rem] border-t border-white/15 bg-ink shadow-[0_-30px_80px_-20px_rgba(0,0,0,0.45)]">
      <div className="border-b border-line overflow-hidden py-5 rounded-t-[inherit]">
        <div className="flex whitespace-nowrap animate-marquee font-display text-sm tracking-[0.3em] text-white/30 uppercase">
          {Array.from({ length: 2 }).map((_, i) => (
            <span key={i} className="flex items-center gap-8 pr-8">
              {BRANDS.map(
                (w) => (
                  <span key={w} className="flex items-center gap-8">
                    {w}
                    <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
                  </span>
                )
              )}
            </span>
          ))}
        </div>
      </div>

      <BoughtStrip />

      <div className="max-w-7xl mx-auto px-6">
        <section className="pt-28 sm:pt-40">
          <ScrollWords
            text="Вы находите вещь. Мы выкупаем её, страхуем и привозим к вам — из Японии, Кореи, Китая, Европы и США."
            className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold leading-[1.12] tracking-tight max-w-5xl"
          />
        </section>

      </div>

      <HowItWorks />

      <div className="max-w-7xl mx-auto px-6">
        <section className="pt-10 sm:pt-20 pb-24">
          <div className="grid lg:grid-cols-[1fr,1.15fr] items-center gap-8 lg:gap-4 mb-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="font-display text-3xl sm:text-5xl font-bold break-words">Откуда заказываем</h2>
              <div className="mt-8 flex flex-wrap gap-2">
                {REGION_LIST.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    aria-pressed={route === r.key}
                    onClick={() => pick(r.key)}
                    className={`relative rounded-full border px-4 py-2.5 font-display text-sm transition-colors duration-300 ${
                      route === r.key ? "border-transparent text-ink" : "border-line text-white/70 hover:text-white hover:border-white/40"
                    }`}
                  >
                    {route === r.key && (
                      <motion.span layoutId="route-pill" className="absolute -inset-px rounded-full bg-accent" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                    )}
                    <span className="relative flex items-center gap-2">
                      <Flag region={r.key} className="w-[1.35em] h-[0.9em] rounded-[2px] shrink-0" />
                      {r.name}
                    </span>
                  </button>
                ))}
              </div>
              <motion.p
                key={route}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="mt-6 text-white/50 text-lg max-w-md min-h-[3.5em]"
              >
                {REGIONS[route].tagline}
              </motion.p>
            </motion.div>
            <DeliveryGlobe region={route} className="w-full max-w-[620px] mx-auto" />
          </div>
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-80px" }}
            variants={stagger}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {REGION_LIST.map((r) => (
              <motion.div
                key={r.key}
                variants={fadeUp}
                whileHover={{ y: -6 }}
                onPointerEnter={(e) => e.pointerType === "mouse" && pick(r.key)}
                className="group relative isolate overflow-hidden h-full rounded-3xl bg-panel border border-line p-7 transition-colors hover:border-accent/50"
              >
                {/* При наведении фон карточки — сильно размытый флаг страны */}
                <Flag
                  region={r.key}
                  cover
                  className="pointer-events-none absolute inset-0 -z-10 w-full h-full scale-150 blur-3xl opacity-0 group-hover:opacity-30 transition-opacity duration-700"
                />
                <Link href={`/order?region=${r.key}`} className="block">
                  <Flag region={r.key} className="w-[1.35em] h-[0.9em] rounded-[2px] shrink-0 text-4xl grayscale group-hover:grayscale-0 transition-[filter] duration-500" />
                  <div className="font-display mt-4 text-2xl font-semibold group-hover:text-accent transition-colors">
                    {r.name}
                  </div>
                  <p className="mt-2 text-sm text-white/50">{r.tagline}</p>
                </Link>
                <div className="mt-5 flex flex-wrap gap-2">
                  {r.platforms.map((p) => (
                    <a
                      key={p.name}
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs rounded-full bg-white/5 px-3 py-1.5 text-white/60 hover:bg-accent hover:text-ink transition-colors"
                    >
                      {p.name}
                    </a>
                  ))}
                </div>
              </motion.div>
            ))}
          </motion.div>
        </section>

        {latest.length > 0 && (
          <section className="py-24">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.6 }}
              className="flex items-end justify-between gap-6 flex-wrap"
            >
              <div>
                <div className="font-display text-xs uppercase tracking-[0.3em] text-accent">Под заказ</div>
                <h2 className="font-display text-2xl sm:text-4xl font-bold break-words mt-3 max-w-xl">
                  Свежие поступления
                </h2>
                <p className="mt-3 text-white/50 max-w-xl">
                  Последние вещи, которые можно заказать. Цена указана под ключ — с доставкой и страховкой.
                </p>
              </div>
              <Link href="/preorder" className="font-display text-sm font-semibold text-white/70 hover:text-white transition-colors">
                Смотреть все →
              </Link>
            </motion.div>

            <motion.div
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-80px" }}
              variants={stagger}
              className="mt-10 grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5"
            >
              {latest.map((item) => (
                <motion.div key={item.id} variants={fadeUp}>
                  <Link href={`/preorder/${item.id}`} onClick={(e) => rememberPhoto(e, item.id)} className="group block">
                    <div className="relative aspect-square rounded-2xl sm:rounded-3xl overflow-hidden border border-line bg-panel transition-[border-color,box-shadow] duration-300 group-hover:border-white/30 group-hover:shadow-[0_12px_40px_-12px_rgb(var(--fg)/0.18)]">
                      {item.region && (
                        <Flag region={item.region} className="absolute top-2.5 left-2.5 z-10 w-7 h-[18.67px] rounded-[3px] shadow-md ring-1 ring-black/20" />
                      )}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/stock-photo/${item.id}/0`}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                      />
                    </div>
                    <div className="mt-2.5 font-display text-sm leading-snug line-clamp-2 break-words">
                      {item.title}
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-white mx-2 align-middle" />
                      <span className="text-white/70 whitespace-nowrap">{item.size}</span>
                    </div>
                    <div className="mt-1 font-display text-sm font-semibold">{item.price.toLocaleString("ru-RU")} ₽</div>
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          </section>
        )}

        <section className="pt-12 pb-10 sm:py-24">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <h2 className="font-display text-3xl sm:text-6xl font-bold tracking-tight">Это мы</h2>
            <p className="mt-4 text-lg text-white/50 max-w-md mx-auto">Не бот и не колл-центр: ищем, выкупаем и отвечаем вам сами.</p>
          </motion.div>
          <TeamTalk className="mt-8 h-[255px] sm:h-[min(620px,48vw)]" />
        </section>

        {/* Последняя панель — в противоположной теме */}
        <section className="flip relative overflow-hidden rounded-[2rem] sm:rounded-[3rem] bg-ink text-white mt-10 px-6 py-12 sm:p-14 lg:p-20 grid lg:grid-cols-[1.2fr,1fr] items-center gap-6 [&>*]:min-w-0">
          <div>
            <h2 className="font-display text-4xl sm:text-6xl font-bold leading-[1.02] tracking-tight">Нашли вещь?</h2>
            <p className="mt-4 text-lg text-white/60 max-w-md">Пришлите ссылку — посчитаем цену и привезём. Не нашли — поищем по фото.</p>
            <LinkSearch className="mt-8" />
            <Link href="/search" className="mt-5 inline-block pl-1 text-sm text-white/70 hover:text-white transition-colors">
              Найти вещь по фото →
            </Link>
          </div>
          <DotScene shape="parcel" yaw={0.6} spin={0.4} tilt={0.32} fit={0.38} className="w-full max-w-[300px] lg:max-w-[440px] mx-auto" />
        </section>

        <footer className="py-10 text-center text-white/30 text-sm font-display space-y-2">
          <div>
            Связь:{" "}
            <a
              href={`https://t.me/${MANAGER_TELEGRAM}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/50 hover:text-accent transition-colors"
            >
              @{MANAGER_TELEGRAM}
            </a>
          </div>
          <div className="text-xs text-white/20">
            CEO — David K. · Deputy CEO — Kirill K. · Head of Procurement — MK
          </div>
          <div>© {new Date().getFullYear()} YenWay</div>
        </footer>
      </div>
      </div>
    </main>
  );
}

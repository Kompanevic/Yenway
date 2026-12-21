import LegitForm from "@/components/LegitForm";
import LegitScanner from "@/components/LegitScanner";
import VerdictGrid from "@/components/VerdictGrid";
import { getVerdicts } from "@/lib/legit-store";
import { LEGIT_ANGLES, LEGIT_FEE_RUB, LEGIT_MIN_PHOTOS, VERDICT_LABEL } from "@/lib/legit";
import Reveal from "@/components/Reveal";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Легит-чек Rick Owens — YenWay",
  description: `Проверим подлинность обуви Rick Owens по фото за ${LEGIT_FEE_RUB} ₽.`
};

export default async function LegitPage() {
  const verdicts = (await getVerdicts().catch(() => [])).map((v) => ({
    id: v.id,
    title: v.title,
    verdict: v.verdict,
    note: v.note,
    photoCount: v.photoCount,
    date: new Date(v.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
  }));

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-20">
      <div className="grid lg:grid-cols-[1fr,1.05fr] items-center gap-4 lg:gap-10">
        <div>
          <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight leading-[1.02]">
            Легит-чек
            <br />
            <span className="text-white/50">Rick Owens</span>
          </h1>
          <p className="text-white/50 mt-5 text-lg max-w-xl">
            Сомневаетесь в оригинальности обуви? Пришлите фото со всех сторон — проверим и дадим вердикт в Telegram.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
            <a href="#check" className="font-display rounded-full btn-fx bg-accent text-ink px-8 py-4 font-semibold">
              Проверить пару
            </a>
            <span className="text-white/60">
              <b className="font-display text-xl text-white">{LEGIT_FEE_RUB} ₽</b> за проверку
            </span>
          </div>
        </div>
        <LegitScanner className="w-full max-w-[560px] mx-auto" />
      </div>

      <section id="check" className="mt-16 sm:mt-24 scroll-mt-24 grid lg:grid-cols-[1fr,1.05fr] items-start gap-10">
        <div className="lg:sticky lg:top-28">
          <h2 className="font-display text-2xl sm:text-4xl font-bold">Что сфотографировать</h2>
          <p className="mt-2 text-white/50">Минимум {LEGIT_MIN_PHOTOS} чётких фото при хорошем свете.</p>
          <ol className="mt-6 grid grid-cols-2 gap-2 sm:gap-3">
            {LEGIT_ANGLES.map((a, i) => (
              <Reveal key={a} index={i}>
                <li className="h-full rounded-2xl border border-line bg-panel/70 p-4 list-none">
                  <span className="font-display text-xs text-white/40 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <div className="mt-1.5 text-sm sm:text-base leading-snug">{a}</div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
        <LegitForm />
      </section>

      <section className="mt-20 sm:mt-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-4xl font-bold">Вердикты</h2>
            <p className="mt-2 text-white/50">Последние проверки: нажмите на фото, чтобы посмотреть подробнее.</p>
          </div>
          {verdicts.length > 0 && (
            <div className="flex gap-2 font-display text-sm font-semibold">
              {(["legit", "fake"] as const).map((k) => (
                <span key={k} className={`rounded-full border px-4 py-2 ${k === "legit" ? "border-emerald-300/40 text-emerald-300" : "border-red-400/40 text-red-400"}`}>
                  {VERDICT_LABEL[k]} · {verdicts.filter((v) => v.verdict === k).length}
                </span>
              ))}
            </div>
          )}
        </div>
        <VerdictGrid items={verdicts} />
      </section>
    </main>
  );
}

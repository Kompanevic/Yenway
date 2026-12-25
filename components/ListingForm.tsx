"use client";

import { useEffect, useMemo, useState } from "react";
import { downscaleImage } from "@/lib/image";
import type { ItemInfo } from "@/lib/item-info";
import { guessCategory, LISTING_CATEGORIES, LISTING_CONDITIONS, MAX_LISTING_PHOTOS, type ListingKind } from "@/lib/listing-constants";
import {
  CHINA_DELIVERY_TIERS,
  CURRENCIES,
  CURRENCY_REGION,
  EXCHANGE_RATES,
  exchangeRate,
  MANAGER_TELEGRAM,
  calculatePrice,
  hasDeliveryTariff,
  isManualRegion,
  type Currency
} from "@/lib/pricing";
import { useTgUsername } from "@/lib/tg-webapp";
import { REGIONS, REGION_LIST, type RegionKey } from "@/lib/regions";

const PREORDER_DESCRIPTION = `Подробнее в личные сообщения к менеджеру @${MANAGER_TELEGRAM}`;
// Своя вещь «Сток» — по умолчанию просто ник менеджера.
const STOCK_DESCRIPTION = `@${MANAGER_TELEGRAM}`;
// Курс по умолчанию: заданный в pricing.ts, иначе последний введённый вручную.
const RATE_KEY = (c: Currency) => `yenway:rate:${c}`;
function defaultRate(c: Currency): string {
  const fixed = EXCHANGE_RATES[CURRENCY_REGION[c]];
  if (fixed != null) return String(fixed);
  try {
    return localStorage.getItem(RATE_KEY(c)) ?? "";
  } catch {
    return "";
  }
}

const field = "w-full rounded-2xl bg-ink border border-line px-4 py-3 outline-none focus:border-accent transition-colors";
const label = "block font-display text-xs uppercase tracking-wide text-white/50 mb-2";

// Состояние со страницы площадки → ближайший вариант из списка формы.
export function mapCondition(c: string | null): string | null {
  if (!c) return null;
  const s = c.toLowerCase();
  if (/новое|new/.test(s) && !/почти/.test(s)) return /бирк|tag/.test(s) ? "Новое с биркой" : "Новое без бирки";
  if (/почти новое|без заметных|отличн/.test(s)) return "Отличное";
  if (/бережно|gently|небольшие|хорош/.test(s)) return "Хорошее";
  if (/след|б\/у|ношен|плох|used|worn/.test(s)) return "Есть следы носки";
  return null;
}

export default function ListingForm({
  own = false,
  kind = "stock",
  onDone
}: {
  own?: boolean;
  kind?: ListingKind;
  onDone?: () => void;
}) {
  const [sourceUrl, setSourceUrl] = useState("");
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  // Фото, которое сейчас тащат мышкой.
  const [dragged, setDragged] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [size, setSize] = useState("");
  const [price, setPrice] = useState("");
  const [condition, setCondition] = useState(LISTING_CONDITIONS[2]);
  const [category, setCategory] = useState("");
  // Тип подставляется сам по названию, пока его не выбрали вручную.
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [description, setDescription] = useState(kind === "preorder" ? PREORDER_DESCRIPTION : kind === "stock" && own ? STOCK_DESCRIPTION : "");
  const [seller, setSeller] = useState("");
  useTgUsername(setSeller);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [autoStatus, setAutoStatus] = useState<string | null>(null);
  const [autoNote, setAutoNote] = useState<string | null>(null);
  // Расчёт «под ключ» для «под заказ»: цена товара в валюте площадки + вес/страна.
  const [region, setRegion] = useState<RegionKey>("japan");
  const [weight, setWeight] = useState("");
  const [localPrice, setLocalPrice] = useState("");
  const [chinaTier, setChinaTier] = useState(CHINA_DELIVERY_TIERS[0].id);
  // Валюта цены товара и курс (₽ за 1 единицу) — можно поменять вручную.
  const [currency, setCurrency] = useState<Currency>("JPY");
  const [rate, setRate] = useState("");
  // США и Европа: тарифов нет — доставку и комиссию вписываем сами.
  const [extra, setExtra] = useState("");
  // Нет тарифа доставки (США, Европа) — доставку вписываем вручную.
  const manual = isManualRegion(region) || !hasDeliveryTariff(region);
  const num = (v: string) => {
    const n = parseFloat(v.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  useEffect(() => setRate(defaultRate(currency)), [currency]);
  useEffect(() => {
    if (!categoryTouched) setCategory(guessCategory(title) ?? "");
  }, [title, categoryTouched]);
  // Иена: курс по ступеням от цены вещи (lib/pricing.ts → JPY_RATE_TIERS).
  useEffect(() => {
    const lp = num(localPrice);
    if (currency === "JPY" && lp) setRate(String(exchangeRate("japan", lp)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency, localPrice]);

  function pickRegion(r: RegionKey) {
    setRegion(r);
    setCurrency(REGIONS[r].currency as Currency);
  }

  function changeRate(v: string) {
    setRate(v);
    if (EXCHANGE_RATES[CURRENCY_REGION[currency]] == null) {
      try {
        localStorage.setItem(RATE_KEY(currency), v);
      } catch {
        // без запоминания
      }
    }
  }

  const extraRUB = manual ? Math.round(num(extra) ?? 0) : 0;
  const breakdown = useMemo(() => {
    if (kind === "stock") return null;
    const lp = num(localPrice);
    if (lp == null) return null;
    return calculatePrice(lp, region, sourceUrl, num(weight), chinaTier, num(rate), extraRUB);
  }, [kind, localPrice, weight, region, sourceUrl, chinaTier, rate, extraRUB]);
  const totalRUB = breakdown?.totalRUB ?? null;

  useEffect(() => {
    if (totalRUB) setPrice(String(totalRUB));
  }, [totalRUB]);

  // «Под заказ»: по ссылке заполняем поля, цену по курсу и превью с вырезанным фоном.
  async function fillFromLink(url: string) {
    if (!/^https?:\/\/\S+$/.test(url)) return;
    setAutoNote(null);
    setAutoStatus("Смотрим страницу вещи…");
    const notes: string[] = [];
    try {
      const res = await fetch("/api/admin/item-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
      });
      const info = (await res.json()) as ItemInfo & { error?: string };
      if (!res.ok) throw new Error(info.error ?? "Не удалось получить данные");
      if (info.title) setTitle(info.title.slice(0, 120));
      if (info.size) setSize(info.size.slice(0, 20));
      const cond = mapCondition(info.condition);
      if (cond) setCondition(cond);
      if (info.currency) {
        setRegion(CURRENCY_REGION[info.currency]);
        setCurrency(info.currency);
      }
      if (info.price) setLocalPrice(String(info.price));
      if (!info.title && !info.image) {
        notes.push(`Площадка не отдала данные${info.fetchError ? ` (${info.fetchError})` : ""} — заполните поля вручную.`);
      }
    } catch (e) {
      notes.push(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setAutoStatus(null);
      setAutoNote(notes.length ? notes.join(" ") : null);
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const picked = await Promise.all(
      Array.from(files)
        .slice(0, MAX_LISTING_PHOTOS)
        .map(async (f) => {
          const file = await downscaleImage(f, 1200, 0.8);
          return { file, url: URL.createObjectURL(file) };
        })
    );
    setPhotos((prev) => [...prev, ...picked].slice(0, MAX_LISTING_PHOTOS));
  }

  function removePhoto(i: number) {
    setPhotos((prev) => prev.filter((_, j) => j !== i));
  }

  // Порядок фото = порядок в карусели и на странице вещи; первое — главное.
  function movePhoto(from: number, to: number) {
    setPhotos((prev) => {
      if (from === to || !prev[from] || to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (photos.length === 0) {
      setError("Добавьте фото для превью");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const body = new FormData();
      photos.forEach((p) => body.append("photos", p.file));
      body.append("title", title);
      body.append("size", size);
      body.append("price", price);
      if (!(own && kind === "stock")) body.append("condition", condition);
      if (category) body.append("category", category);
      body.append("description", description);
      if (!own) body.append("seller", seller);
      body.append("kind", kind);
      if (own) body.append("sourceUrl", sourceUrl);
      if (kind !== "stock") {
        body.append("weightKg", weight);
        body.append("calcRegion", region);
        body.append("calcLocalPrice", localPrice);
        body.append("calcCurrency", currency);
        body.append("calcRate", rate);
        if (manual) body.append("calcExtra", extra);
        if (region === "china") body.append("calcChinaTier", chinaTier);
      }
      const res = await fetch(own ? "/api/admin/stock" : "/api/stock", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Не удалось отправить");
      setDone(true);
      setPhotos([]);
      setTitle("");
      setSize("");
      setPrice("");
      setDescription(kind === "preorder" ? PREORDER_DESCRIPTION : kind === "stock" && own ? STOCK_DESCRIPTION : "");
      setCategory("");
      setCategoryTouched(false);
      setSourceUrl("");
      setLocalPrice("");
      setWeight("");
      setAutoNote(null);
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {(kind !== "stock" || own) && (
        <div>
          <label className={label}>
            {kind === "stock" ? "Ссылка или заметка" : "Ссылка на товар"} <span className="normal-case tracking-normal text-white/30">(видите только вы)</span>
          </label>
          <div className="flex gap-2">
            <input
              required={kind === "preorder"}
              // В «Сток» можно вписать что угодно — не только ссылку.
              type={kind === "stock" ? "text" : "url"}
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text").trim();
                if (pasted) setTimeout(() => fillFromLink(pasted), 0);
              }}
              placeholder="https://jp.mercari.com/item/..."
              className={field}
            />
            <button
              type="button"
              onClick={() => fillFromLink(sourceUrl.trim())}
              disabled={!!autoStatus}
              className="font-display shrink-0 rounded-2xl border border-line px-4 text-sm hover:border-accent disabled:opacity-50"
            >
              Заполнить
            </button>
          </div>
          {autoStatus && <p className="mt-2 text-sm text-white/50">{autoStatus}</p>}
          {autoNote && <p className="mt-2 text-sm text-amber-300/80">{autoNote}</p>}
          {!autoStatus && !autoNote && (
            <p className="mt-2 text-xs text-white/30">
              {kind === "stock"
                ? "Необязательно: ссылка, где брали вещь, — чтобы потом быстро найти. Заполним название, размер и состояние."
                : "Вставьте ссылку — заполним название, размер, состояние и цену. Фото добавьте сами. Всё можно поправить."}
            </p>
          )}
        </div>
      )}

      <div>
        <span className={label}>Фото</span>
        <div className="flex flex-wrap gap-3">
          {photos.map((p, i) => (
            <div
              key={p.url}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                setDragged(i);
              }}
              onDragOver={(e) => {
                if (dragged !== null) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged !== null) movePhoto(dragged, i);
                setDragged(null);
              }}
              onDragEnd={() => setDragged(null)}
              className={`w-24 ${dragged === i ? "opacity-40" : ""}`}
            >
              <div className="relative w-24 h-24">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={`Фото ${i + 1}`}
                  draggable={false}
                  className={`w-full h-full rounded-xl object-cover border ${i === 0 ? "border-accent ring-1 ring-accent" : "border-line"}`}
                />
                <span
                  className={`absolute bottom-1.5 left-1.5 rounded-lg px-1.5 py-0.5 font-display text-[11px] font-semibold leading-tight ${
                    i === 0 ? "bg-accent text-ink" : "bg-ink/80 text-white"
                  }`}
                >
                  {i === 0 ? "1 · главное" : i + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  aria-label={`Убрать фото ${i + 1}`}
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-ink border border-line text-white/70 text-sm hover:text-red-400"
                >
                  ×
                </button>
              </div>
              {photos.length > 1 && (
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => movePhoto(i, i - 1)}
                    disabled={i === 0}
                    aria-label={`Фото ${i + 1} — раньше`}
                    className="h-8 rounded-lg border border-line text-sm hover:border-accent disabled:opacity-20"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    onClick={() => movePhoto(i, i + 1)}
                    disabled={i === photos.length - 1}
                    aria-label={`Фото ${i + 1} — позже`}
                    className="h-8 rounded-lg border border-line text-sm hover:border-accent disabled:opacity-20"
                  >
                    →
                  </button>
                </div>
              )}
            </div>
          ))}
          {photos.length < MAX_LISTING_PHOTOS && (
            <label className="w-24 h-24 rounded-xl border border-dashed border-line flex items-center justify-center text-center text-[11px] leading-tight text-white/40 cursor-pointer hover:border-accent px-1">
              {photos.length === 0 ? "Выбрать фото" : "+ ещё фото"}
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  addPhotos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
        <p className="mt-2 text-xs text-white/30">
          Первое фото — главное: с него начинается пост и оно видно в ленте. Остальные листаются по номерам. Порядок меняется
          стрелками или перетаскиванием. До {MAX_LISTING_PHOTOS} фото.
        </p>
      </div>

      <div>
        <label className={label}>Название модели</label>
        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Rick Owens Geobasket" className={field} />
      </div>

      {kind !== "stock" && (
        <div className="rounded-2xl border border-line p-4 space-y-3">
          <span className={label}>Расчёт под ключ</span>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="block text-[11px] text-white/40 mb-1">Страна</span>
              <select value={region} onChange={(e) => pickRegion(e.target.value as RegionKey)} className={field}>
                {REGION_LIST.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="block text-[11px] text-white/40 mb-1">Вес, кг</span>
              <input
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                inputMode="decimal"
                placeholder="1.2"
                className={field}
              />
            </label>
          </div>
          {region === "china" && (
            <select value={chinaTier} onChange={(e) => setChinaTier(e.target.value)} className={field}>
              {CHINA_DELIVERY_TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} — {t.ratePerKg} ₽/кг, {t.days}
                </option>
              ))}
            </select>
          )}
          <div className="grid grid-cols-[1fr_auto_1fr] gap-3">
            <label>
              <span className="block text-[11px] text-white/40 mb-1">Цена товара</span>
              <input
                value={localPrice}
                onChange={(e) => setLocalPrice(e.target.value)}
                inputMode="decimal"
                placeholder="45000"
                className={field}
              />
            </label>
            <label>
              <span className="block text-[11px] text-white/40 mb-1">Валюта</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className={field}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="block text-[11px] text-white/40 mb-1">Курс, ₽ за 1 {currency}</span>
              <input
                value={rate}
                onChange={(e) => changeRate(e.target.value)}
                inputMode="decimal"
                placeholder={currency === "USD" ? "95" : currency === "EUR" ? "105" : "0.6"}
                className={field}
              />
            </label>
          </div>
          {manual && (
            <label className="block">
              <span className="block text-[11px] text-white/40 mb-1">{isManualRegion(region) ? "Доставка и комиссия" : "Доставка"}, ₽ (для {REGIONS[region].name} считаем вручную)</span>
              <input
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                inputMode="numeric"
                placeholder="6000"
                className={field}
              />
            </label>
          )}
          <p className="text-xs text-white/50 leading-relaxed">
            {!breakdown
              ? "Укажите цену товара — посчитаем итог с комиссией, страховкой и доставкой."
              : breakdown.itemPriceRUB == null
                ? `Укажите курс ${currency} — пересчитаем в рубли.`
                : [
                    `Товар ${breakdown.itemPriceRUB.toLocaleString("ru-RU")} ₽`,
                    breakdown.commissionRUB != null ? `комиссия ${breakdown.commissionRUB} ₽` : null,
                    breakdown.insuranceRUB != null ? `страховка ${breakdown.insuranceRUB} ₽` : null,
                    breakdown.serviceFeeRUB != null ? `сервис ${breakdown.serviceFeeRUB} ₽` : null,
                    manual
                      ? extraRUB
                        ? `вручную ${extraRUB.toLocaleString("ru-RU")} ₽`
                        : "доставка — впишите выше"
                      : breakdown.deliveryRUB != null
                        ? `доставка ${breakdown.deliveryRUB.toLocaleString("ru-RU")} ₽`
                        : "доставка — укажите вес",
                    breakdown.markupRUB != null ? `сбор 8% ${breakdown.markupRUB.toLocaleString("ru-RU")} ₽` : null
                  ]
                    .filter(Boolean)
                    .join(" + ") + ` = ${totalRUB?.toLocaleString("ru-RU")} ₽ → подставлено в «Цена, ₽»`}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label}>Размер</label>
          <input required value={size} onChange={(e) => setSize(e.target.value)} placeholder="42" className={field} />
        </div>
        <div>
          <label className={label}>Цена, ₽</label>
          <input required inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="35000" className={field} />
        </div>
      </div>

      {own && (
        <div>
          <label className={label}>
            Тип вещи{" "}
            <span className="normal-case tracking-normal text-white/30">
              {!categoryTouched && category ? "(определён по названию — можно поменять)" : "(для фильтров)"}
            </span>
          </label>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setCategoryTouched(true);
            }}
            className={field}
          >
            <option value="">— не выбран —</option>
            {LISTING_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      )}

      {!(own && kind === "stock") && <div>
        <label className={label}>Состояние</label>
        <select value={condition} onChange={(e) => setCondition(e.target.value)} className={field}>
          {LISTING_CONDITIONS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>}

      <div>
        <label className={label}>Описание <span className="normal-case tracking-normal text-white/30">(по желанию)</span></label>
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Сезон, замеры, комплект..." className={`${field} resize-none`} />
      </div>

      {!own && (
        <div>
          <label className={label}>Ваш ник в Telegram</label>
          <input required value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="ivan_petrov" className={field} />
        </div>
      )}

      {!own && (
        <div className="rounded-2xl border border-amber-300/40 bg-amber-300/10 p-4 text-sm text-amber-100/90 leading-relaxed">
          <span className="font-display font-semibold text-amber-200">Внимание!</span> Фото вещи обязательно
          должны быть на вырезанном чёрном фоне. Если такой возможности нет — напишите{" "}
          <a
            href={`https://t.me/${MANAGER_TELEGRAM}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 text-amber-200"
          >
            @{MANAGER_TELEGRAM}
          </a>
          : мы вырежем фон за вас, после чего выложите объявление заново.
        </div>
      )}

      {error && <p className="text-red-400 text-sm">{error}</p>}
      {done && (
        <p className="text-accent text-sm">
          {own ? "Опубликовано ✓ Пост отправлен в бота объявлений." : "Объявление отправлено на модерацию — после проверки оно появится в ленте."}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || !!autoStatus}
        className="font-display w-full rounded-2xl btn-fx bg-accent text-ink py-3.5 px-4 font-semibold hover:bg-accent2 transition-colors disabled:opacity-50"
      >
        {loading ? "Отправляем..." : own ? "Опубликовать" : "Отправить на модерацию"}
      </button>
    </form>
  );
}

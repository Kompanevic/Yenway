import { getListingPhoto, kindOf, type Listing, type ListingInput, type ListingKind } from "./listings-store";
import type { ReviewPhoto } from "./reviews-store";
import { CHANNEL_ID, CHANNEL_TOKENS, STOCK_CHANNEL_ID, ITEM_BOT, LISTING_BOT, sendPhotoResult, escapeHtml, sendTelegramMessage, sendTelegramPhoto } from "./telegram";
import { CURRENCIES, calculatePrice, type Currency } from "./pricing";
import type { TgUser } from "./tg-auth";
import { REGIONS, type RegionKey } from "./regions";
import { LISTING_CATEGORIES, LISTING_CONDITIONS, MAX_LISTING_PHOTOS } from "./listing-constants";
import type { ListingEdit } from "./listings-store";
// Фото ужимаются в браузере до ~100–300 КБ; лимит с запасом под Upstash.
const MAX_PHOTO_BYTES = 600 * 1024;

export type ParsedListing =
  | { ok: true; value: ListingInput; photos: ReviewPhoto[]; blobs: Blob[]; calc?: PreorderCalc }
  | { ok: false; error: string };

// Пользователи выкладывают только «Сток»; «под заказ» — только админ.
export async function parseListingForm(form: FormData, own: boolean): Promise<ParsedListing> {
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const title = text("title", 120);
  const size = text("size", 20);
  const price = Number(text("price", 12).replace(/\D/g, ""));
  const condition = text("condition", 40);
  const description = text("description", 800);
  const seller = own ? "" : text("seller", 40).replace(/^@/, "");
  // «Под заказ» и «Выкупленные» выкладывает только админ.
  const rawKind = text("kind", 10);
  const kind: ListingKind = own && (rawKind === "preorder" || rawKind === "bought") ? rawKind : "stock";
  // Ссылку на товар хранит только админ (у «Сток» — по желанию).
  const sourceUrl = own ? text("sourceUrl", 1000) : "";
  const weight = kind !== "stock" ? parseFloat(text("weightKg", 10).replace(",", ".")) : NaN;
  const weightKg = weight > 0 && weight <= 100 ? Math.round(weight * 100) / 100 : undefined;
  const calcRegion = text("calcRegion", 10);
  const num = (k: string) => {
    const n = parseFloat(text(k, 20).replace(",", "."));
    return Number.isFinite(n) && n > 0 && n < 1e8 ? n : undefined;
  };
  const calcLocalPrice = num("calcLocalPrice");
  const calcCurrency = text("calcCurrency", 5) as Currency;
  const calc: PreorderCalc | undefined =
    kind !== "stock" && Object.prototype.hasOwnProperty.call(REGIONS, calcRegion) && calcLocalPrice
      ? {
          region: calcRegion as RegionKey,
          localPrice: calcLocalPrice,
          chinaTier: text("calcChinaTier", 20) || undefined,
          ...(CURRENCIES.includes(calcCurrency) ? { currency: calcCurrency } : {}),
          rate: num("calcRate"),
          extraRUB: num("calcExtra")
        }
      : undefined;

  if (title.length < 2) return { ok: false, error: "Укажите название модели" };
  if (!size) return { ok: false, error: "Укажите размер" };
  if (!Number.isFinite(price) || price < 1) return { ok: false, error: "Укажите цену в рублях" };
  // Свои вещи «Сток» — без состояния.
  const noCondition = own && kind === "stock";
  if (!noCondition && !LISTING_CONDITIONS.includes(condition)) return { ok: false, error: "Выберите состояние" };
  // У «Стока» это свободная заметка (ссылка, ник продавца — что угодно); у остальных — ссылка.
  if (kind !== "stock" && (kind === "preorder" || sourceUrl) && !/^https?:\/\/\S+$/.test(sourceUrl)) {
    return { ok: false, error: "Укажите ссылку на товар (https://...)" };
  }
  if (!own && !/^[a-zA-Z0-9_]{4,32}$/.test(seller)) {
    return { ok: false, error: "Некорректный ник в Telegram (например: ivan_petrov)" };
  }

  const blobs = form.getAll("photos").filter((p): p is File => p instanceof Blob && p.size > 0);
  if (blobs.length === 0) return { ok: false, error: "Добавьте хотя бы одно фото" };
  if (blobs.length > MAX_LISTING_PHOTOS) return { ok: false, error: `Не больше ${MAX_LISTING_PHOTOS} фото` };
  for (const b of blobs) {
    if (!b.type.startsWith("image/")) return { ok: false, error: "Все файлы должны быть изображениями" };
    if (b.size > MAX_PHOTO_BYTES) return { ok: false, error: "Одно из фото слишком большое — попробуйте другое" };
  }
  const photos = await Promise.all(
    blobs.map(async (b) => ({ type: b.type, data: Buffer.from(await b.arrayBuffer()).toString("base64") }))
  );

  return {
    ok: true,
    value: {
      title,
      size,
      price,
      condition: noCondition ? "" : condition,
      description,
      seller,
      own,
      kind,
      ...(sourceUrl ? { sourceUrl } : {}),
      ...(weightKg ? { weightKg } : {}),
      ...(LISTING_CATEGORIES.includes(text("category", 30)) ? { category: text("category", 30) } : {}),
      ...(calc ? { region: calc.region } : {})
    },
    photos,
    blobs,
    calc
  };
}

// Правка объявления из админки: только разрешённые поля, с проверкой.
export function parseListingEdit(body: unknown): { ok: true; value: ListingEdit } | { ok: false; error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (k: string, max: number) => (typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : undefined);
  const out: ListingEdit = {};
  const title = str("title", 120);
  if (title !== undefined) {
    if (title.length < 2) return { ok: false, error: "Укажите название" };
    out.title = title;
  }
  const size = str("size", 20);
  if (size !== undefined) {
    if (!size) return { ok: false, error: "Укажите размер" };
    out.size = size;
  }
  if (b.price !== undefined) {
    const price = Number(String(b.price).replace(/\D/g, ""));
    if (!Number.isFinite(price) || price < 1) return { ok: false, error: "Укажите цену в рублях" };
    out.price = price;
  }
  const condition = str("condition", 40);
  if (condition !== undefined) {
    // Пусто — без состояния (свои вещи «Сток»).
    if (condition && !LISTING_CONDITIONS.includes(condition)) return { ok: false, error: "Выберите состояние" };
    out.condition = condition;
  }
  const description = str("description", 800);
  if (description !== undefined) out.description = description;
  const category = str("category", 30);
  if (category !== undefined) {
    if (category && !LISTING_CATEGORIES.includes(category)) return { ok: false, error: "Неизвестный тип вещи" };
    out.category = category || undefined;
  }
  return { ok: true, value: out };
}

// Готовый пост для канала: каждая строка жирная со значком, без ника продавца.
// Ссылка на страницу — кнопкой под фото, см. notifyListing.
export function listingPost(l: ListingInput): string {
  const desc = l.description.length > 500 ? l.description.slice(0, 500) + "…" : l.description;
  const line = (text: string) => `<b>✦ ${text}</b>`;
  // Цена — цитатой (в Telegram — блок с полоской слева), жирным.
  const price = `<blockquote><b>Цена: ${l.price.toLocaleString("ru-RU")} ₽</b></blockquote>`;
  // «Сток»: название, размеры, цена и в конце описание (ник менеджера) — всё жирным.
  if (kindOf(l) === "stock") {
    return [
      line(escapeHtml(l.title)),
      ``,
      line(`Размеры: ${escapeHtml(l.size)}`),
      ``,
      ``,
      price,
      ...(desc ? [``, `<b>${escapeHtml(desc)}</b>`] : [])
    ]
      .filter((x) => x !== null)
      .join("\n");
  }
  return [
    line(escapeHtml(l.title)),
    line(`Размер: ${escapeHtml(l.size)}`),
    l.weightKg ? line(`Вес: ≈ ${l.weightKg} кг`) : null,
    line(`Состояние: ${escapeHtml(l.condition)}`),
    desc ? line(escapeHtml(desc)) : null,
    ``,
    ``,
    price
  ]
    .filter((x) => x !== null)
    .join("\n");
}

// Данные «расчёта под ключ» из формы — только для сообщения админу, не хранятся.
export interface PreorderCalc {
  region: RegionKey;
  localPrice: number;
  chinaTier?: string;
  currency?: Currency;
  // Курс, введённый в админке (₽ за 1 единицу валюты).
  rate?: number;
  // Доставка и комиссия вручную (США, Европа).
  extraRUB?: number;
}

function calcMessage(listing: Listing, calc: PreorderCalc | undefined): string {
  const lines = [`🧾 <b>Расчёт под ключ</b>`, ``];
  if (calc) {
    const r = REGIONS[calc.region];
    const extra = Math.round(calc.extraRUB ?? 0);
    const b = calculatePrice(calc.localPrice, calc.region, listing.sourceUrl ?? "", listing.weightKg ?? null, calc.chinaTier, calc.rate, extra);
    const rub = (n: number | null) => (n == null ? "уточняется" : `${n.toLocaleString("ru-RU")} ₽`);
    const total = b.totalRUB;
    lines.push(
      `Страна: ${r.flag} ${r.name}`,
      `Цена товара: ${calc.localPrice.toLocaleString("ru-RU")} ${calc.currency ?? r.currency}` +
        (b.itemPriceRUB != null
          ? ` (≈ ${rub(b.itemPriceRUB)}${calc.rate ? ` по курсу ${calc.rate} ₽` : " по курсу"})`
          : ` — курс не задан`),
      // США/Европа: тарифов нет — доставка и комиссия одной строкой из админки.
      ...(extra
        ? [...(b.commissionRUB != null ? [`Комиссия: ${rub(b.commissionRUB)}`] : []), `Доставка${b.commissionRUB != null ? "" : " и комиссия"} (вручную): ${rub(extra)}`]
        : [
            `Комиссия: ${rub(b.commissionRUB)}`,
            `Страховка: ${rub(b.insuranceRUB)}`,
            ...(b.serviceFeeRUB != null ? [`Сервис: ${rub(b.serviceFeeRUB)}`] : []),
            `Доставка: ${b.deliveryRUB != null ? `${rub(b.deliveryRUB)} (${listing.weightKg} кг${b.deliveryDays ? `, ${b.deliveryDays}` : ""})` : "укажите вес"}`
          ]),
      `Сбор сервиса 8%: ${rub(b.markupRUB)}`,
      `<b>Итого по расчёту: ${rub(total)}</b>`
    );
  } else {
    lines.push(`Расчёт в форме не заполнялся.`);
  }
  lines.push(`На сайте: <b>${listing.price.toLocaleString("ru-RU")} ₽</b>`);
  if (listing.sourceUrl) lines.push(``, `🔗 Ссылка на товар (только для вас):`, escapeHtml(listing.sourceUrl));
  return lines.join("\n");
}

// Ссылка на мини-апп под постами. TELEGRAM_MINIAPP_URL может её переопределить,
// но только ссылкой вида https://t.me/<бот>/<приложение> — адрес сайта там игнорируем.
const MINIAPP_DEFAULT = "https://t.me/Yenwaywearbot/YenWay";
const envMiniApp = process.env.TELEGRAM_MINIAPP_URL?.trim().replace(/^(t\.me)/, "https://$1") ?? "";
const MINIAPP_URL = /^https:\/\/t\.me\/\w+\/\w+$/.test(envMiniApp) ? envMiniApp : MINIAPP_DEFAULT;

// Под постом — кнопка мини-аппа сразу на страницу вещи (startapp=<раздел>_<id>,
// разбирает TelegramMiniApp).
function postButton(l: Listing, _origin: string) {
  return { text: "Приложение", url: `${MINIAPP_URL}?startapp=${kindOf(l)}_${l.id}` };
}

// Тот же пост с кнопкой — прямо в канал (при пересылке кнопка теряется).
// Пробуем ботов по очереди; null — опубликовано, иначе ошибки для админа.
async function sendToChannel(
  photo: Blob,
  caption: string,
  button?: { text: string; url: string } | { text: string; url: string }[],
  chatId: string = CHANNEL_ID
): Promise<string | null> {
  const errors: string[] = [];
  for (const token of CHANNEL_TOKENS) {
    const err = await sendPhotoResult(photo, "photo.jpg", caption, { token, chatId }, button);
    if (!err) return null;
    errors.push(err);
  }
  return Array.from(new Set(errors)).join("; ") || "нет ни одного токена бота";
}

// Канал по разделу: «под заказ» — основной, «Сток» — отдельный (если задан).
function channelFor(listing: Listing): string | null {
  return kindOf(listing) === "stock" ? STOCK_CHANNEL_ID : CHANNEL_ID;
}

function postToChannel(listing: Listing, photo: Blob, origin: string): Promise<string | null> {
  const chatId = channelFor(listing);
  if (!chatId) return Promise.resolve("не задан TELEGRAM_STOCK_CHANNEL_ID");
  return sendToChannel(photo, listingPost(listing), postButton(listing, origin), chatId);
}

// Объявление «под заказ» от продавца из мини-аппа. Цену выкупа под ключ
// считаем на сервере по ссылке и весу; продавец ставит свою цену не ниже —
// разница его заработок.
export async function parseSellerListing(form: FormData, user: TgUser): Promise<ParsedListing & { base?: number }> {
  form.set("kind", "preorder");
  const parsed = await parseListingForm(form, true);
  if (!parsed.ok) return parsed;
  const { value, calc } = parsed;
  if (!calc || !["japan", "china", "korea"].includes(calc.region)) return { ok: false, error: "Вставьте ссылку на товар из Японии, Китая или Кореи и укажите цену на площадке" };
  if (!value.weightKg) return { ok: false, error: "Укажите примерный вес" };
  const b = calculatePrice(calc.localPrice, calc.region, value.sourceUrl ?? "", value.weightKg, calc.chinaTier);
  if (b.totalRUB == null) return { ok: false, error: "Не удалось посчитать стоимость выкупа" };
  if (value.price < b.totalRUB) {
    return { ok: false, error: `Цена не может быть ниже стоимости выкупа — ${b.totalRUB.toLocaleString("ru-RU")} ₽` };
  }
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ").slice(0, 60);
  return {
    ...parsed,
    // Ручной курс и доставка — только у админа.
    calc: { region: calc.region, localPrice: calc.localPrice, chinaTier: calc.chinaTier },
    value: {
      ...value,
      own: false,
      seller: user.username ?? "",
      sellerTgId: user.id,
      ...(name ? { sellerName: name } : {}),
      ...(user.photo_url?.startsWith("https://") ? { sellerPhoto: user.photo_url } : {}),
      basePrice: b.totalRUB
    },
    base: b.totalRUB
  };
}

// Вещь продавца ждёт проверки: админу — пост, ссылка, расчёт и заработок продавца.
// В канал уходит только после «Опубликовать» в админке (publishSellerListing).
export async function notifySellerListing(listing: Listing, blobs: Blob[], origin: string, calc?: PreorderCalc): Promise<void> {
  const bot = ITEM_BOT.token ? ITEM_BOT : LISTING_BOT;
  await sendTelegramPhoto(blobs[0], "photo.jpg", listingPost(listing), bot, postButton(listing, origin));
  const margin = listing.price - (listing.basePrice ?? listing.price);
  await sendTelegramMessage(
    [
      `🆕 <b>Заявка на публикацию</b> от @${escapeHtml(listing.seller)} (id ${listing.sellerTgId})`,
      `Выкуп под ключ: ${(listing.basePrice ?? 0).toLocaleString("ru-RU")} ₽ · заработок продавца: <b>${margin.toLocaleString("ru-RU")} ₽</b>`,
      `Проверьте ссылку и подтвердите: ${origin}/admin → «Под заказ» → «На модерации». После подтверждения вещь уйдёт на сайт и в канал.`,
      ``,
      calcMessage(listing, calc)
    ].join("\n"),
    bot,
    true
  );
}


// Пост — первое фото с кнопкой-ссылкой (у альбомов в Telegram кнопок не бывает,
// остальные фото — на странице вещи). «Сток» — в бота объявлений, ник продавца отдельным сообщением,
// чтобы при пересылке в канал он туда не попал. «Под заказ» — в бота
// карточек: пост + отдельным сообщением расчёт под ключ и ссылка на товар.
export async function notifyListing(
  listing: Listing,
  blobs: Blob[],
  origin: string,
  calc?: PreorderCalc
): Promise<boolean> {
  // «Выкупленные» — просто витрина на сайте, в боты и канал не отправляем.
  if (listing.kind === "bought") return true;
  const preorder = listing.kind === "preorder";
  const bot = preorder && ITEM_BOT.token ? ITEM_BOT : LISTING_BOT;
  // В канал — свои вещи: «под заказ» в основной, «Сток» в отдельный.
  // Вещи «Сток» от пользователей уходят туда после модерации.
  const channelError = listing.own ? await postToChannel(listing, blobs[0], origin) : null;
  const sent = await sendTelegramPhoto(blobs[0], "photo.jpg", listingPost(listing), bot, postButton(listing, origin));
  if (!sent) return false;
  if (preorder) await sendTelegramMessage(calcMessage(listing, calc), bot, true);
  else if (listing.own && listing.sourceUrl) {
    const isLink = /^https?:\/\/\S+$/.test(listing.sourceUrl);
    await sendTelegramMessage(`${isLink ? "🔗 Ссылка на товар" : "📝 Заметка"} (только для вас):\n${escapeHtml(listing.sourceUrl)}`, bot, true);
  }
  if (channelError) {
    const envName = preorder ? "TELEGRAM_CHANNEL_ID" : "TELEGRAM_STOCK_CHANNEL_ID";
    await sendTelegramMessage(
      `⚠️ В канал ${escapeHtml(channelFor(listing) ?? "«Сток»")} не опубликовано: ${escapeHtml(channelError)}\n\n` +
        `«chat not found» — неверный канал (задайте ${envName}); ` +
        `«not enough rights» / «not a member» — бот не админ канала с правом публикации.`,
      bot,
      true
    );
  }
  if (!listing.own) {
    await sendTelegramMessage(
      `Продавец: @${listing.seller}\nОбъявление на модерации — опубликовать можно в /admin → «Сток».`,
      bot,
      true
    );
  }
  return true;
}

// Админ подтвердил вещь продавца или «Сток» от пользователя — публикуем пост в канал (один раз).
export async function publishSellerListing(listing: Listing, origin: string): Promise<string | null> {
  const photo = await getListingPhoto(listing.id, 0);
  if (!photo) return "нет фото";
  const blob = new Blob([new Uint8Array(Buffer.from(photo.data, "base64"))], { type: photo.type });
  return postToChannel(listing, blob, origin);
}

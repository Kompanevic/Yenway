import { createSign, generateKeyPairSync, randomUUID, type KeyObject } from "crypto";
export { MERCARI_TYPES } from "./mercari-types";
import { normalizeSize } from "./mercari-types";

// Поиск по Mercari через тот же API, что и сайт jp.mercari.com. Каждый запрос
// подписывается DPoP-токеном (ES256) — ключ генерируем сами, аккаунт не нужен.

const SEARCH_URL = "https://api.mercari.jp/v2/entities:search";
const IMAGE_SEARCH_URL = "https://api.mercari.jp/v2/entities:imageSearch";

let key: { privateKey: KeyObject; jwk: { crv: string; kty: string; x: string; y: string } } | null = null;

function dpopKey() {
  if (!key) {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const jwk = publicKey.export({ format: "jwk" }) as { crv: string; kty: string; x: string; y: string };
    key = { privateKey, jwk: { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y } };
  }
  return key;
}

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

function dpop(url: string, method: string): string {
  const { privateKey, jwk } = dpopKey();
  const header = b64url(JSON.stringify({ typ: "dpop+jwt", alg: "ES256", jwk }));
  const payload = b64url(JSON.stringify({ iat: Math.floor(Date.now() / 1000), jti: randomUUID(), htu: url, htm: method, uuid: randomUUID() }));
  const signer = createSign("SHA256");
  signer.update(`${header}.${payload}`);
  const sig = signer.sign({ key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${payload}.${b64url(sig)}`;
}

export interface MercariItem {
  id: string;
  title: string;
  price: number;
  image: string | null;
  link: string;
  size: string | null;
}


type Size = { name?: string } | undefined;
type RawItem = { id: string; name: string; status?: string; price: string | number; thumbnails?: string[]; itemSize?: Size; itemSizes?: Size[] };

// Одна страница выдачи (до 120 вещей) и токен следующей.
export type MercariSort = "new" | "price_asc" | "price_desc";
export const MERCARI_SORTS: MercariSort[] = ["new", "price_asc", "price_desc"];

// Цена «от — до» в иенах и порядок выдачи (сортирует сам Mercari по всем объявлениям).
export interface PriceRange {
  min: number | null;
  max: number | null;
  sort?: MercariSort;
}

const SORT_PARAMS: Record<MercariSort, { sort: string; order: string }> = {
  new: { sort: "SORT_CREATED_TIME", order: "ORDER_DESC" },
  price_asc: { sort: "SORT_PRICE", order: "ORDER_ASC" },
  price_desc: { sort: "SORT_PRICE", order: "ORDER_DESC" }
};

const headers = (url: string, method: string) => ({
  DPoP: dpop(url, method),
  "X-Platform": "web",
  Accept: "application/json",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
});

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers(url, "POST") },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) {
    console.error("mercari:", url, res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new Error(`Mercari ответил ${res.status}`);
  }
  return (await res.json()) as T;
}

// Условия поиска: в продаже, в нужных ценах. Общие для поиска по словам и по фото.
const condition = (keyword: string, price: PriceRange) => ({
  keyword,
  excludeKeyword: "",
  ...SORT_PARAMS[price.sort ?? "new"],
  status: ["STATUS_ON_SALE"],
  sizeId: [],
  categoryId: [],
  brandId: [],
  sellerId: [],
  priceMin: price.min ?? 0,
  priceMax: price.max ?? 0,
  itemConditionId: [],
  shippingPayerId: [],
  shippingFromArea: [],
  shippingMethod: [],
  colorId: [],
  hasCoupon: false,
  attributes: [],
  itemTypes: [],
  skuIds: []
});

const sizeOf = (i: RawItem) => i.itemSize?.name ?? i.itemSizes?.[0]?.name ?? null;

const toItem = (i: RawItem): MercariItem => ({
  size: sizeOf(i),
  id: i.id,
  title: i.name,
  price: Number(i.price) || 0,
  image: i.thumbnails?.[0] ?? null,
  link: i.id.startsWith("m") ? `https://jp.mercari.com/item/${i.id}` : `https://jp.mercari.com/shops/product/${i.id}`
});

async function searchPage(keyword: string, price: PriceRange, pageToken: string, sessionId: string) {
  const body = {
    userId: "",
    pageSize: 120,
    pageToken,
    searchSessionId: sessionId,
    indexRouting: "INDEX_ROUTING_UNSPECIFIED",
    thumbnailTypes: [],
    searchCondition: condition(keyword, price),
    defaultDatasets: ["DATASET_TYPE_MERCARI", "DATASET_TYPE_BEYOND"],
    serviceFrom: "suruga",
    withItemBrand: true,
    withItemSize: true,
    withItemPromotions: false,
    withItemSizes: true,
    withShopname: false
  };
  const data = await post<{ items?: RawItem[]; meta?: { nextPageToken?: string } }>(SEARCH_URL, body);
  return { items: data.items ?? [], next: data.meta?.nextPageToken || "" };
}

// sizes — нужные размеры в общем виде (см. normalizeSize); пусто — любые.
// limit — сколько вещей нужно (Infinity — все); maxPages — сколько страниц по 120 можно пролистать.
export async function searchMercari(
  keyword: string,
  price: PriceRange,
  limit: number,
  sizes: string[] = [],
  maxPages = 1
): Promise<MercariItem[]> {
  const want = new Set(sizes);
  const sessionId = randomUUID().replace(/-/g, "");
  const found: MercariItem[] = [];
  const seen = new Set<string>();
  let token = "";
  for (let page = 0; page < maxPages && found.length < limit; page++) {
    // Ошибку первой страницы показываем; на следующих — отдаём то, что уже нашли.
    let res;
    try {
      res = await searchPage(keyword, price, token, sessionId);
    } catch (e) {
      if (page === 0) throw e;
      break;
    }
    for (const i of res.items) {
      if (!i.id || !i.name || seen.has(i.id)) continue;
      seen.add(i.id);
      if (want.size) {
        const n = normalizeSize(sizeOf(i));
        if (!(n === "free" || (n != null && want.has(n)))) continue;
      }
      found.push(toItem(i));
    }
    if (!res.next) break;
    token = res.next;
  }
  return found.slice(0, limit);
}

const IMAGE_PAGE = 30;

// Поиск по фото самого Mercari (как камера в приложении): вещи в продаже, похожие
// на снимок, — самые похожие первыми. Ключи и аккаунт не нужны.
export async function searchMercariByImage(
  photo: Buffer,
  price: PriceRange,
  limit: number,
  clothing: string[] = [],
  shoes: string[] = []
): Promise<MercariItem[]> {
  const sessionId = randomUUID().replace(/-/g, "");
  const searchCondition = { ...condition("", price), sort: "SORT_SIMILARITY" };
  // Что на фото, заранее неизвестно: отсеиваем только вещи с заведомо другим размером,
  // причём одежду — по размерам одежды, а обувь — по сантиметрам.
  const fits = (i: RawItem) => {
    const n = normalizeSize(sizeOf(i));
    if (!n || n === "free") return true;
    const want = /^\d/.test(n) ? shoes : clothing;
    return !want.length || want.includes(n);
  };
  const maxPages = limit === Infinity ? 6 : Math.min(6, Math.ceil(limit / IMAGE_PAGE) + (clothing.length || shoes.length ? 2 : 0));
  const found: MercariItem[] = [];
  const seen = new Set<string>();
  let token = "";
  let imageId = "";
  for (let page = 0; page < maxPages && found.length < limit; page++) {
    let res;
    try {
      res = await post<{ items?: RawItem[]; nextPageToken?: string; image?: { id?: string } }>(IMAGE_SEARCH_URL, {
        userId: "",
        searchSessionId: sessionId,
        pageSize: IMAGE_PAGE,
        config: { responseToggles: ["WITH_FILTERING", "WITH_CATEGORY_FACETS_SUGGEST"] },
        // Фото отправляем один раз, дальше листаем по его номеру.
        imageSearchCondition: { searchCondition, ...(imageId ? { imageId } : { photoBinary: photo.toString("base64") }) },
        pageToken: token
      });
    } catch (e) {
      if (page === 0) throw e;
      break;
    }
    for (const i of res.items ?? []) {
      if (!i.id || !i.name || seen.has(i.id)) continue;
      seen.add(i.id);
      const cost = Number(i.price) || 0;
      if ((price.min && cost < price.min) || (price.max && cost > price.max)) continue;
      if ((i.status && !/ON_SALE$/.test(i.status)) || !fits(i)) continue;
      found.push(toItem(i));
    }
    imageId = res.image?.id ?? "";
    token = res.nextPageToken ?? "";
    if (!token || !imageId) break;
  }
  const items = found.slice(0, limit);
  // По сходству сортирует сам Mercari; цену упорядочиваем уже среди похожих.
  if (price.sort === "price_asc") items.sort((a, b) => a.price - b.price);
  if (price.sort === "price_desc") items.sort((a, b) => b.price - a.price);
  return items;
}

// Подписывается адрес без параметров.
async function get<T>(url: string, query = ""): Promise<T> {
  const res = await fetch(url + query, { headers: headers(url, "GET"), signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Mercari ответил ${res.status}`);
  return (await res.json()) as T;
}

export interface MercariDetails {
  title: string;
  description: string;
  price: number;
  image: string | null;
  // Как на площадке, по-японски; размер может быть не указан.
  condition: string | null;
  size: string | null;
}

// Одна вещь по ссылке. В самой странице Mercari размера нет — браузер
// догружает его отсюда. null — ссылка не на вещь японского Mercari.
export async function fetchMercariItem(url: string): Promise<MercariDetails | null> {
  const u = new URL(url);
  if (!/^(jp|item)\.mercari\.com$/.test(u.hostname)) return null;

  const id = u.pathname.match(/\/(m\d{6,})(?:\/|$)/)?.[1];
  if (id) {
    const { data } = await get<{
      data: { name: string; description?: string; price: number; photos?: string[]; item_condition?: Size; item_size?: Size };
    }>("https://api.mercari.jp/items/get", `?id=${id}`);
    return {
      title: data.name,
      description: data.description ?? "",
      price: Number(data.price) || 0,
      image: data.photos?.[0] ?? null,
      condition: data.item_condition?.name ?? null,
      size: data.item_size?.name || null
    };
  }

  // Магазины (Mercari Shops): размер — у вариантов товара.
  const product = u.pathname.match(/\/shops\/product\/(\w+)/)?.[1];
  if (!product) return null;
  const p = await get<{
    displayName: string;
    price: string;
    productDetail?: { photos?: string[]; description?: string; condition?: { displayName?: string }; variants?: { size?: string }[] };
  }>(`https://api.mercari.jp/v1/marketplaces/shops/products/${product}`, "?view=FULL&imageType=JPEG");
  const d = p.productDetail;
  const sizes = [...new Set((d?.variants ?? []).map((v) => v.size).filter(Boolean))];
  return {
    title: p.displayName,
    description: d?.description ?? "",
    price: Number(p.price) || 0,
    image: d?.photos?.[0] ?? null,
    condition: d?.condition?.displayName ?? null,
    // Несколько размеров на выбор — какой нужен, решает человек.
    size: sizes.length === 1 ? sizes[0]! : null
  };
}

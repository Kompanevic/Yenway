import {
  cleanSize,
  currencyFromHost,
  detectCondition,
  detectSize,
  EMPTY,
  findListing,
  listingInfo,
  mergeListing,
  parseItemHtml,
  type ItemInfo
} from "./item-info";
import { fetchMercariItem } from "./mercari-search";

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "Accept-Language": "ja,en-US;q=0.9,en;q=0.8,ru;q=0.7",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none"
};

function get(url: string, accept: string, ms: number): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(ms), headers: { ...BROWSER_HEADERS, Accept: accept } });
}

// Mercari: всё о вещи, включая размер, берём из его API; null — не вышло.
async function fromMercari(url: string): Promise<ItemInfo | null> {
  try {
    const item = await fetchMercariItem(url);
    if (!item) return null;
    return {
      title: item.title,
      image: item.image,
      description: item.description || null,
      price: item.price || null,
      currency: "JPY",
      condition: item.condition ? detectCondition(item.condition) : null,
      // Продавец не выбрал размер в списке — ищем его в названии и описании.
      size: cleanSize(item.size) ?? detectSize(`${item.title}\n${item.description}`),
      fetchError: null
    };
  } catch (e) {
    console.error("mercari item:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function fetchItemInfo(url: string): Promise<ItemInfo> {
  const mercari = await fromMercari(url);
  if (mercari) return mercari;

  const u = new URL(url);
  let info: ItemInfo = { ...EMPTY, currency: currencyFromHost(u.hostname), fetchError: null };
  try {
    const res = await get(url, "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", 8000);
    if (res.ok) info = { ...parseItemHtml(await res.text(), res.url || url), fetchError: null };
    else info.fetchError = `ошибка ${res.status}`;
  } catch (e) {
    info.fetchError = e instanceof Error && e.name === "TimeoutError" ? "сайт не ответил за 8 секунд" : "сайт недоступен";
  }

  // Grailed часто не отдаёт страницу серверу — у него есть JSON по номеру лота.
  const listingId = u.pathname.match(/\/listings\/(\d+)/)?.[1];
  if (listingId && (!info.title || !info.image || !info.size)) {
    try {
      const res = await get(`${u.origin}/api/listings/${listingId}`, "application/json", 6000);
      const listing = res.ok ? findListing(await res.json()) : null;
      if (listing) info = { ...mergeListing(info, listingInfo(listing, url)), fetchError: null };
    } catch {
      // оставляем то, что есть, вместе с причиной ошибки страницы
    }
  }
  return info;
}

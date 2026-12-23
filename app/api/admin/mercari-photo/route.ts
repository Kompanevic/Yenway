import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin-auth";
import { hasSerpApi, identify, lensSearch, stashImage } from "@/lib/finder";
import { MERCARI_SORTS, searchMercari, searchMercariByImage, type MercariItem, type MercariSort } from "@/lib/mercari-search";
import { CLOTHING_SIZES, SHOE_SIZES } from "@/lib/mercari-types";
import { SITE_URL } from "@/lib/site";

export const maxDuration = 60;

const MAX_PHOTO = 4 * 1024 * 1024;

// Поиск по фото для админки: похожие вещи находит сам Mercari, ключи не нужны.
// Дополнительно, если заданы ключи: Claude называет вещь — ищем ещё и по словам,
// SerpApi — точные совпадения на других площадках через Google Lens.
export async function POST(req: NextRequest) {
  if (!isAuthed(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const photo = form?.get("photo");
  if (!(photo instanceof Blob) || photo.size === 0) {
    return NextResponse.json({ error: "Прикрепите фото" }, { status: 400 });
  }
  if (!/^image\/(jpeg|png|webp)$/.test(photo.type)) {
    return NextResponse.json({ error: "Этот формат фото не открывается — сохраните его как JPG или PNG" }, { status: 400 });
  }
  if (photo.size > MAX_PHOTO) return NextResponse.json({ error: "Фото слишком большое" }, { status: 400 });
  const data = Buffer.from(await photo.arrayBuffer());
  const yen = (k: string) => (Number(form?.get(k)) > 0 ? Math.round(Number(form?.get(k))) : null);
  const sortRaw = String(form?.get("sort") ?? "") as MercariSort;
  const price = { min: yen("minPriceJPY"), max: yen("maxPriceJPY"), sort: MERCARI_SORTS.includes(sortRaw) ? sortRaw : "new" };
  const all = Number(form?.get("limit")) === 0;
  const limit = all ? Infinity : Math.min(100, Math.max(3, Number(form?.get("limit")) || 20));
  const list = (k: string, allowed: string[]) => String(form?.get(k) ?? "").split(",").filter((x) => allowed.includes(x));
  const clothing = list("sizes", CLOTHING_SIZES);
  const shoes = list("shoeSizes", SHOE_SIZES);
  const sizes = [...clothing, ...shoes];

  let failed: string | null = null;
  const [similar, info, lens] = await Promise.all([
    searchMercariByImage(data, price, limit, clothing, shoes).catch((e) => {
      failed = e instanceof Error ? e.message : "ошибка";
      return [] as MercariItem[];
    }),
    identify(data, photo.type),
    hasSerpApi()
      ? stashImage(data, photo.type).then((id) => (id ? lensSearch(`${SITE_URL}/api/finder-image/${id}`) : []))
      : Promise.resolve([])
  ]);
  if (failed && !info && !lens.length) {
    return NextResponse.json({ error: `Поиск по фото не сработал: ${failed}. Попробуйте ещё раз или другое фото.` }, { status: 502 });
  }

  const results: { brand: string; type: string; keyword: string; items: MercariItem[]; error?: string }[] = [
    { brand: "Mercari", type: "похожие на фото", keyword: "photo", items: similar, ...(failed ? { error: failed } : {}) }
  ];
  if (lens.length) {
    results.push({
      brand: "Точные совпадения",
      type: "Google Lens",
      keyword: "lens",
      items: lens.map((f) => ({
        id: f.link,
        title: `${f.flag} ${f.market}: ${f.title}`,
        price: Number((f.price ?? "").replace(/[^\d]/g, "")) || 0,
        image: f.image ?? null,
        link: f.link,
        size: null
      }))
    });
  }
  // Третий запрос — на китайском, на японском Mercari он бесполезен.
  const queries = info?.queries.slice(0, 2) ?? [];
  results.push(
    ...(await Promise.all(
      queries.map(async (keyword) => {
        try {
          return { brand: "По фото", type: keyword, keyword, items: await searchMercari(keyword, price, limit, sizes, all ? 3 : Math.ceil(Math.min(limit, 360) / 120)) };
        } catch (e) {
          return { brand: "По фото", type: keyword, keyword, items: [], error: e instanceof Error ? e.message : "ошибка" };
        }
      })
    ))
  );
  // Одна вещь могла найтись по нескольким запросам — показываем её один раз.
  const seen = new Set<string>();
  for (const r of results) r.items = r.items.filter((i) => !seen.has(i.link) && !!seen.add(i.link));
  return NextResponse.json({ description: info?.description ?? null, results });
}

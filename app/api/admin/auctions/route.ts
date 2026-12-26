import { NextRequest, NextResponse } from "next/server";
import { isAuthedOrKey } from "@/lib/admin-auth";
import { AUCTION_END, AUCTION_MAX_PHOTOS, AUCTION_MAX_PHOTO_BYTES, AUCTION_STEP } from "@/lib/auction";
import { addAuction, getAuctionChannel, getAuctions } from "@/lib/auction-store";
import { auctionBotName } from "@/lib/auction-post";

export async function GET(req: NextRequest) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  try {
    const [auctions, channel, bot] = await Promise.all([getAuctions(), getAuctionChannel(), auctionBotName()]);
    return NextResponse.json({ auctions, channel, bot });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка хранилища" }, { status: 500 });
  }
}

// Новый черновик. В Telegram ничего не уходит, пока его не опубликуют.
export async function POST(req: NextRequest) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Некорректные данные формы" }, { status: 400 });

  const field = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const title = field("title", 120);
  const size = field("size", 40);
  const start = Number(field("start", 10));
  const step = Number(field("step", 10) || AUCTION_STEP);
  const end = field("end", 40) || AUCTION_END;
  const note = field("note", 1000);
  if (!title || !size || !(start > 0) || !(step > 0)) {
    return NextResponse.json({ error: "Заполните название, размер, старт и шаг" }, { status: 400 });
  }
  const files = form.getAll("photos").filter((p): p is File => p instanceof Blob && p.size > 0);
  if (!files.length || files.length > AUCTION_MAX_PHOTOS) {
    return NextResponse.json({ error: `Нужно от 1 до ${AUCTION_MAX_PHOTOS} фото` }, { status: 400 });
  }
  if (files.some((f) => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > AUCTION_MAX_PHOTO_BYTES)) {
    return NextResponse.json({ error: "Фото — JPG, PNG или WebP до 800 КБ" }, { status: 400 });
  }
  const photos = await Promise.all(files.map(async (f) => ({ type: f.type, data: Buffer.from(await f.arrayBuffer()).toString("base64") })));
  try {
    return NextResponse.json({ auction: await addAuction({ title, size, start, step, end, note }, photos) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка хранилища" }, { status: 500 });
  }
}

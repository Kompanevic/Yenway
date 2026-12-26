import { NextRequest, NextResponse } from "next/server";
import { isAuthedOrKey } from "@/lib/admin-auth";
import { LISTING_BOT, escapeHtml, sendTelegramAlbum } from "@/lib/telegram";

export const maxDuration = 60;

// Черновик поста для аукциона: фото с подписью в личный чат владельца.
// В каналы и группы не отправляет — владелец пересылает пост сам.
export async function POST(req: NextRequest) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  // У личных чатов id — положительное число, у каналов и групп — отрицательное или @ник.
  if (!LISTING_BOT.token || !/^\d+$/.test(LISTING_BOT.chatId?.trim() ?? "")) {
    return NextResponse.json({ error: "Не настроен бот объявлений или его чат не личный" }, { status: 500 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Некорректные данные формы" }, { status: 400 });

  const field = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const title = field("title", 120);
  const size = field("size", 40);
  const end = field("end", 40);
  const start = Number(field("start", 10));
  const step = Number(field("step", 10));
  const photos = form
    .getAll("photos")
    .filter((p): p is File => p instanceof Blob && p.size > 0 && /^image\/(jpeg|png|webp)$/.test(p.type));
  if (!title || !size || !end || !(start > 0) || !(step > 0)) {
    return NextResponse.json({ error: "Нужны название, размер, старт, шаг и конец" }, { status: 400 });
  }
  if (!photos.length || photos.length > 10) return NextResponse.json({ error: "Нужно от 1 до 10 фото" }, { status: 400 });

  const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
  const caption = [
    `❗️ <b>АУКЦИОН</b> ❗️`,
    ``,
    `<b>${escapeHtml(title)}</b>`,
    `Размер: ${escapeHtml(size)}`,
    ``,
    `Старт: ${rub(start)}`,
    `Шаг: ${rub(step)}`,
    `Конец: ${escapeHtml(end)}`
  ].join("\n");

  if (!(await sendTelegramAlbum(photos, caption, LISTING_BOT))) {
    return NextResponse.json({ error: "Telegram не подтвердил отправку" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

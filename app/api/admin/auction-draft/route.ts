import { NextRequest, NextResponse } from "next/server";
import { isAuthedOrKey } from "@/lib/admin-auth";
import { LISTING_BOT, escapeHtml, sendRichPost, sendTelegramAlbum, type RichBlock } from "@/lib/telegram";

export const maxDuration = 60;

// Черновик поста для аукциона в личный чат владельца: карусель и блоки, как в постах канала.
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
    return NextResponse.json({ error: "Заполните название, размер, старт, шаг и конец" }, { status: 400 });
  }
  if (!photos.length || photos.length > 10) return NextResponse.json({ error: "Нужно от 1 до 10 фото" }, { status: 400 });

  const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
  const heading = `✦ ${title.toUpperCase()}`;
  const rows = [
    ["Размер", size],
    ["Старт", rub(start)],
    ["Шаг", rub(step)],
    ["Конец", end]
  ];

  const bold = (text: string) => ({ type: "bold", text });
  const cell = (text: unknown) => ({ text, align: "center", valign: "middle" });
  const blocks = (gallery: RichBlock): RichBlock[] => [
    { type: "heading", text: "❗️ АУКЦИОН ❗️", size: 2 },
    gallery,
    { type: "blockquote", blocks: [{ type: "paragraph", text: bold(heading) }] },
    { type: "table", is_bordered: true, cells: rows.map(([name, value]) => [cell(name), cell(bold(value))]) }
  ];
  const failed = await sendRichPost(photos, blocks, LISTING_BOT);
  if (!failed) return NextResponse.json({ ok: true });
  // Неясно, дошло ли сообщение: повторять нельзя, иначе будет дубль.
  if (!failed.refused) return NextResponse.json({ error: failed.error }, { status: 502 });

  // Telegram карусель не принял — обычный альбом с подписью.
  const caption = [
    `❗️ <b>АУКЦИОН</b> ❗️`,
    ``,
    `<blockquote><b>${escapeHtml(heading)}</b></blockquote>`,
    ...rows.map(([name, value]) => `${name}: <b>${escapeHtml(value)}</b>`)
  ].join("\n");
  if (!(await sendTelegramAlbum(photos, caption, LISTING_BOT))) {
    return NextResponse.json({ error: failed.error }, { status: 502 });
  }
  return NextResponse.json({ ok: true, fallback: failed.error });
}

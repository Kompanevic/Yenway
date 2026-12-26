import { NextRequest, NextResponse } from "next/server";
import { isAuthedOrKey } from "@/lib/admin-auth";
import { AUCTION_BOT, sendAuction } from "@/lib/auction-post";
import { getAuction, getAuctionChannel, lockAuction, patchAuction, removeAuction, unlockAuction } from "@/lib/auction-store";

export const maxDuration = 60;

// Отправка: to = "channel" — в канал аукционов, "me" — посмотреть у себя в боте.
// Уже вышедший (или возможно вышедший) пост повторяем только с again: true.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (body?.to !== "channel" && body?.to !== "me") return NextResponse.json({ error: "Куда отправить?" }, { status: 400 });
  const toChannel = body.to === "channel";

  try {
    const channel = toChannel ? await getAuctionChannel() : null;
    if (toChannel && !channel) return NextResponse.json({ error: "Сначала укажите канал для аукционов" }, { status: 400 });
    if (!(await lockAuction(params.id))) return NextResponse.json({ error: "Этот пост уже отправляется" }, { status: 409 });
    try {
      // Читаем после блокировки, чтобы видеть результат предыдущей отправки.
      const auction = await getAuction(params.id);
      if (!auction) return NextResponse.json({ error: "Аукцион не найден" }, { status: 404 });
      if (toChannel && (auction.publishedAt || auction.unsure) && body.again !== true) {
        return NextResponse.json({ error: auction.unsure ? "Пост мог уже выйти — проверьте канал" : "Уже опубликован" }, { status: 409 });
      }
      const sent = await sendAuction(auction, channel?.chatId ?? AUCTION_BOT.chatId);
      if (sent.error) {
        if (toChannel && sent.unsure) await patchAuction(params.id, { unsure: true });
        const hint = sent.unsure ? " Пост мог выйти — проверьте, прежде чем повторять." : "";
        return NextResponse.json({ error: `Telegram: ${sent.error}.${hint}` }, { status: 502 });
      }
      const next = toChannel ? await patchAuction(params.id, { publishedAt: new Date().toISOString(), unsure: false }) : auction;
      return NextResponse.json({ auction: next, fallback: sent.fallback });
    } finally {
      await unlockAuction(params.id);
    }
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 500 });
  }
}

// Правка полей черновика; фото не меняются.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
  const changes: Record<string, string | number> = {};
  for (const [k, max] of [["title", 120], ["size", 40], ["end", 40], ["note", 1000]] as const) {
    if (body[k] === undefined) continue;
    const v = String(body[k]).trim().slice(0, max);
    if (!v && k !== "note") return NextResponse.json({ error: "Название, размер и конец не могут быть пустыми" }, { status: 400 });
    changes[k] = v;
  }
  for (const k of ["start", "step"] as const) {
    if (body[k] === undefined) continue;
    const v = Number(body[k]);
    if (!(v > 0 && Number.isFinite(v))) return NextResponse.json({ error: "Старт и шаг — числа больше нуля" }, { status: 400 });
    changes[k] = v;
  }
  try {
    return NextResponse.json({ auction: await patchAuction(params.id, changes) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  try {
    await removeAuction(params.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 400 });
  }
}

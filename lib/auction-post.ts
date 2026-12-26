import { ITEM_BOT, LISTING_BOT, channelChat, escapeHtml, sendRichPost, sendTelegramAlbum, type BotConfig, type RichBlock } from "./telegram";
import { getAuctionPhoto } from "./auction-store";
import type { Auction, AuctionChannel } from "./auction";

// Аукционы публикует тот же бот, что и «Под заказ».
export const AUCTION_BOT: BotConfig = ITEM_BOT.token ? ITEM_BOT : LISTING_BOT;

const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
const heading = (a: Auction) => `✦ ${a.title.toUpperCase()}`;
const rows = (a: Auction): [string, string][] => [
  ["Размер", a.size],
  ["Старт", rub(a.start)],
  ["Шаг", rub(a.step)],
  ["Конец", a.end]
];

function blocks(a: Auction, gallery: RichBlock): RichBlock[] {
  const bold = (text: string) => ({ type: "bold", text });
  const cell = (text: unknown) => ({ text, align: "center", valign: "middle" });
  return [
    { type: "heading", text: "❗️ АУКЦИОН ❗️", size: 2 },
    gallery,
    { type: "blockquote", blocks: [{ type: "paragraph", text: bold(heading(a)) }] },
    { type: "table", is_bordered: true, cells: rows(a).map(([name, value]) => [cell(name), cell(bold(value))]) }
  ];
}

// error: null — отправлено. unsure — неясно, дошло ли: сам повтор даст дубль.
export async function sendAuction(a: Auction, chatId: string | undefined): Promise<{ error: string | null; unsure?: boolean; fallback?: string }> {
  const stored = await Promise.all(Array.from({ length: a.photoCount }, (_, i) => getAuctionPhoto(a.id, i)));
  const photos = stored.flatMap((p) => (p ? [new Blob([new Uint8Array(Buffer.from(p.data, "base64"))], { type: p.type })] : []));
  if (!photos.length || photos.length !== a.photoCount) return { error: "не удалось загрузить фото" };

  const bot = { token: AUCTION_BOT.token, chatId };
  const failed = await sendRichPost(photos, (gallery) => blocks(a, gallery), bot);
  if (!failed) return { error: null };
  if (!failed.refused) return { error: failed.error, unsure: true };

  // Telegram карусель не принял — обычный альбом с подписью.
  const caption = [
    `❗️ <b>АУКЦИОН</b> ❗️`,
    ``,
    `<blockquote><b>${escapeHtml(heading(a))}</b></blockquote>`,
    ...rows(a).map(([name, value]) => `${name}: <b>${escapeHtml(value)}</b>`)
  ].join("\n");
  if (await sendTelegramAlbum(photos, caption, bot)) return { error: null, fallback: failed.error };
  return { error: failed.error };
}

async function api<T>(method: string, params: Record<string, unknown> = {}): Promise<{ result?: T; error?: string }> {
  if (!AUCTION_BOT.token) return { error: "не задан токен бота" };
  try {
    const res = await fetch(`https://api.telegram.org/bot${AUCTION_BOT.token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(8000)
    });
    const data = await res.json();
    return data.ok ? { result: data.result as T } : { error: String(data.description ?? `HTTP ${res.status}`) };
  } catch {
    return { error: "Telegram не ответил" };
  }
}

export async function auctionBotName(): Promise<string | null> {
  return (await api<{ username?: string }>("getMe")).result?.username ?? null;
}

// Проверяет канал или группу до сохранения: бот там есть и может публиковать.
export async function checkAuctionChannel(raw: string): Promise<{ channel: AuctionChannel } | { error: string }> {
  const chatId = channelChat(raw);
  if (!chatId) return { error: "Укажите @ник канала или ссылку на любой его пост" };
  const me = await api<{ id: number; username?: string }>("getMe");
  if (!me.result) return { error: `Бот не отвечает: ${me.error}` };
  const bot = `@${me.result.username}`;
  const chat = await api<{ id: number; type: string; title?: string }>("getChat", { chat_id: chatId });
  if (!chat.result) return { error: `Бот ${bot} не видит этот канал (${chat.error}). Добавьте его в администраторы и попробуйте ещё раз` };
  if (chat.result.type === "private") return { error: "Это личный чат, а нужен канал или группа" };
  const member = await api<{ status: string; can_post_messages?: boolean; can_send_messages?: boolean }>("getChatMember", {
    chat_id: chat.result.id,
    user_id: me.result.id
  });
  const m = member.result;
  const allowed =
    chat.result.type === "channel"
      ? m?.status === "administrator" && m.can_post_messages
      : m && (["administrator", "member"].includes(m.status) || (m.status === "restricted" && m.can_send_messages));
  if (!allowed) return { error: `Боту ${bot} нужны права администратора с публикацией сообщений` };
  return { channel: { chatId: String(chat.result.id), title: chat.result.title ?? chatId } };
}

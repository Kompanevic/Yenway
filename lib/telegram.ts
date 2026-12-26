// parse_mode=HTML: без экранирования Telegram отклоняет сообщение с <, > или &.
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface BotConfig {
  token?: string;
  chatId?: string;
}

// По умолчанию — основной бот заявок.
const MAIN_BOT: BotConfig = {
  token: process.env.TELEGRAM_BOT_TOKEN,
  chatId: process.env.TELEGRAM_CHAT_ID
};

// Отдельный бот для карточек вещей из админки. Чат по умолчанию тот же
// (ваш личный id), достаточно нажать /start в новом боте.
export const ITEM_BOT: BotConfig = {
  token: process.env.ITEM_BOT_TOKEN,
  chatId: process.env.ITEM_CHAT_ID ?? process.env.TELEGRAM_CHAT_ID
};

export async function sendTelegramMessage(
  text: string,
  bot: BotConfig = MAIN_BOT,
  disablePreview = false
): Promise<boolean> {
  if (!bot.token || !bot.chatId) {
    console.error("Токен или chat_id Telegram-бота не заданы в переменных окружения");
    return false;
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${bot.token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: bot.chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: disablePreview
      })
    });
    return res.ok;
  } catch (e) {
    console.error("Ошибка отправки в Telegram:", e);
    return false;
  }
}

export async function sendTelegramPhoto(
  photo: Blob,
  filename: string,
  caption: string,
  bot: BotConfig = MAIN_BOT,
  button?: { text: string; url: string } | { text: string; url: string }[]
): Promise<boolean> {
  return (await sendPhotoResult(photo, filename, caption, bot, button)) === null;
}

// null — отправлено, иначе текст ошибки от Telegram (для диагностики).
export async function sendPhotoResult(
  photo: Blob,
  filename: string,
  caption: string,
  bot: BotConfig,
  button?: { text: string; url: string } | { text: string; url: string }[]
): Promise<string | null> {
  if (!bot.token || !bot.chatId) {
    console.error("Токен или chat_id Telegram-бота не заданы в переменных окружения");
    return "токен или chat_id не заданы";
  }

  try {
    const form = new FormData();
    form.append("chat_id", bot.chatId);
    form.append("caption", caption);
    form.append("parse_mode", "HTML");
    form.append("photo", photo, filename);
    // Кнопка-ссылка под фото; при пересылке в канал она сохраняется.
    // Кнопки-ссылки под фото (несколько — в один ряд); при пересылке в канал сохраняются.
    if (button) form.append("reply_markup", JSON.stringify({ inline_keyboard: [Array.isArray(button) ? button : [button]] }));

    const res = await fetch(`https://api.telegram.org/bot${bot.token}/sendPhoto`, {
      method: "POST",
      body: form
    });
    if (res.ok) return null;
    const err = String((await res.json().catch(() => null))?.description ?? `HTTP ${res.status}`);
    console.error("Telegram sendPhoto:", err);
    return err;
  } catch (e) {
    console.error("Ошибка отправки фото в Telegram:", e);
    return "сеть недоступна";
  }
}

// Пост из блоков (Bot API: sendRichMessage): фото листаются каруселью внутри одного
// сообщения, и под ним остаётся кнопка — у обычных альбомов кнопок не бывает.
// blocks получает готовый блок с фото и собирает вокруг него остальной пост.
// refused: Telegram точно отказал, сообщения нет — можно отправить пост по-старому.
export type RichBlock = { type: string } & Record<string, unknown>;

export async function sendRichPost(
  photos: Blob[],
  blocks: (gallery: RichBlock) => RichBlock[],
  bot: BotConfig,
  button?: { text: string; url: string }
): Promise<{ error: string; refused: boolean } | null> {
  if (!bot.token || !bot.chatId) return { error: "токен или chat_id не заданы", refused: true };
  const form = new FormData();
  const slides: RichBlock[] = photos.slice(0, 10).map((p, i) => {
    form.append(`p${i}`, p, `p${i}.jpg`);
    return { type: "photo", photo: { type: "photo", media: `attach://p${i}` } };
  });
  form.append("chat_id", bot.chatId);
  form.append("rich_message", JSON.stringify({ blocks: blocks(slides.length > 1 ? { type: "slideshow", blocks: slides } : slides[0]) }));
  if (button) form.append("reply_markup", JSON.stringify({ inline_keyboard: [[button]] }));
  try {
    const res = await fetch(`https://api.telegram.org/bot${bot.token}/sendRichMessage`, { method: "POST", body: form });
    if (res.ok) return null;
    const error = String((await res.json().catch(() => null))?.description ?? `HTTP ${res.status}`);
    console.error("Telegram sendRichMessage:", error);
    // 5xx — неясно, ушло ли сообщение: повторять нельзя, иначе будет дубль.
    return { error, refused: res.status < 500 };
  } catch (e) {
    console.error("Ошибка отправки поста в Telegram:", e);
    return { error: "сеть недоступна", refused: false };
  }
}

// Отдельный бот для объявлений «Сток»: присылает готовый пост для канала.
export const LISTING_BOT: BotConfig = {
  token: process.env.LISTING_BOT_TOKEN,
  chatId: process.env.LISTING_CHAT_ID ?? process.env.TELEGRAM_CHAT_ID
};

// Канал для вещей «под заказ» (по умолчанию @yenwayjapan). Публикует любой
// из ботов, который назначен администратором канала с правом публикации.
// Канал можно указать ником (@name), ссылкой (https://t.me/name) или числовым id (-100…).
// Подходит и ссылка на любой пост: t.me/name/12, у закрытых каналов — t.me/c/123/45.
export function channelChat(raw: string | undefined): string | null {
  const v = raw?.trim();
  if (!v) return null;
  const closed = v.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/c\/(\d+)(?:\/|$)/i);
  if (closed) return `-100${closed[1]}`;
  const link = v.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_]{4,})(?:\/\d*)?$/i);
  if (link) return `@${link[1]}`;
  return /^-?\d+$/.test(v) || v.startsWith("@") ? v : `@${v}`;
}

export const CHANNEL_ID = channelChat(process.env.TELEGRAM_CHANNEL_ID) ?? "@yenwayjapan";
// Отдельный канал для вещей «Сток». Не задан — в канал они не уходят.
export const STOCK_CHANNEL_ID = channelChat(process.env.TELEGRAM_STOCK_CHANNEL_ID);
export const CHANNEL_TOKENS = Array.from(
  new Set([process.env.LISTING_BOT_TOKEN, process.env.ITEM_BOT_TOKEN, process.env.TELEGRAM_BOT_TOKEN])
).filter((t): t is string => !!t);

// Альбом (до 10 фото) с подписью на первом фото; одно фото — обычный sendPhoto.
export async function sendTelegramAlbum(photos: Blob[], caption: string, bot: BotConfig = MAIN_BOT): Promise<boolean> {
  if (photos.length === 1) return sendTelegramPhoto(photos[0], "photo.jpg", caption, bot);
  if (!bot.token || !bot.chatId) {
    console.error("Токен или chat_id Telegram-бота не заданы в переменных окружения");
    return false;
  }
  try {
    const form = new FormData();
    form.append("chat_id", bot.chatId);
    const media = photos.slice(0, 10).map((p, i) => {
      form.append(`p${i}`, p, `p${i}.jpg`);
      return { type: "photo", media: `attach://p${i}`, ...(i === 0 ? { caption, parse_mode: "HTML" } : {}) };
    });
    form.append("media", JSON.stringify(media));
    const res = await fetch(`https://api.telegram.org/bot${bot.token}/sendMediaGroup`, { method: "POST", body: form });
    return res.ok;
  } catch (e) {
    console.error("Ошибка отправки альбома в Telegram:", e);
    return false;
  }
}

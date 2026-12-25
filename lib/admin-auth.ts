import { createHash, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "yenway_admin";

export function isAuthed(req: NextRequest): boolean {
  const val = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return !!process.env.ADMIN_PASSWORD && val === process.env.ADMIN_PASSWORD;
}

const digest = (v: Buffer | string) => createHash("sha256").update(v).digest();

// Вход по ключу для помощника, который выкладывает вещи без браузера:
// «Authorization: Bearer <пароль админки>». Подключён только к маршрутам
// с вещами — остальная админка по ключу не открывается.
export function isAuthedOrKey(req: NextRequest): boolean {
  if (isAuthed(req)) return true;
  const key = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!key || !process.env.ADMIN_PASSWORD) return false;
  // Заголовок приходит побайтно (latin1) — так сработает и пароль не латиницей.
  return timingSafeEqual(digest(Buffer.from(key, "latin1")), digest(process.env.ADMIN_PASSWORD));
}

// Шаблон аукциона: общие значения для админки и сервера.
export const AUCTION_STEP = 100;
export const AUCTION_END = "21:00";
export const AUCTION_MAX_PHOTOS = 10;
export const AUCTION_MAX_PHOTO_BYTES = 800 * 1024;

export interface Auction {
  id: string;
  title: string;
  size: string;
  start: number;
  step: number;
  end: string;
  // Ссылка на вещь, цена выкупа, дефекты — видно только в админке, в пост не попадает.
  note: string;
  photoCount: number;
  createdAt: string;
  publishedAt?: string;
  // Telegram не ответил: пост мог выйти, перед повтором нужно посмотреть в канал.
  unsure?: boolean;
}

export interface AuctionChannel {
  chatId: string;
  title: string;
}

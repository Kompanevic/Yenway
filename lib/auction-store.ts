import { redis } from "./redis";
import { createHashStore, requireRedis } from "./hash-store";
import type { ReviewPhoto } from "./reviews-store";
import type { Auction, AuctionChannel } from "./auction";

const store = createHashStore<Auction>("yenway:auctions:v1", "yenway:auctions");
const photoKey = (id: string, n: number) => `yenway:auction-photo:${id}:${n}`;
const lockKey = (id: string) => `yenway:auction-lock:${id}`;
const CHANNEL_KEY = "yenway:auction-channel";

export const getAuctions = () => store.all();
export const getAuction = (id: string) => store.get(id);
export const patchAuction = (id: string, changes: Partial<Auction>) => store.patch(id, changes, "Аукцион не найден");

export async function getAuctionPhoto(id: string, n: number): Promise<ReviewPhoto | null> {
  if (!redis) return null;
  return redis.get<ReviewPhoto>(photoKey(id, n));
}

export async function addAuction(input: Omit<Auction, "id" | "photoCount" | "createdAt">, photos: ReviewPhoto[]): Promise<Auction> {
  const r = requireRedis();
  const auction: Auction = { ...input, id: crypto.randomUUID(), photoCount: photos.length, createdAt: new Date().toISOString() };
  await Promise.all(photos.map((p, i) => r.set(photoKey(auction.id, i), p)));
  await store.put(auction);
  return auction;
}

export async function removeAuction(id: string): Promise<void> {
  const r = requireRedis();
  const auction = await store.get(id);
  await store.remove(id);
  if (auction?.photoCount) await r.del(...Array.from({ length: auction.photoCount }, (_, i) => photoKey(id, i)));
}

// Двойное нажатие не должно дать два поста: пока пост отправляется, второй запрос отклоняем.
export async function lockAuction(id: string): Promise<boolean> {
  return (await requireRedis().set(lockKey(id), 1, { nx: true, ex: 90 })) === "OK";
}
export async function unlockAuction(id: string): Promise<void> {
  await requireRedis().del(lockKey(id)).catch(() => {});
}

export async function getAuctionChannel(): Promise<AuctionChannel | null> {
  return redis ? redis.get<AuctionChannel>(CHANNEL_KEY) : null;
}
export async function setAuctionChannel(channel: AuctionChannel): Promise<void> {
  await requireRedis().set(CHANNEL_KEY, channel);
}

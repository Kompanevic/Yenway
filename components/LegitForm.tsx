"use client";

import { useState } from "react";
import PhotoPicker, { type PickedPhoto } from "./PhotoPicker";
import { tgInitHeaders, useTgUsername } from "@/lib/tg-webapp";
import { LEGIT_FEE_RUB, LEGIT_MAX_PHOTOS, LEGIT_MIN_PHOTOS } from "@/lib/legit";

const field = "w-full rounded-2xl bg-ink border border-line px-4 py-3.5 outline-none focus:border-accent transition-colors";
const label = "block font-display text-xs uppercase tracking-wide text-white/50 mb-2";

export default function LegitForm() {
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [model, setModel] = useState("");
  const [comment, setComment] = useState("");
  const [username, setUsername] = useState("");
  useTgUsername(setUsername);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (photos.length < LEGIT_MIN_PHOTOS) {
      setError(`Нужно минимум ${LEGIT_MIN_PHOTOS} фото со всех сторон`);
      return;
    }
    // Лимит тела запроса на Vercel — 4,5 МБ.
    if (photos.reduce((sum, p) => sum + p.file.size, 0) > 4.2 * 1024 * 1024) {
      setError("Фото получились слишком тяжёлыми — уберите одно-два и попробуйте снова");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const body = new FormData();
      photos.forEach((p) => body.append("photos", p.file));
      body.append("model", model);
      body.append("comment", comment);
      body.append("username", username);
      const res = await fetch("/api/legit", { method: "POST", body, headers: tgInitHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Что-то пошло не так");
      setSent(true);
      setPhotos([]);
      setModel("");
      setComment("");
      setUsername("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось отправить заявку");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-3xl bg-panel border border-line p-6 sm:p-7">
      <form onSubmit={onSubmit} className="space-y-5">
        <div>
          <label className={label}>
            Фото со всех сторон · {photos.length}/{LEGIT_MAX_PHOTOS}
          </label>
          {/* Сколько фото уже есть из нужного минимума */}
          <div className="mb-4">
            <div className="flex gap-1.5">
              {Array.from({ length: LEGIT_MIN_PHOTOS }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${i < photos.length ? "bg-emerald-300" : "bg-white/10"}`} />
              ))}
            </div>
            <p className="mt-2 text-xs text-white/40">
              {photos.length >= LEGIT_MIN_PHOTOS ? "Достаточно для проверки — можно добавить ещё." : `Ещё минимум ${LEGIT_MIN_PHOTOS - photos.length} фото`}
            </p>
          </div>
          <PhotoPicker photos={photos} onChange={setPhotos} max={LEGIT_MAX_PHOTOS} />
        </div>

        <div>
          <label className={label}>Модель</label>
          <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="например: Rick Owens Geobasket" className={field} />
        </div>

        <div>
          <label className={label}>Комментарий</label>
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="где покупали, цена, что смущает"
            className={`${field} resize-none`}
          />
        </div>

        <div>
          <label className={label}>Ваш ник в Telegram</label>
          <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ivan_petrov" className={field} />
        </div>

        <p className="text-xs text-white/40">
          Стоимость проверки — {LEGIT_FEE_RUB} ₽. Прямо сейчас платить не нужно — мы напишем вам в Telegram.
        </p>

        {error && <p className="text-red-400 text-sm">{error}</p>}
        {sent && <p className="text-sm text-accent">Заявка отправлена! Посмотрим фото и напишем вам в Telegram.</p>}

        <button
          type="submit"
          disabled={loading}
          className="font-display w-full rounded-2xl btn-fx bg-accent text-ink py-3.5 font-semibold hover:bg-accent2 transition-colors disabled:opacity-50"
        >
          {loading ? "Отправляем..." : "Отправить на проверку"}
        </button>
      </form>
    </div>
  );
}

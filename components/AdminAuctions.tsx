"use client";

import { useEffect, useState } from "react";
import PhotoPicker, { type PickedPhoto } from "./PhotoPicker";
import { AUCTION_END, AUCTION_MAX_PHOTOS, AUCTION_STEP, type Auction, type AuctionChannel } from "@/lib/auction";

const field = "w-full rounded-2xl bg-ink border border-line px-4 py-3 outline-none focus:border-accent transition-colors";
const label = "block font-display text-xs uppercase tracking-wide text-white/50 mb-2";
const primary = "font-display rounded-xl btn-fx bg-accent text-ink px-4 py-2 text-sm font-semibold hover:bg-accent2 transition-colors disabled:opacity-50";
const ghost = "font-display rounded-xl border border-line px-4 py-2 text-sm text-white/70 hover:text-white hover:border-accent transition-colors disabled:opacity-50";
const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
const EMPTY = { title: "", size: "", start: "", step: String(AUCTION_STEP), end: AUCTION_END, note: "" };
type Fields = typeof EMPTY;

async function call(url: string, method: string, body?: FormData | object) {
  const isForm = body instanceof FormData;
  const res = await fetch(url, {
    method,
    ...(body ? { body: isForm ? body : JSON.stringify(body) } : {}),
    ...(body && !isForm ? { headers: { "Content-Type": "application/json" } } : {})
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Не получилось");
  return data;
}

function FieldsForm({ value, onChange }: { value: Fields; onChange: (v: Fields) => void }) {
  const input = (k: keyof Fields, name: string, placeholder: string, numeric = false) => (
    <label className="block">
      <span className={label}>{name}</span>
      <input
        required
        inputMode={numeric ? "numeric" : undefined}
        value={value[k]}
        onChange={(e) => onChange({ ...value, [k]: numeric ? e.target.value.replace(/\D/g, "") : e.target.value })}
        placeholder={placeholder}
        className={field}
      />
    </label>
  );
  return (
    <>
      {input("title", "Название", "GU x Undercover T-shirt")}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {input("size", "Размер", "L")}
        {input("start", "Старт, ₽", "1000", true)}
        {input("step", "Шаг, ₽", String(AUCTION_STEP), true)}
        {input("end", "Конец", AUCTION_END)}
      </div>
      <label className="block">
        <span className={label}>Заметка для себя · в пост не попадёт</span>
        <textarea
          rows={2}
          value={value.note}
          onChange={(e) => onChange({ ...value, note: e.target.value })}
          placeholder="ссылка на вещь, цена выкупа, дефекты"
          className={`${field} resize-none`}
        />
      </label>
    </>
  );
}

function Lot({ a, channel, reload }: { a: Auction; channel: AuctionChannel | null; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [edit, setEdit] = useState<Fields | null>(null);

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ text });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "Ошибка", bad: true });
    }
    await reload().catch(() => {});
    setBusy(false);
  }

  const again = !!(a.publishedAt || a.unsure);
  function publish() {
    const question = a.unsure
      ? "Telegram в прошлый раз не ответил, пост мог выйти. Отправить ещё раз?"
      : a.publishedAt
        ? "Этот лот уже публиковали. Отправить в канал ещё раз?"
        : `Опубликовать «${a.title}» в «${channel?.title}»?`;
    if (!confirm(question)) return;
    run(async () => {
      await call(`/api/admin/auctions/${a.id}`, "POST", { to: "channel", again });
      return "Пост в канале";
    });
  }

  return (
    <div className="rounded-2xl bg-panel/90 border border-line p-4">
      <div className="flex gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/admin/auctions/${a.id}/photo/0`} alt="" loading="lazy" className="w-24 h-24 rounded-xl object-cover shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold break-words">{a.title}</div>
          <div className="mt-1 text-sm text-white/60">
            {a.size} · старт {rub(a.start)} · шаг {rub(a.step)} · до {a.end}
          </div>
          <div className={`mt-1 text-xs ${a.unsure ? "text-amber-300" : a.publishedAt ? "text-emerald-300" : "text-white/40"}`}>
            {a.unsure
              ? "Проверьте канал: пост мог выйти"
              : a.publishedAt
                ? `В канале с ${new Date(a.publishedAt).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`
                : `Черновик · ${a.photoCount} фото`}
          </div>
          {a.note && <p className="mt-2 text-xs text-white/50 whitespace-pre-line break-words">{a.note}</p>}
        </div>
      </div>
      {edit ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await call(`/api/admin/auctions/${a.id}`, "PATCH", edit);
              setEdit(null);
              return a.publishedAt ? "Сохранено. Пост в канале остался прежним" : "Сохранено";
            });
          }}
        >
          <FieldsForm value={edit} onChange={setEdit} />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={primary}>Сохранить</button>
            <button type="button" onClick={() => setEdit(null)} className={ghost}>Отмена</button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={publish} disabled={busy || !channel} className={again ? ghost : primary}>
            {busy ? "Секунду..." : again ? "В канал ещё раз" : "В канал"}
          </button>
          <button
            onClick={() => run(async () => (await call(`/api/admin/auctions/${a.id}`, "POST", { to: "me" }), "Отправлено вам в бот"))}
            disabled={busy}
            className={ghost}
          >
            Себе в бот
          </button>
          <button
            onClick={() => setEdit({ title: a.title, size: a.size, start: String(a.start), step: String(a.step), end: a.end, note: a.note })}
            disabled={busy}
            className={ghost}
          >
            Изменить
          </button>
          <button
            onClick={() => {
              if (confirm("Удалить лот из админки? Пост в канале останется.")) {
                run(async () => (await call(`/api/admin/auctions/${a.id}`, "DELETE"), null));
              }
            }}
            disabled={busy}
            className="px-2 text-sm text-red-400/80 hover:text-red-400"
          >
            Удалить
          </button>
        </div>
      )}
      {message && <p className={`mt-3 text-sm ${message.bad ? "text-red-400" : "text-emerald-300"}`}>{message.text}</p>}
    </div>
  );
}

// Админка: аукционы по одному шаблону. Черновик → пост в канал от бота «Под заказ».
export default function AdminAuctions() {
  const [items, setItems] = useState<Auction[] | null>(null);
  const [channel, setChannel] = useState<AuctionChannel | null>(null);
  const [bot, setBot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [channelInput, setChannelInput] = useState("");
  const [channelOpen, setChannelOpen] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [values, setValues] = useState<Fields>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const data = await call("/api/admin/auctions", "GET");
      setItems(data.auctions);
      setChannel(data.channel);
      setBot(data.bot);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить");
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function saveChannel(e: React.FormEvent) {
    e.preventDefault();
    setChannelError(null);
    setSaving(true);
    try {
      setChannel((await call("/api/admin/auctions/channel", "PUT", { channel: channelInput })).channel);
      setChannelInput("");
      setChannelOpen(false);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : "Ошибка");
    }
    setSaving(false);
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const body = new FormData();
      photos.forEach((p) => body.append("photos", p.file));
      Object.entries(values).forEach(([k, v]) => body.append(k, v));
      await call("/api/admin/auctions", "POST", body);
      setPhotos([]);
      setValues(EMPTY);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Ошибка");
    }
    setSaving(false);
  }

  if (!items) return <p className={`mt-8 text-sm ${error ? "text-red-400" : "text-white/40"}`}>{error ?? "Загрузка..."}</p>;

  const drafts = items.filter((a) => !a.publishedAt);
  const published = items.filter((a) => a.publishedAt);
  const list = (lots: Auction[]) => lots.map((a) => <Lot key={a.id} a={a} channel={channel} reload={load} />);

  return (
    <div className="mt-8 space-y-8">
      {error && <p className="text-sm text-red-400">{error}</p>}
      <section className="rounded-3xl bg-panel/90 border border-line p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display font-semibold">Канал для аукционов</h2>
            <p className="mt-1 text-sm text-white/60 break-words">{channel ? channel.title : "Пока не выбран, посты в канал не уйдут"}</p>
          </div>
          {channel && !channelOpen && (
            <button onClick={() => setChannelOpen(true)} className={`${ghost} shrink-0`}>Сменить</button>
          )}
        </div>
        {(!channel || channelOpen) && (
          <form onSubmit={saveChannel} className="mt-4 space-y-3">
            <p className="text-sm text-white/60">
              Добавьте бота {bot ? `@${bot}` : "от «Под заказ»"} в администраторы канала с правом публикации, потом вставьте @ник канала или ссылку на любой его пост.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input required value={channelInput} onChange={(e) => setChannelInput(e.target.value)} placeholder="https://t.me/..." aria-label="Канал" className={field} />
              <button type="submit" disabled={saving} className={`${primary} shrink-0`}>Проверить и сохранить</button>
            </div>
            {channelError && <p className="text-red-400 text-sm">{channelError}</p>}
          </form>
        )}
      </section>

      <section>
        <h2 className="font-display font-semibold mb-3">Черновики · {drafts.length}</h2>
        {drafts.length ? <div className="space-y-3">{list(drafts)}</div> : <p className="text-white/40 text-sm">Пока пусто.</p>}
      </section>

      <section className="rounded-3xl bg-panel/90 border border-line p-6">
        <h2 className="font-display font-semibold mb-4">Новый лот</h2>
        <form onSubmit={create} className="space-y-4">
          <div>
            <span className={label}>Фото</span>
            <PhotoPicker photos={photos} onChange={setPhotos} max={AUCTION_MAX_PHOTOS} />
          </div>
          <FieldsForm value={values} onChange={setValues} />
          {formError && <p className="text-red-400 text-sm">{formError}</p>}
          <button type="submit" disabled={saving || photos.length === 0} className={primary}>
            {saving ? "Сохраняем..." : "Сохранить черновик"}
          </button>
        </form>
      </section>

      {published.length > 0 && (
        <section>
          <h2 className="font-display font-semibold mb-3">Опубликованные · {published.length}</h2>
          <div className="space-y-3">{list(published)}</div>
        </section>
      )}
    </div>
  );
}

import { NextRequest, NextResponse } from "next/server";
import { isAuthed, isAuthedOrKey } from "@/lib/admin-auth";
import { editListing, getListing, kindOf, markChannelPosted, removeListing, setListingKind, setListingStatus, setPayoutPaid } from "@/lib/listings-store";
import { parseListingEdit, publishSellerListing } from "@/lib/listing-input";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  const body = await req.json().catch(() => null);
  // Правка полей объявления
  if (body?.edit) {
    const parsed = parseListingEdit(body.edit);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    try {
      return NextResponse.json({ listing: await editListing(params.id, parsed.value) });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 400 });
    }
  }
  // По ключу можно править поля и отмечать выкупленными свои вещи «под заказ».
  // Вещи продавцов (перенос начисляет выплату), выплаты и модерация — из самой админки.
  if (!isAuthed(req)) {
    const target = body?.kind === "bought" && body?.payout === undefined ? await getListing(params.id).catch(() => null) : null;
    const allowed = !!target && kindOf(target) === "preorder" && target.status === "published" && !target.sellerTgId;
    if (!allowed) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  }
  // Продавцу выплатили заработок
  if (body?.payout === "paid") {
    try {
      await setPayoutPaid(params.id);
      return NextResponse.json({ ok: true });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 400 });
    }
  }
  // Перенос между «Под заказ» и «Выкупленные»
  if (body?.kind === "bought" || body?.kind === "preorder") {
    try {
      await setListingKind(params.id, body.kind);
      return NextResponse.json({ ok: true });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 400 });
    }
  }
  const status = body?.status;
  if (status !== "published" && status !== "sold") {
    return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
  }
  try {
    const before = await getListing(params.id);
    const listing = await setListingStatus(params.id, status);
    // Подтвердили вещь продавца или «Сток» от пользователя — теперь и в канал.
    if (status === "published" && before?.status === "pending" && (listing.sellerTgId || kindOf(listing) === "stock") && !listing.channelPosted) {
      const channelError = await publishSellerListing(listing);
      if (channelError) return NextResponse.json({ ok: true, warning: `На сайте опубликовано, в канал — нет: ${channelError}` });
      await markChannelPosted(listing.id);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  try {
    await removeListing(params.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка" }, { status: 400 });
  }
}

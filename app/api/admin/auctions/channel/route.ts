import { NextRequest, NextResponse } from "next/server";
import { isAuthedOrKey } from "@/lib/admin-auth";
import { checkAuctionChannel } from "@/lib/auction-post";
import { setAuctionChannel } from "@/lib/auction-store";

export async function PUT(req: NextRequest) {
  if (!isAuthedOrKey(req)) return NextResponse.json({ error: "Не авторизовано" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const checked = await checkAuctionChannel(String(body?.channel ?? ""));
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
  try {
    await setAuctionChannel(checked.channel);
    return NextResponse.json(checked);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Ошибка хранилища" }, { status: 500 });
  }
}

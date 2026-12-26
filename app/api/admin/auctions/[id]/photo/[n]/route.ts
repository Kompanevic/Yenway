import { NextRequest, NextResponse } from "next/server";
import { isAuthedOrKey } from "@/lib/admin-auth";
import { getAuctionPhoto } from "@/lib/auction-store";

export async function GET(req: NextRequest, { params }: { params: { id: string; n: string } }) {
  if (!isAuthedOrKey(req)) return new NextResponse(null, { status: 401 });
  const photo = await getAuctionPhoto(params.id, Number(params.n));
  if (!photo) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(Buffer.from(photo.data, "base64")), {
    headers: { "Content-Type": photo.type, "Cache-Control": "private, max-age=86400" }
  });
}

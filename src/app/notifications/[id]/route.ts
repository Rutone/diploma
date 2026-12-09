import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser } from "@/lib/auth/session";

/**
 * Мэдэгдэл нээх: уншсан болгоод холбогдох хуудас руу шилжүүлнэ.
 *
 * Өмнө нь «Бүгдийг уншсан болгох» л байсан тул нэгийг нь нээсэн ч цэсний
 * тоо буурдаггүй байв. Prefetch хүсэлт мэдэгдлийг уншсан болгох ёсгүй тул
 * татгалзана (нэвтрэх холбоостой ижил асуудал).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (req.headers.has("next-router-prefetch") || req.headers.get("purpose") === "prefetch") {
    return new NextResponse(null, { status: 204 });
  }

  const { id: raw } = await params;
  const id = Number(raw);
  const user = await currentUser();
  if (!user) return NextResponse.redirect(new URL("/auth/login", req.nextUrl.origin));

  const n = Number.isInteger(id)
    ? await prisma.notification.findUnique({ where: { id } })
    : null;
  // Бусдын мэдэгдлийг нээх оролдлогод юу ч задруулахгүй — жагсаалт руу буцаана.
  if (!n || n.userId !== user.id) {
    return NextResponse.redirect(new URL("/notifications", req.nextUrl.origin));
  }

  if (!n.readAt) {
    await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
  }

  // Зөвхөн дотоод зам руу шилжүүлнэ (open redirect-ээс сэргийлнэ).
  const target = n.href.startsWith("/") && !n.href.startsWith("//") ? n.href : "/notifications";
  return NextResponse.redirect(new URL(target, req.nextUrl.origin));
}
